#!/usr/bin/env python3
"""Fetch St Albans petrol prices from the official UK Fuel Finder API and write fuel.json.

Government data only: the Fuel Finder API run by the Department for Energy
Security and Net Zero (DESNZ). No other price source is used.

Python 3.9+ standard library only. Credentials are read from the environment
variables FUEL_FINDER_CLIENT_ID and FUEL_FINDER_CLIENT_SECRET and are never
printed or written anywhere.

The station list lives in stations.json next to this script. Stations are
matched by their Fuel Finder node_id; any station whose node_id is missing or
not found is looked up by postcode in GET /pfs. Prices come from
GET /pfs/fuel-prices. Both endpoints page through the whole UK 500 records at
a time, so pages are fetched 4 at a time with a 40 s timeout and retries.

Output: fuel.json next to this script (override with --out PATH), written
atomically. If the fetch fails, or no configured station has a price, the
script exits non-zero and leaves any existing fuel.json untouched, so the
website keeps showing the last good prices.

Exit codes: 0 success, 1 fetch failed or no prices, 2 bad configuration.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
STATIONS_PATH = os.path.join(HERE, "stations.json")
OUT_PATH = os.path.join(HERE, "fuel.json")

FF_BASE = "https://www.fuel-finder.service.gov.uk/api/v1"
FF_TOKEN_URL = FF_BASE + "/oauth/generate_access_token"
FF_PFS_URL = FF_BASE + "/pfs"
FF_PRICES_URL = FF_BASE + "/pfs/fuel-prices"

TIMEOUT = 40          # seconds per request
NET_RETRIES = 1       # extra attempts after a timeout or network error
HTTP_RETRIES = 3      # extra attempts after 429/5xx
EMPTY_RETRIES = 3     # an empty 200 page is a known blip, so retry it
WORKERS = 4           # pages fetched in parallel
MAX_BATCHES = 40
PAGE_SIZE = 500

SOURCE = "Fuel Finder (DESNZ)"
LICENCE = "OGL v3.0"

UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36")

_token = None  # kept in memory only, for redaction; never printed


class FetchError(RuntimeError):
    pass


def log(msg):
    print(_redact(msg), file=sys.stderr)


def _redact(text):
    out = "" if text is None else str(text)
    for key in ("FUEL_FINDER_CLIENT_ID", "FUEL_FINDER_CLIENT_SECRET"):
        val = os.environ.get(key) or ""
        if val:
            out = out.replace(val, "[redacted]")
    if _token:
        out = out.replace(_token, "[redacted]")
    return out


def norm_pc(pc):
    return (pc or "").replace(" ", "").upper()


def iso_utc(dt):
    if dt is None:
        return None
    return dt.astimezone(timezone.utc).replace(microsecond=0).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_dt(ts):
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(str(ts).strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def price_pounds(value):
    """Fuel Finder prices are pence per litre (e.g. 146.7). Return pounds, or None."""
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    if n <= 0:
        return None
    if n >= 10:  # pence
        n /= 100.0
    if not 0.5 <= n <= 4.0:  # implausible, ignore rather than publish nonsense
        return None
    return round(n, 3)


def _http(method, url, headers=None, data=None):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        try:
            body = e.read()
        except Exception:
            body = b""
        return e.code, dict(e.headers or {}), body


def _json(raw):
    try:
        return json.loads(raw.decode("utf-8", errors="replace"))
    except (ValueError, AttributeError):
        return None


def _err_text(status, raw, headers=None):
    bits = [f"HTTP {status}"]
    payload = _json(raw)
    if isinstance(payload, dict):
        for key in ("message", "error", "details"):
            val = payload.get(key)
            if isinstance(val, str) and val:
                bits.append(val)
    elif raw:
        text = raw.decode("utf-8", errors="replace").strip()
        if text and "<" not in text:
            bits.append(text[:200])
    if status == 403 and not raw:
        server = {str(k).lower(): v for k, v in (headers or {}).items()}.get("server", "")
        bits.append(f"empty body (server={server}); Fuel Finder may be refusing this IP address")
    return _redact("; ".join(bits))


def get_token():
    global _token
    cid = os.environ.get("FUEL_FINDER_CLIENT_ID") or ""
    secret = os.environ.get("FUEL_FINDER_CLIENT_SECRET") or ""
    if not cid or not secret:
        raise FetchError("FUEL_FINDER_CLIENT_ID or FUEL_FINDER_CLIENT_SECRET is not set")
    body = urllib.parse.urlencode({
        "grant_type": "client_credentials",
        "client_id": cid,
        "client_secret": secret,
        "scope": "fuelfinder.read",
    }).encode("utf-8")
    headers = {
        "User-Agent": UA,
        "Accept": "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
    }
    last = None
    for attempt in range(NET_RETRIES + HTTP_RETRIES + 1):
        try:
            status, hdrs, raw = _http("POST", FF_TOKEN_URL, headers, body)
        except (TimeoutError, urllib.error.URLError, OSError) as exc:
            last = _redact(f"network error: {exc}")
            if attempt < NET_RETRIES:
                time.sleep(2)
                continue
            break
        if 200 <= status < 300:
            payload = _json(raw)
            data = payload.get("data") if isinstance(payload, dict) and isinstance(payload.get("data"), dict) else payload
            tok = data.get("access_token") if isinstance(data, dict) else None
            if isinstance(tok, str) and tok:
                _token = tok
                return tok
            raise FetchError(f"token response HTTP {status} had no access_token")
        last = _err_text(status, raw, hdrs)
        if status == 429 or status >= 500:
            if attempt < HTTP_RETRIES:
                time.sleep(2 * (attempt + 1))
                continue
        break
    raise FetchError(f"Fuel Finder token request failed: {last}")


def ff_get(url, token, batch):
    full = url + "?" + urllib.parse.urlencode({"batch-number": batch})
    headers = {**{"User-Agent": UA}, "Authorization": f"Bearer {token}", "Accept": "application/json"}
    last = None
    net_failures = 0
    for attempt in range(HTTP_RETRIES + 1):
        try:
            status, hdrs, raw = _http("GET", full, headers)
        except (TimeoutError, urllib.error.URLError, OSError) as exc:
            last = _redact(f"network error: {exc}")
            if net_failures < NET_RETRIES:
                net_failures += 1
                time.sleep(2)
                continue
            raise FetchError(f"GET {url} batch {batch} failed: {last}") from None
        if status == 429 or status in (500, 502, 503, 504):
            last = _err_text(status, raw, hdrs)
            wait = 2 * (attempt + 1)
            lower = {str(k).lower(): v for k, v in (hdrs or {}).items()}
            try:
                wait = max(wait, int(float(lower.get("retry-after", wait))))
            except (TypeError, ValueError):
                pass
            time.sleep(min(wait, 30))
            continue
        return status, hdrs, raw
    raise FetchError(f"GET {url} batch {batch} failed after retries: {last}")


def _records(payload):
    if isinstance(payload, list):
        return [r for r in payload if isinstance(r, dict)]
    if isinstance(payload, dict):
        for key in ("data", "stations", "results", "items", "pfs"):
            val = payload.get(key)
            if isinstance(val, list):
                return [r for r in val if isinstance(r, dict)]
            if isinstance(val, dict):
                inner = _records(val)
                if inner:
                    return inner
    return []


def fetch_batch(url, token, label, batch):
    """Return (batch, rows, end) where end is '404', 'short' or None."""
    rows = None
    for attempt in range(EMPTY_RETRIES + 1):
        status, hdrs, raw = ff_get(url, token, batch)
        if status == 404:
            return batch, [], "404"
        if status != 200:
            raise FetchError(f"{label} batch {batch}: {_err_text(status, raw, hdrs)}")
        rows = _records(_json(raw))
        if rows:
            break
        time.sleep(1 + attempt)
    if not rows:
        return batch, [], None
    return batch, rows, ("short" if len(rows) < PAGE_SIZE else None)


def iter_batches(url, token, label):
    """Yield (batch, rows) in batch order, fetching WORKERS pages at a time."""
    batch = 1
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        while batch <= MAX_BATCHES:
            wave = list(range(batch, min(batch + WORKERS, MAX_BATCHES + 1)))
            for b, rows, end in pool.map(lambda n: fetch_batch(url, token, label, n), wave):
                if end == "404":
                    return
                if rows:
                    yield b, rows
                if end == "short":
                    return
            batch += len(wave)
    log(f"{label}: stopped at the safety limit of {MAX_BATCHES} pages")


def row_postcode(row):
    loc = row.get("location") if isinstance(row.get("location"), dict) else {}
    return norm_pc(row.get("postcode") or loc.get("postcode") or "")


def load_stations(path):
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError) as exc:
        raise ValueError(f"cannot read {path}: {exc}") from None
    stations = data.get("stations") if isinstance(data, dict) else data
    if not isinstance(stations, list) or not stations:
        raise ValueError(f"{path} has no stations")
    out = []
    for i, s in enumerate(stations):
        if not isinstance(s, dict) or not s.get("name") or not s.get("postcode"):
            raise ValueError(f"{path}: station #{i + 1} needs at least name and postcode")
        out.append(s)
    return out


def fuel_prices_of(row):
    """Return {'E10': (pounds, updated_iso), 'E5': (...)} for a price row."""
    res = {}
    entries = row.get("fuel_prices")
    if isinstance(entries, dict):
        entries = [({"fuel_type": k, **v} if isinstance(v, dict) else {"fuel_type": k, "price": v})
                   for k, v in entries.items()]
    for e in entries or []:
        if not isinstance(e, dict):
            continue
        ft = str(e.get("fuel_type") or "").strip().upper()
        if ft not in ("E10", "E5"):
            continue
        price = price_pounds(e.get("price"))
        if price is None:
            continue
        ts = parse_dt(e.get("price_last_updated") or e.get("price_change_effective_timestamp"))
        res[ft] = (price, iso_utc(ts))
    return res


def resolve_by_postcode(token, stations):
    """Look up node_ids in GET /pfs by postcode. Returns {index: node_id}."""
    wanted = {norm_pc(s["postcode"]): i for i, s in enumerate(stations)}
    found = {}
    for _, rows in iter_batches(FF_PFS_URL, token, "GET /pfs"):
        for row in rows:
            pc = row_postcode(row)
            if pc in wanted and row.get("node_id"):
                if row.get("permanent_closure") is True:
                    continue
                found[wanted[pc]] = str(row["node_id"])
        if len(found) == len(wanted):
            break
    return found


def fetch_prices(token, ids):
    """Return {node_id: price_row} for the wanted ids."""
    want = set(ids)
    got = {}
    for _, rows in iter_batches(FF_PRICES_URL, token, "GET /pfs/fuel-prices"):
        for row in rows:
            rid = str(row.get("node_id") or "")
            if rid in want:
                got[rid] = row
        if len(got) == len(want):
            break
    return got


def build(stations, ids, rows, fetched_at):
    out = []
    for i, s in enumerate(stations):
        row = rows.get(ids.get(i))
        prices = fuel_prices_of(row) if row else {}
        e10 = prices.get("E10", (None, None))
        e5 = prices.get("E5", (None, None))
        out.append({
            "name": s["name"],
            "brand": s.get("brand") or "",
            "address": s.get("address") or "",
            "postcode": s["postcode"],
            "lat": s.get("lat"),
            "lon": s.get("lon"),
            "e10": e10[0],
            "e5": e5[0],
            "e10_updated": e10[1],
            "e5_updated": e5[1],
        })
    # Cheapest E10 first; stations without an E10 price go last; ties by name.
    out.sort(key=lambda r: (r["e10"] is None, r["e10"] or 0, r["name"]))
    return {
        "updated": iso_utc(fetched_at),
        "source": SOURCE,
        "licence": LICENCE,
        "stations": out,
    }


def write_atomic(path, data):
    directory = os.path.dirname(os.path.abspath(path))
    os.makedirs(directory, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".fuel-", suffix=".tmp", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def main(argv=None):
    ap = argparse.ArgumentParser(description="Write St Albans Fuel Finder prices to fuel.json")
    ap.add_argument("--stations", default=STATIONS_PATH, help="station config (default: stations.json beside the script)")
    ap.add_argument("--out", default=OUT_PATH, help="output file (default: fuel.json beside the script)")
    args = ap.parse_args(argv)
    started = time.monotonic()

    try:
        stations = load_stations(args.stations)
    except ValueError as exc:
        log(f"CONFIG ERROR: {exc}")
        return 2

    try:
        fetched_at = datetime.now(timezone.utc)
        token = get_token()

        ids = {i: str(s["node_id"]) for i, s in enumerate(stations) if s.get("node_id")}
        rows = fetch_prices(token, ids.values()) if ids else {}

        # Stations without an ID, or whose ID gave no price row: look up by postcode.
        unresolved = [i for i in range(len(stations)) if ids.get(i) not in rows]
        if unresolved:
            log("Looking up by postcode: " + ", ".join(stations[i]["name"] for i in unresolved))
            by_pc = resolve_by_postcode(token, [stations[i] for i in unresolved])
            new_ids = {}
            for j, nid in by_pc.items():
                i = unresolved[j]
                if ids.get(i) and ids[i] != nid:
                    log(f"NOTE: {stations[i]['name']} node_id changed; update stations.json to {nid}")
                ids[i] = nid
                new_ids[i] = nid
            if new_ids:
                rows.update(fetch_prices(token, new_ids.values()))
    except FetchError as exc:
        log(f"FETCH FAILED: {exc}; {os.path.basename(args.out)} left unchanged")
        return 1
    except Exception as exc:  # never leave a half-written file behind
        log(f"FETCH FAILED: unexpected {type(exc).__name__}: {exc}; {os.path.basename(args.out)} left unchanged")
        return 1

    data = build(stations, ids, rows, fetched_at)
    priced = [s for s in data["stations"] if s["e10"] is not None or s["e5"] is not None]
    if not priced:
        log(f"FETCH FAILED: Fuel Finder returned no prices for the configured stations; "
            f"{os.path.basename(args.out)} left unchanged")
        return 1

    missing = [s["name"] for s in data["stations"] if s["e10"] is None and s["e5"] is None]
    if missing:
        log("WARNING: no price for " + ", ".join(missing) + " (written as null)")

    write_atomic(args.out, data)

    for s in data["stations"]:
        e10 = f"{s['e10']:.3f}" if s["e10"] is not None else "-"
        e5 = f"{s['e5']:.3f}" if s["e5"] is not None else "-"
        print(f"{s['name']} | {s['postcode']} | E10 {e10} | E5 {e5}")
    print(f"Wrote {args.out}: {len(priced)}/{len(stations)} stations priced, "
          f"{time.monotonic() - started:.1f} s", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
