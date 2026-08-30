/* Paw Paw Bot — shared site runtime: nav, starfield, reveal, 3D tilt */
(function () {
  "use strict";

  /* ── mobile nav ── */
  var burger = document.querySelector(".nav-burger");
  var links = document.querySelector(".nav-links");
  if (burger && links) {
    burger.addEventListener("click", function () {
      links.classList.toggle("open");
      burger.textContent = links.classList.contains("open") ? "✕" : "☰";
    });
    links.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        links.classList.remove("open");
        burger.textContent = "☰";
      });
    });
  }

  /* ── canvas starfield (parallax with mouse) ── */
  var canvas = document.getElementById("stars");
  if (canvas) {
    var ctx = canvas.getContext("2d");
    var stars = [];
    var mx = 0, my = 0;
    var COLORS = ["#ff79c6", "#8be9fd", "#bd93f9", "#f8f8f2", "#f1fa8c"];

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    for (var i = 0; i < 140; i++) {
      stars.push({
        x: Math.random(), y: Math.random(),
        z: 0.25 + Math.random() * 0.75,          /* depth → parallax + size */
        r: 0.4 + Math.random() * 1.5,
        c: COLORS[(Math.random() * COLORS.length) | 0],
        p: Math.random() * Math.PI * 2,          /* twinkle phase */
        s: 0.4 + Math.random() * 1.2             /* twinkle speed */
      });
    }

    window.addEventListener("pointermove", function (e) {
      mx = (e.clientX / window.innerWidth - 0.5) * 2;
      my = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });

    var t = 0;
    (function tick() {
      t += 0.016;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var tw = 0.45 + 0.55 * Math.abs(Math.sin(t * s.s + s.p));
        var x = s.x * canvas.width - mx * 26 * s.z;
        var y = s.y * canvas.height - my * 26 * s.z;
        ctx.globalAlpha = tw * s.z;
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.arc(x, y, s.r * s.z * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(tick);
    })();
  }

  /* ── reveal on scroll ── */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) {
        en.target.classList.add("in");
        io.unobserve(en.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach(function (el) { io.observe(el); });

  /* ── 3D tilt on cards ── */
  var fine = window.matchMedia("(pointer: fine)").matches;
  if (fine) {
    document.querySelectorAll(".card").forEach(function (card) {
      card.addEventListener("pointermove", function (e) {
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform =
          "perspective(900px) rotateY(" + (px * 10).toFixed(2) + "deg)" +
          " rotateX(" + (-py * 10).toFixed(2) + "deg) translateY(-4px)";
      });
      card.addEventListener("pointerleave", function () {
        card.style.transform = "";
      });
    });
  }
})();
