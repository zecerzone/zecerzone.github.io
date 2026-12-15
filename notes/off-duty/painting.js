// Off duty: the thumbnail opens the full-size painting over the page. Without this script the thumbnail is a plain link to the image file.
(function () {
  var link = document.querySelector(".painting-open");
  var big = document.querySelector(".painting-big");
  if (!link || !big || typeof big.showModal !== "function") return;

  var shut = big.querySelector(".painting-shut");
  var root = document.documentElement;

  link.setAttribute("aria-haspopup", "dialog");

  link.addEventListener("click", function (e) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    big.showModal();
    root.classList.add("painting-locked");
  });

  big.addEventListener("click", function () {
    big.close();
  });

  if (shut) {
    shut.addEventListener("click", function (e) {
      e.stopPropagation();
      big.close();
    });
  }

  big.addEventListener("close", function () {
    root.classList.remove("painting-locked");
    link.focus({ preventScroll: true });
  });
})();
