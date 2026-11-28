(function () {
  var root = document.documentElement;
  var button = document.querySelector(".mode-switch");
  if (!button) return;

  function current() {
    var mode = root.getAttribute("data-mode");
    if (mode === "dark" || mode === "light") return mode;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function label(mode) {
    button.setAttribute("aria-label", mode === "dark" ? "Light mode" : "Dark mode");
  }

  label(current());

  button.addEventListener("click", function () {
    var next = current() === "dark" ? "light" : "dark";
    root.setAttribute("data-mode", next);
    localStorage.setItem("zecer-mode", next);
    label(next);
  });
})();

// Fleuron link: an even 600 ms glide to the top in every browser, as Safari's own smooth scroll is very quick.
(function () {
  document.addEventListener("click", function (e) {
    var link = e.target.closest && e.target.closest('.fin a[href="#start"]');
    if (!link) return;
    e.preventDefault();
    var start = window.scrollY || document.documentElement.scrollTop;
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || start <= 0) { window.scrollTo(0, 0); return; }
    var root = document.documentElement;
    var prev = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    var t0 = null, dur = 600;
    function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min((t - t0) / dur, 1);
      var ease = 1 - Math.pow(1 - p, 3);
      window.scrollTo(0, Math.round(start * (1 - ease)));
      if (p < 1) requestAnimationFrame(step);
      else root.style.scrollBehavior = prev;
    }
    requestAnimationFrame(step);
  });
})();
