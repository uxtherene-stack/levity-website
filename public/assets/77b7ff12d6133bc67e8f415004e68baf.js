(function () {
  if (window.__lvHills) return; window.__lvHills = 1;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ease = 'cubic-bezier(0.2,0.7,0.2,1)';
  var depth = [0.22, 0.16, 0.11, 0.06, 0.03, 0];
  var scenes = [];
  function setup(svg) {
    if (svg.__lv) return; svg.__lv = 1;
    var sun = svg.querySelector('circle');
    var layers = Array.prototype.slice.call(svg.querySelectorAll('path'));
    var s = { svg: svg, sun: sun, layers: layers };
    scenes.push(s);
    var rise = function () {
      if (sun) sun.animate([{ transform: 'translateY(120px)' }, { transform: 'translateY(0)' }], { duration: 2400, delay: 200, easing: ease, fill: 'backwards' });
      layers.forEach(function (l, i) { l.animate([{ transform: 'translateY(' + (50 - i * 5) + 'px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 1400, delay: 100 + i * 110, easing: ease, fill: 'backwards' }); });
    };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { rise(); io.disconnect(); } }, { threshold: 0.25 });
      io.observe(svg);
    } else rise();
    update();
  }
  var raf = 0;
  function update() {
    raf = 0;
    scenes.forEach(function (s) {
      var r = s.svg.getBoundingClientRect();
      var k = Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight));
      if (s.sun) s.sun.style.translate = '0 ' + (k * -40) + 'px';
      s.layers.forEach(function (l, i) { var d = l.hasAttribute('data-follow') ? +l.getAttribute('data-follow') : i; l.style.translate = '0 ' + (k * -60 * (depth[d] || 0)) + 'px'; });
    });
  }
  function scan() {
    var list = document.querySelectorAll('svg[viewBox="0 90 1440 210"], svg[viewBox="0 0 1440 360"]');
    for (var i = 0; i < list.length; i++) if (!list[i].querySelector('[data-sun]')) setup(list[i]);
  }
  if (reduce) return;
  addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  var n = 0, t = setInterval(function () { scan(); if (++n > 40) clearInterval(t); }, 250);
})();
