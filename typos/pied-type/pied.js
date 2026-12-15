(function () {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var stage = document.querySelector(".pie-stage");
  var para = document.querySelector("p.pie");
  if (!stage || !para) return;

  var text = para.textContent;
  para.setAttribute("aria-label", text);
  para.textContent = "";

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var rand = mulberry32(0x70696564);
  function between(min, max) {
    return min + (max - min) * rand();
  }

  var letters = [];
  var words = text.split(" ");
  words.forEach(function (word, index) {
    if (index > 0) para.appendChild(document.createTextNode(" "));
    var wordSpan = document.createElement("span");
    wordSpan.className = "w";
    Array.from(word).forEach(function (char) {
      var letter = document.createElement("span");
      letter.className = "l";
      letter.textContent = char;
      letter.setAttribute("aria-hidden", "true");
      letters.push({
        el: letter,
        x: between(-40, 40),
        y: between(10, 90),
        r: between(-200, 200),
        delay: between(0, 0.25),
        accent: rand() < 1 / 12
      });
      wordSpan.appendChild(letter);
    });
    para.appendChild(wordSpan);
  });

  function progress() {
    var rect = stage.getBoundingClientRect();
    var distance = rect.height - window.innerHeight;
    if (distance <= 0) return 0;
    var p = -rect.top / distance;
    if (p < 0) return 0;
    if (p > 1) return 1;
    return p;
  }

  function render() {
    var p = progress();
    var eased = p * p * (3 - 2 * p);
    letters.forEach(function (letter) {
      var t = (eased - letter.delay) / (1 - letter.delay);
      if (t < 0) t = 0;
      if (t > 1) t = 1;
      letter.el.style.transform =
        "translate(" + (letter.x * t) + "vw, " + (letter.y * t) + "vh) rotate(" + (letter.r * t) + "deg)";
      if (letter.accent) {
        letter.el.style.color =
          "color-mix(in srgb, var(--accent) " + (t * 100) + "%, var(--ink))";
      }
    });
  }

  var running = false;
  var last = 0;

  function frame() {
    render();
    if (performance.now() - last < 100) requestAnimationFrame(frame);
    else running = false;
  }

  function onScroll() {
    last = performance.now();
    if (!running) {
      running = true;
      requestAnimationFrame(frame);
    }
  }

  render();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
})();
