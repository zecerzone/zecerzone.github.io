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
