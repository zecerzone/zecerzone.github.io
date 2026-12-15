/* Subtle glitch effects for the "Glitch on purpose" note only.
   Runs only when body has class glitch-note. No libraries. */
(function () {
  var body = document.body;
  if (!body || !body.classList.contains("glitch-note")) return;

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduce.matches) return;

  var headings = [];
  var band = null;
  var bandTimer = 0;
  var sortTimer = 0;
  var bodyTimer = 0;
  var neonTimer = 0;
  var logoTimer = 0;
  var logo = null;
  var logoStage = null;
  var hidden = false;
  var started = false;
  var ENCORE_MIN = 8000;
  var ENCORE_MAX = 12000;

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pickN(list, n) {
    var idxs = [];
    var i, j, t, chosen, gapOk, k;
    for (i = 0; i < list.length; i++) idxs.push(i);
    for (i = idxs.length - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1));
      t = idxs[i];
      idxs[i] = idxs[j];
      idxs[j] = t;
    }
    chosen = [];
    for (i = 0; i < idxs.length && chosen.length < n; i++) {
      gapOk = true;
      for (k = 0; k < chosen.length; k++) {
        if (Math.abs(idxs[i] - chosen[k]) < 2) { gapOk = false; break; }
      }
      if (gapOk) chosen.push(idxs[i]);
    }
    return chosen.map(function (idx) { return list[idx]; });
  }

  function wrapHeading(el) {
    var text = el.textContent;
    el.setAttribute("aria-label", text);
    el.textContent = "";
    var head = document.createElement("span");
    head.className = "g-head";
    head.setAttribute("aria-hidden", "true");
    var letters = [];
    var i, ch, span;
    for (i = 0; i < text.length; i++) {
      ch = text.charAt(i);
      span = document.createElement("span");
      if (ch === " ") {
        span.className = "g-space";
        span.textContent = " ";
      } else {
        span.className = "g-letter";
        span.textContent = ch;
        letters.push(span);
      }
      head.appendChild(span);
    }
    el.appendChild(head);
    el._gHead = head;
    el._gLetters = letters;
    el._gText = text;
    el._gBusy = false;
    el._gPlayed = false;
    el._gLast = 0;
    el._gHold = false;
  }

  function clearSlices(el) {
    var slices = el.querySelectorAll(".g-slice");
    var i;
    for (i = 0; i < slices.length; i++) {
      if (slices[i].parentNode) slices[i].parentNode.removeChild(slices[i]);
    }
  }

  function addSlice(el, color, clip, dx, em) {
    var slice = el._gHead.cloneNode(true);
    var nested = slice.querySelectorAll(".g-slice");
    var i;
    var unit = em ? "em" : "px";
    for (i = 0; i < nested.length; i++) {
      if (nested[i].parentNode) nested[i].parentNode.removeChild(nested[i]);
    }
    slice.className = "g-head g-slice";
    slice.style.color = color;
    slice.style.clipPath = clip;
    slice.style.webkitClipPath = clip;
    slice.style.transform = "translate(" + Number(dx).toFixed(3) + unit + ", 0)";
    el._gHead.appendChild(slice);
    return slice;
  }

  function resetLetters(el) {
    var letters = el._gLetters || [];
    var i;
    for (i = 0; i < letters.length; i++) {
      letters[i].style.transform = "";
      letters[i].classList.remove("is-jitter");
    }
  }

  function stopGlitch(el) {
    var i;
    if (el._gTicks) {
      for (i = 0; i < el._gTicks.length; i++) clearTimeout(el._gTicks[i]);
    }
    el._gTicks = [];
    resetLetters(el);
    clearSlices(el);
    el.classList.remove("is-glitching", "is-rgb", "is-combo");
    el._gBusy = false;
    el._gHold = false;
  }

  function glitchHeading(el, hold, force, opts) {
    if (!el || !el._gLetters || !el._gLetters.length) return;
    if (el._gBusy && !hold && !force) return;
    if (el._gBusy) stopGlitch(el);

    var letters = el._gLetters;
    var count = Math.min(letters.length, 2 + Math.floor(Math.random() * 2));
    var picks = pickN(letters, count);
    var duration = 360 + Math.floor(rand(0, 200));
    var size = parseFloat(window.getComputedStyle(el).fontSize) || 22;
    var dx1 = (Math.random() < 0.5 ? -1 : 1) * Math.max(3, rand(0.05, 0.1) * size);
    var dx2 = -dx1 * rand(0.8, 1.2);
    var mode, roll;
    opts = opts || {};
    mode = opts.mode;
    if (!mode) {
      roll = Math.random();
      mode = roll < 0.5 ? "rgb" : (roll < 0.8 ? "brand" : "combo");
    }

    el._gBusy = true;
    el._gHold = !!hold;
    el._gLast = Date.now();
    el._gTicks = [];
    el.classList.add("is-glitching");
    el.classList.toggle("is-rgb", mode === "rgb");
    el.classList.toggle("is-combo", mode === "combo");
    if (mode === "brand") {
      addSlice(el, "var(--accent)", "inset(12% 0 58% 0)", dx1, false);
      addSlice(el, "var(--muted)", "inset(55% 0 12% 0)", dx2, false);
    } else {
      addSlice(el, "rgb(220, 32, 32)", "inset(8% 0 62% 0)", dx1, false);
      addSlice(el, "rgb(16, 170, 56)", "inset(30% 0 34% 0)", dx1 * -0.2, false);
      addSlice(el, "rgb(32, 64, 230)", "inset(58% 0 8% 0)", dx2, false);
    }

    function pose(amp) {
      var i, x, y, sign;
      for (i = 0; i < picks.length; i++) {
        sign = i % 2 === 0 ? 1 : -1;
        x = sign * Math.max(3 * amp, rand(0.05 * amp, 0.12 * amp) * size);
        y = (Math.random() < 0.5 ? -1 : 1) * Math.max(1 * amp, rand(0.02 * amp, 0.05 * amp) * size);
        picks[i].classList.add("is-jitter");
        picks[i].style.transform = "translate(" + x.toFixed(1) + "px, " + y.toFixed(1) + "px)";
      }
    }

    if (hold) {
      pose(1);
      return;
    }

    pose(1);
    (function tick(step) {
      var wait = 50 + Math.floor(rand(0, 25));
      var id = setTimeout(function () {
        if (hidden || !el._gBusy || el._gHold) return;
        if ((step + 1) * wait >= duration) {
          stopGlitch(el);
          return;
        }
        pose(1);
        tick(step + 1);
      }, wait);
      el._gTicks.push(id);
    })(0);
  }

  function flashBand(hold, opts) {
    if (!band) return;
    opts = opts || {};
    var h = opts.height != null ? opts.height : 4 + Math.floor(rand(0, 16));
    var top = opts.top != null ? opts.top : (8 + Math.floor(rand(0, 78)) + "vh");
    var shift = opts.shift != null ? opts.shift : rand(10, 20);
    var ms = 120 + Math.floor(rand(0, 70));
    band.style.height = h + "px";
    band.style.top = typeof top === "number" ? top + "px" : top;
    band.style.setProperty("--g-shift", Number(shift).toFixed(1) + "px");
    band.style.setProperty("--g-band-ms", ms + "ms");
    var rgb = opts.rgb != null ? !!opts.rgb : Math.random() < 0.55;
    band.style.setProperty("--g-shift-g", (shift * 0.2 * (Math.random() < 0.5 ? -1 : 1)).toFixed(1) + "px");
    band.classList.remove("is-on", "is-held", "is-rgb");
    if (rgb) band.classList.add("is-rgb");
    void band.offsetWidth;
    if (hold) {
      band.classList.add("is-held");
      return;
    }
    band.classList.add("is-on");
    if (band._hide) clearTimeout(band._hide);
    band._hide = setTimeout(function () {
      band.classList.remove("is-on");
    }, ms + 30);
  }

  function hideBand() {
    if (!band) return;
    if (band._hide) clearTimeout(band._hide);
    band.classList.remove("is-on", "is-held", "is-rgb");
  }

  function scheduleBand() {
    if (bandTimer) clearTimeout(bandTimer);
    if (hidden) return;
    bandTimer = setTimeout(function () {
      if (!hidden) flashBand(false);
      scheduleBand();
    }, Math.floor(rand(3000, 6000)));
  }

  function clearSort(el) {
    var letters = (el && el._gLetters) || [];
    var i;
    for (i = 0; i < letters.length; i++) {
      letters[i].classList.remove("is-sort-bodoni", "is-sort-fraktur");
    }
    if (el) el._gSort = null;
  }

  function fontSwap(el, hold, which) {
    if (!el || !el._gLetters || !el._gLetters.length) return;
    if (el._gBusy && !hold) return;
    clearSort(el);
    var letters = el._gLetters;
    var pick = letters[0];
    if (Math.random() < 0.35 && letters.length > 2) {
      pick = letters[1 + Math.floor(Math.random() * (letters.length - 1))];
    }
    var kind = which || (Math.random() < 0.5 ? "fraktur" : "bodoni");
    pick.classList.add(kind === "fraktur" ? "is-sort-fraktur" : "is-sort-bodoni");
    el._gSort = pick;
    if (hold) return;
    if (el._gSortHide) clearTimeout(el._gSortHide);
    el._gSortHide = setTimeout(function () {
      clearSort(el);
    }, 90 + Math.floor(rand(0, 50)));
  }

  function scheduleSort() {
    if (sortTimer) clearTimeout(sortTimer);
    if (hidden) return;
    var h1 = headings[0];
    sortTimer = setTimeout(function () {
      if (!hidden && h1 && !h1._gBusy) fontSwap(h1, false);
      scheduleSort();
    }, Math.floor(rand(5000, 9000)));
  }

  function inReadingZone(el) {
    var r = el.getBoundingClientRect();
    var vh = window.innerHeight || 800;
    var mid;
    if (r.bottom <= 0 || r.top >= vh) return false;
    mid = (r.top + r.bottom) / 2;
    return mid > vh * 0.12 && mid < vh * 0.68;
  }

  function clearEncore(el) {
    if (el && el._gEncore) {
      clearTimeout(el._gEncore);
      el._gEncore = 0;
    }
  }

  function scheduleEncore(el) {
    clearEncore(el);
    if (hidden || !el || !inReadingZone(el)) return;
    el._gEncore = setTimeout(function () {
      el._gEncore = 0;
      if (hidden || !inReadingZone(el)) return;
      if (!el._gHold) glitchHeading(el, false);
      scheduleEncore(el);
    }, Math.floor(rand(ENCORE_MIN, ENCORE_MAX)));
  }

  function syncHeadingView(el) {
    var nowIn = inReadingZone(el);
    el._gInView = nowIn;
    if (!nowIn) {
      clearEncore(el);
      return;
    }
    if ((!el._gPlayed || (Date.now() - el._gLast > ENCORE_MIN)) && !el._gHold && !el._gPending && !el._gBusy) {
      el._gPlayed = true;
      el._gPending = true;
      (function (target) {
        var id = setTimeout(function () {
          target._gPending = false;
          if (!hidden && inReadingZone(target)) glitchHeading(target, false);
        }, 40);
        if (!target._gTicks) target._gTicks = [];
        target._gTicks.push(id);
      })(el);
    }
    if (!el._gEncore) scheduleEncore(el);
  }

  function checkHeadings() {
    var i;
    for (i = 0; i < headings.length; i++) syncHeadingView(headings[i]);
  }

  function isVisibleEl(el) {
    var r = el.getBoundingClientRect();
    var vh = window.innerHeight || 800;
    return r.bottom > 80 && r.top < vh - 80 && r.height > 0;
  }

  function bodyParagraphs() {
    var nodes = document.querySelectorAll("main p");
    var out = [];
    var i, p;
    for (i = 0; i < nodes.length; i++) {
      p = nodes[i];
      if (p.classList.contains("subtitle") || p.classList.contains("kicker") || p.classList.contains("fin")) continue;
      out.push(p);
    }
    return out;
  }

  function prepareParagraph(p) {
    var kids, i, node, text, frag, parts, j, part, span;
    if (p._gPrepared) return;
    kids = Array.from(p.childNodes);
    for (i = 0; i < kids.length; i++) {
      node = kids[i];
      if (node.nodeType !== 3) continue;
      text = node.nodeValue;
      if (!text) continue;
      frag = document.createDocumentFragment();
      parts = text.split(/(\s+)/);
      for (j = 0; j < parts.length; j++) {
        part = parts[j];
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
        } else {
          span = document.createElement("span");
          span.className = "g-w";
          span.textContent = part;
          frag.appendChild(span);
        }
      }
      p.replaceChild(frag, node);
    }
    p._gPrepared = true;
  }

  function paragraphUnits(p) {
    var units = [];
    function walk(el) {
      var n = el.firstChild;
      while (n) {
        if (n.nodeType === 1) {
          if (n.classList && n.classList.contains("g-w")) units.push({ el: n, link: false });
          else if (n.tagName === "A") units.push({ el: n, link: true });
          else walk(n);
        }
        n = n.nextSibling;
      }
    }
    walk(p);
    return units;
  }

  function clearBodyRgb() {
    var marked = document.querySelectorAll(".g-body-rgb");
    var i;
    if (body._gBodyHide) {
      clearTimeout(body._gBodyHide);
      body._gBodyHide = 0;
    }
    for (i = 0; i < marked.length; i++) marked[i].classList.remove("g-body-rgb");
  }

  function flashBody(hold) {
    var paras, p, units, lines, i, u, top, last, candidates, line, run, start, n, ms;
    clearBodyRgb();
    paras = bodyParagraphs().filter(isVisibleEl);
    if (!paras.length) return false;
    p = paras[Math.floor(Math.random() * paras.length)];
    prepareParagraph(p);
    units = paragraphUnits(p);
    if (units.length < 2) return false;
    lines = [];
    for (i = 0; i < units.length; i++) {
      u = units[i];
      top = u.el.offsetTop;
      last = lines.length ? lines[lines.length - 1] : null;
      if (!last || Math.abs(last.top - top) > 2) lines.push({ top: top, units: [u] });
      else last.units.push(u);
    }
    candidates = lines.filter(function (ln) { return ln.units.length >= 2; });
    if (!candidates.length) candidates = lines;
    line = candidates[Math.floor(Math.random() * candidates.length)];
    run = line.units;
    if (run.length > 6) {
      start = Math.floor(Math.random() * (run.length - 3));
      n = 3 + Math.floor(Math.random() * Math.min(3, run.length - start));
      run = run.slice(start, start + n);
    }
    for (i = 0; i < run.length; i++) run[i].el.classList.add("g-body-rgb");
    if (hold) return true;
    ms = 150 + Math.floor(rand(0, 150));
    body._gBodyHide = setTimeout(clearBodyRgb, ms);
    return true;
  }

  function scheduleBody() {
    if (bodyTimer) clearTimeout(bodyTimer);
    if (hidden) return;
    bodyTimer = setTimeout(function () {
      if (!hidden) flashBody(false);
      scheduleBody();
    }, Math.floor(rand(7000, 12000)));
  }

  function clearNeon(el) {
    var letters = (el && el._gLetters) || [];
    var i;
    if (el && el._gNeonTicks) {
      for (i = 0; i < el._gNeonTicks.length; i++) clearTimeout(el._gNeonTicks[i]);
      el._gNeonTicks = [];
    }
    for (i = 0; i < letters.length; i++) {
      letters[i].classList.remove("is-neon");
      letters[i].style.opacity = "";
    }
  }

  function neonFlicker(el, hold) {
    var n, picks, dur, key, i, step, id;
    if (!el || !el._gLetters || !el._gLetters.length) return;
    if (el._gBusy && !hold) return;
    clearNeon(el);
    n = Math.random() < 0.45 ? 2 : 1;
    picks = pickN(el._gLetters, n);
    for (i = 0; i < picks.length; i++) picks[i].classList.add("is-neon");
    if (hold) {
      for (i = 0; i < picks.length; i++) picks[i].style.opacity = "0.25";
      return;
    }
    el._gNeonTicks = [];
    dur = 300 + Math.floor(rand(0, 600));
    key = [
      { t: 0, o: 1 },
      { t: 0.12 + rand(0, 0.08), o: 0.2 },
      { t: 0.28 + rand(0, 0.08), o: 1 },
      { t: 0.52 + rand(0, 0.1), o: 0.4 },
      { t: 1, o: 1 }
    ];
    for (i = 0; i < key.length; i++) {
      step = key[i];
      id = setTimeout((function (s) {
        return function () {
          var k;
          for (k = 0; k < picks.length; k++) picks[k].style.opacity = String(s.o);
          if (s.t === 1) {
            for (k = 0; k < picks.length; k++) {
              picks[k].classList.remove("is-neon");
              picks[k].style.opacity = "";
            }
          }
        };
      })(step), Math.round(step.t * dur));
      el._gNeonTicks.push(id);
    }
  }

  function scheduleNeon() {
    var candidates, pick;
    if (neonTimer) clearTimeout(neonTimer);
    if (hidden) return;
    neonTimer = setTimeout(function () {
      if (!hidden) {
        candidates = headings.filter(function (h) {
          return h._gInView && !h._gBusy && h._gLetters && h._gLetters.length;
        });
        if (!candidates.length) {
          candidates = headings.filter(function (h) {
            return h._gLetters && h._gLetters.length && !h._gBusy;
          });
        }
        if (candidates.length) {
          pick = candidates[Math.floor(Math.random() * candidates.length)];
          neonFlicker(pick, false);
        }
      }
      scheduleNeon();
    }, Math.floor(rand(4000, 8000)));
  }

  function setupLogo() {
    var el = document.querySelector(".masthead .logo");
    var stage;
    if (!el) return;
    stage = document.createElement("span");
    stage.className = "g-logo-stage";
    el.parentNode.insertBefore(stage, el);
    stage.appendChild(el);
    logo = el;
    logoStage = stage;
  }

  function clearLogoSlices() {
    var slices, i;
    if (!logoStage) return;
    if (logoStage._hide) {
      clearTimeout(logoStage._hide);
      logoStage._hide = 0;
    }
    slices = logoStage.querySelectorAll(".g-logo-slice");
    for (i = 0; i < slices.length; i++) {
      if (slices[i].parentNode) slices[i].parentNode.removeChild(slices[i]);
    }
    logoStage.classList.remove("is-sliced");
  }

  function flashLogo(hold) {
    var n, cuts, i, j, top, bot, slice, clip, dx, ms;
    if (!logoStage || !logo) return;
    clearLogoSlices();
    n = 3 + Math.floor(rand(0, 4));
    cuts = [0];
    for (i = 1; i < n; i++) cuts.push(rand(8, 92));
    cuts.push(100);
    cuts.sort(function (a, b) { return a - b; });
    for (j = 1; j < cuts.length; j++) {
      if (cuts[j] - cuts[j - 1] < 6) cuts[j] = Math.min(99, cuts[j - 1] + 6);
    }
    cuts[cuts.length - 1] = 100;
    for (i = 0; i < cuts.length - 1; i++) {
      top = cuts[i];
      bot = 100 - cuts[i + 1];
      slice = document.createElement("span");
      slice.className = "g-logo-slice";
      slice.setAttribute("aria-hidden", "true");
      clip = "inset(" + top.toFixed(1) + "% 0 " + bot.toFixed(1) + "% 0)";
      slice.style.clipPath = clip;
      slice.style.webkitClipPath = clip;
      dx = Math.random() < 0.2 ? 0 : (Math.random() < 0.5 ? -1 : 1) * rand(3, 8);
      slice.style.transform = "translateX(" + dx.toFixed(1) + "px)";
      logoStage.appendChild(slice);
    }
    logoStage.classList.add("is-sliced");
    if (hold) return;
    ms = 120 + Math.floor(rand(0, 130));
    logoStage._hide = setTimeout(clearLogoSlices, ms);
  }

  function scheduleLogo() {
    if (logoTimer) clearTimeout(logoTimer);
    if (hidden) return;
    logoTimer = setTimeout(function () {
      if (!hidden) flashLogo(false);
      scheduleLogo();
    }, Math.floor(rand(5000, 10000)));
  }

    function param(name) {
    try {
      return new URLSearchParams(window.location.search).get(name);
    } catch (e) {
      return null;
    }
  }

  function applyFx(flag) {
    var h1 = headings[0];
    var h2 = headings[1];
    if (!flag) return;
    if (flag === "heading" || flag === "all") {
      if (h1) glitchHeading(h1, true, true);
      if (h2) glitchHeading(h2, true, true);
    }
    if (flag === "rgb") {
      if (h1) glitchHeading(h1, true, true, { mode: "rgb" });
    }
    if (flag === "band" || flag === "all") {
      if (band) {
        band.style.top = "42vh";
        band.style.height = "11px";
      }
      flashBand(true, flag === "all" ? { rgb: true } : {});
    }
    if (flag === "band-rgb") {
      if (band) {
        band.style.top = "42vh";
        band.style.height = "11px";
      }
      flashBand(true, { rgb: true });
    }
    if (flag === "sort") {
      if (h1) fontSwap(h1, true, "fraktur");
    }
  }

  function start() {
    var i, el, io, fx;
    if (started) return;
    if (reduce.matches) return;
    started = true;

    if (document.fonts && document.fonts.load) {
      document.fonts.load('24px "Bodoni Moda"');
      document.fonts.load("24px UnifrakturMaguntia");
    }

    var nodes = document.querySelectorAll("main h1, main h2");
    for (i = 0; i < nodes.length; i++) {
      wrapHeading(nodes[i]);
      headings.push(nodes[i]);
    }

    band = document.createElement("div");
    band.className = "glitch-band";
    band.setAttribute("aria-hidden", "true");
    ["r", "g", "b"].forEach(function (ch) {
      var elCh = document.createElement("span");
      elCh.className = "g-ch g-ch-" + ch;
      elCh.setAttribute("aria-hidden", "true");
      band.appendChild(elCh);
    });
    body.insertBefore(band, body.firstChild);

    setupLogo();

    io = new IntersectionObserver(function () {
      checkHeadings();
    }, {
      threshold: [0, 0.15, 0.3, 0.5, 0.7, 1]
    });
    for (i = 0; i < headings.length; i++) io.observe(headings[i]);
    headings._io = io;
    window.addEventListener("scroll", checkHeadings, { passive: true });
    window.addEventListener("resize", checkHeadings);
    checkHeadings();

    document.addEventListener("visibilitychange", function () {
      hidden = document.hidden;
      if (hidden) {
        if (bandTimer) clearTimeout(bandTimer);
        if (sortTimer) clearTimeout(sortTimer);
        if (bodyTimer) clearTimeout(bodyTimer);
        if (neonTimer) clearTimeout(neonTimer);
        if (logoTimer) clearTimeout(logoTimer);
        hideBand();
        clearBodyRgb();
        clearLogoSlices();
        for (i = 0; i < headings.length; i++) {
          el = headings[i];
          clearEncore(el);
          clearNeon(el);
          if (el._gHold) continue;
          stopGlitch(el);
          clearSort(el);
        }
      } else {
        scheduleBand();
        scheduleSort();
        scheduleBody();
        scheduleNeon();
        scheduleLogo();
        checkHeadings();
      }
    });

    fx = param("fx");
    if (fx) {
      applyFx(fx);
    } else {
      scheduleBand();
      scheduleSort();
      scheduleBody();
      scheduleNeon();
      scheduleLogo();
    }
  }

  window.__glitchFx = {
    glitch: function (sel, hold, opts) {
      var el;
      if (sel === "h1" || sel === "h2") {
        el = document.querySelector("main " + sel);
      } else if (typeof sel === "number") {
        el = headings[sel];
      } else if (sel) {
        el = document.querySelector(sel);
      } else {
        el = headings[0];
      }
      glitchHeading(el, !!hold, true, opts || {});
      return el;
    },
    band: function (hold, opts) {
      flashBand(!!hold, opts || {});
    },
    sort: function (hold, kind) {
      fontSwap(headings[0], !!hold, kind);
    },
    body: function (hold) {
      return flashBody(!!hold);
    },
    neon: function (hold, sel) {
      var el = sel === "h2" ? headings[1] : headings[0];
      neonFlicker(el || headings[0], !!hold);
    },
    logo: function (hold) {
      flashLogo(!!hold);
    },
    release: function () {
      var i;
      for (i = 0; i < headings.length; i++) {
        stopGlitch(headings[i]);
        clearSort(headings[i]);
        clearNeon(headings[i]);
      }
      hideBand();
      clearBodyRgb();
      clearLogoSlices();
    }
  };

  function kickoff() {
    start();
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(kickoff);
  }
  setTimeout(kickoff, 350);

  if (reduce.addEventListener) {
    reduce.addEventListener("change", function () {
      if (reduce.matches) {
        window.__glitchFx.release();
        if (bandTimer) clearTimeout(bandTimer);
        if (sortTimer) clearTimeout(sortTimer);
        if (bodyTimer) clearTimeout(bodyTimer);
        if (neonTimer) clearTimeout(neonTimer);
        if (logoTimer) clearTimeout(logoTimer);
      }
    });
  }
})();
