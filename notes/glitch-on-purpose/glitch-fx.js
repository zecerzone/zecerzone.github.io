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
    var dx1 = (Math.random() < 0.5 ? -1 : 1) * rand(0.04, 0.08);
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
      addSlice(el, "var(--accent)", "inset(12% 0 58% 0)", dx1, true);
      addSlice(el, "var(--muted)", "inset(55% 0 12% 0)", dx2, true);
    } else {
      addSlice(el, "rgb(220, 32, 32)", "inset(8% 0 62% 0)", dx1, true);
      addSlice(el, "rgb(16, 170, 56)", "inset(30% 0 34% 0)", dx1 * -0.2, true);
      addSlice(el, "rgb(32, 64, 230)", "inset(58% 0 8% 0)", dx2, true);
    }

    function pose(amp) {
      var i, x, y, sign;
      for (i = 0; i < picks.length; i++) {
        sign = i % 2 === 0 ? 1 : -1;
        x = sign * rand(0.04 * amp, 0.11 * amp);
        y = rand(-0.04 * amp, 0.04 * amp);
        picks[i].classList.add("is-jitter");
        picks[i].style.transform = "translate(" + x.toFixed(3) + "em, " + y.toFixed(3) + "em)";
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

  function clearEncore(el) {
    if (el && el._gEncore) {
      clearTimeout(el._gEncore);
      el._gEncore = 0;
    }
  }

  function scheduleEncore(el) {
    clearEncore(el);
    if (hidden || !el || !el._gInView) return;
    el._gEncore = setTimeout(function () {
      el._gEncore = 0;
      if (hidden || !el._gInView) return;
      if (!el._gHold) glitchHeading(el, false);
      scheduleEncore(el);
    }, Math.floor(rand(ENCORE_MIN, ENCORE_MAX)));
  }

  function onIntersect(entries) {
    var i, entry, el, due;
    for (i = 0; i < entries.length; i++) {
      entry = entries[i];
      el = entry.target;
      el._gInView = entry.isIntersecting;
      if (!entry.isIntersecting) {
        clearEncore(el);
        continue;
      }
      due = !el._gPlayed || (Date.now() - el._gLast > ENCORE_MIN);
      if (due && !el._gHold) {
        el._gPlayed = true;
        (function (target) {
          var id = setTimeout(function () {
            if (!hidden && target._gInView) glitchHeading(target, false);
          }, 40);
          if (!target._gTicks) target._gTicks = [];
          target._gTicks.push(id);
        })(el);
      }
      scheduleEncore(el);
    }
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

    io = new IntersectionObserver(onIntersect, {
      threshold: 0.5,
      rootMargin: "0px 0px -6% 0px"
    });
    for (i = 0; i < headings.length; i++) io.observe(headings[i]);
    headings._io = io;

    document.addEventListener("visibilitychange", function () {
      hidden = document.hidden;
      if (hidden) {
        if (bandTimer) clearTimeout(bandTimer);
        if (sortTimer) clearTimeout(sortTimer);
        hideBand();
        for (i = 0; i < headings.length; i++) {
          el = headings[i];
          clearEncore(el);
          if (el._gHold) continue;
          stopGlitch(el);
          clearSort(el);
        }
      } else {
        scheduleBand();
        scheduleSort();
        for (i = 0; i < headings.length; i++) {
          if (headings[i]._gInView) scheduleEncore(headings[i]);
        }
      }
    });

    fx = param("fx");
    if (fx) {
      applyFx(fx);
    } else {
      scheduleBand();
      scheduleSort();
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
    release: function () {
      var i;
      for (i = 0; i < headings.length; i++) {
        stopGlitch(headings[i]);
        clearSort(headings[i]);
      }
      hideBand();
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
      }
    });
  }
})();
