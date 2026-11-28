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

// Fleuron link: smooth scroll to the top in every browser (Safari ignores the CSS version for fragment jumps).
(function () {
  document.addEventListener("click", function (e) {
    var link = e.target.closest && e.target.closest('.fin a[href="#start"]');
    if (!link) return;
    e.preventDefault();
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
    if (history.replaceState) history.replaceState(null, "", location.pathname + location.search);
  });
})();
