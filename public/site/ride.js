// The front page's ride (decision 0030): scrolling drives the car across the screen, over real stones.
// Plain script (the server's rules allow only scripts from this site). Without it, or on a very short screen, or when
// somebody asked for less motion, the page is an ordinary one with the same words and buttons.
(function () {
  var root = document.documentElement;
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  // Decided again only when the width changes: a phone's address bar slides away as you scroll, and that must not swap the page.
  var width = 0, room = false;
  var fits = function () {
    if (innerWidth !== width) { width = innerWidth; room = innerHeight >= (innerWidth < 900 ? 640 : 540); }
    return room && !calm.matches;
  };
  root.classList.toggle('ride', fits()); // before anything is drawn, so nothing jumps

  document.addEventListener('DOMContentLoaded', function () {
    var way = document.querySelector('.way'), stage = way.querySelector('.stage'), rig = way.querySelector('.rig');
    var beats = [].slice.call(way.querySelectorAll('[data-from]')), stones = [].slice.call(way.querySelectorAll('.stone')), clouds = [].slice.call(way.querySelectorAll('.cloud'));
    var body, wheels = [], rooms = [], bubble;
    var data = { w: 858, h: 414, wheels: [], rooms: [] };
    var W, k, from, travel, rocks = []; // sizes, set by measure()
    var car = { x: null, v: 0, y: 0, vy: 0, tilt: 0, vt: 0 };
    var last = 0, running = false, arrived = false;

    function measure() {
      root.classList.toggle('ride', fits());
      if (!fits()) { arrived = false; return; }
      var w = stage.clientWidth, h = stage.clientHeight, wide = w >= 900 && w > h;
      W = wide ? Math.min(w * 0.52, h * 0.98, 900) : Math.min(w * 0.94, h * 0.9);
      W = Math.min(W, h * (wide ? 0.44 : 0.29) * data.w / data.h); // a short, tall house must still leave room for the words
      k = W / data.w;
      rig.style.width = W + 'px'; rig.style.height = data.h * k + 'px';
      from = -W * 2 / 3;                                  // the front third shows
      travel = (wide ? w - W - w * 0.02 : (w - W) / 2) - from; // all of it, as far right as it goes
      rocks = stones.map(function (s, i) {
        var size = (wide ? [46, 30, 54, 36, 44] : [30, 22, 34, 24, 30])[i % 5], x = w * [0.29, 0.43, 0.55, 0.71, 0.88][i % 5];
        s.style.width = size + 'px'; s.style.left = x - size / 2 + 'px';
        return { x: x, half: size / 2, up: size * 0.34 };
      });
      // in its place from the first drawing (never wait for an animation to show the car), with a little rock on its springs
      var p = progress();
      if (car.x === null) car.vy = 60;
      car.x = from + travel * lurch(p); car.v = 0;
      draw(p);
      wake();
    }

    var progress = function () {
      var far = way.offsetHeight - stage.clientHeight;
      return Math.min(1, Math.max(0, -way.getBoundingClientRect().top / Math.max(1, far)));
    };
    // how far along the road, 0..1: it lurches, slow over the stones and quick between them
    var lurch = function (p) { var t = Math.min(1, p / 0.84); return t - Math.sin(t * Math.PI * 10) * 0.6 / (Math.PI * 10); };

    /** How high the ground lifts a wheel at x: rough grass, and the stones. */
    function ground(x) {
      var up = (Math.sin(x / 13) + Math.sin(x / 7.3)) * 0.9 * k;
      for (var i = 0; i < rocks.length; i++) {
        var reach = rocks[i].half + 20 * k, d = Math.abs(x - rocks[i].x);
        if (d < reach) up = Math.max(up, rocks[i].up * (0.5 + 0.5 * Math.cos(Math.PI * d / reach)));
      }
      return up;
    }

    function step(dt, goal) {
      car.v += ((goal - car.x) * 70 - car.v * 13) * dt;
      car.x += car.v * dt;
      var back = 0, front = 0, n = data.wheels.length || 1;
      for (var i = 0; i < data.wheels.length; i++) {
        var up = ground(car.x + data.wheels[i] * k);
        if (i < n / 2) back = Math.max(back, up); else front = Math.max(front, up);
      }
      // the body sits on soft springs: it follows the wheels late, and too far
      car.vy += (((back + front) * 0.5 - car.y) * 420 - car.vy * 11) * dt;
      car.y += car.vy * dt;
      var lean = Math.max(-1.6, Math.min(1.6, (back - front) * 0.16 / Math.max(0.5, k))) - Math.max(-1.4, Math.min(1.4, (goal - car.x) * 0.012));
      car.vt += ((lean - car.tilt) * 300 - car.vt * 9) * dt;
      car.tilt += car.vt * dt;
    }

    function draw(p) {
      rig.style.transform = 'translate3d(' + car.x.toFixed(2) + 'px,0,0)';
      if (body) body.style.transform = 'translate3d(0,' + (-car.y).toFixed(2) + 'px,0) rotate(' + car.tilt.toFixed(3) + 'deg)';
      for (var i = 0; i < wheels.length; i++) {
        var x = data.wheels[i] * k;
        wheels[i].style.transform = 'translate3d(0,' + (-ground(car.x + x)).toFixed(2) + 'px,0) rotate(' + (car.x / (25 * k)).toFixed(4) + 'rad)';
      }
      clouds.forEach(function (c, i) { c.style.transform = 'translate3d(' + (-p * [90, 170, 130][i % 3]).toFixed(1) + 'px,0,0)'; });
      beats.forEach(function (b) { b.classList.toggle('on', p >= +b.dataset.from && p < +b.dataset.to); });
      // rooms fill in from the front as the car rolls into view, each when somebody wishes for it
      var said = null;
      rooms.forEach(function (r) {
        var done = p >= r.at;
        r.paper.classList.toggle('gone', done);
        if (done && r.say && p < r.at + 0.1) said = r;
      });
      if (bubble) {
        if (said && bubble.textContent !== said.say) { bubble.textContent = said.say; }
        if (said) bubble.style.left = Math.max(-car.x + 12, Math.min(stage.clientWidth - car.x - bubble.offsetWidth - 12, (said.x + said.w / 2) * k - bubble.offsetWidth / 2)) + 'px';
        bubble.classList.toggle('on', !!said);
      }
      if (!arrived && p >= 0.85) arrived = true; else if (arrived && p < 0.79) arrived = false;
      stage.classList.toggle('here', arrived);
    }

    function frame(now) {
      if (!fits()) { running = false; return; }
      var p = progress(), goal = from + travel * lurch(p);
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      for (var left = dt; left > 0; left -= 1 / 240) step(Math.min(left, 1 / 240), goal);
      draw(p);
      var still = Math.abs(goal - car.x) < 0.2 && Math.abs(car.v) < 1 && Math.abs(car.vy) < 1 && Math.abs(car.vt) < 0.2;
      if (still) running = false; else requestAnimationFrame(frame);
    }
    function wake() { if (running || !fits() || !W) return; running = true; last = performance.now(); requestAnimationFrame(frame); }

    function build(d) {
      data = d;
      var el = function (cls, parent) { var e = document.createElement('div'); e.className = cls; parent.appendChild(e); return e; };
      var pc = function (n, of) { return n / of * 100 + '%'; };
      rig.classList.add('built');
      d.wheels.forEach(function (x, i) {
        var w = el('wheel', rig);
        w.style.cssText = 'left:' + pc(x - 30, d.w) + ';top:' + pc(d.h - 58, d.h) + ';width:' + pc(60, d.w) + ';height:' + pc(60, d.h) + ';background-size:' + d.wheels.length * 100 + '% 100%;background-position:' + (d.wheels.length > 1 ? i / (d.wheels.length - 1) * 100 : 0) + '% 0';
        wheels.push(w);
      });
      body = el('body', rig);
      rooms = d.rooms.map(function (r, i) {
        var p = el('paper', body);
        p.style.cssText = 'left:' + pc(r.x + 3, d.w) + ';top:' + pc(r.y + 3, d.h) + ';width:' + pc(r.w - 6, d.w) + ';height:' + pc(r.h - 6, d.h);
        return { x: r.x, w: r.w, say: r.say, paper: p, at: 0.4 + 0.36 * (d.rooms.length > 1 ? i / (d.rooms.length - 1) : 0) };
      });
      bubble = el('bubble', rig);
    }

    // "Sign in" at the top goes straight to the end of the ride, where the buttons are
    way.querySelector('.skip').addEventListener('click', function (e) {
      if (!fits()) return;
      e.preventDefault();
      scrollTo({ top: scrollY + way.getBoundingClientRect().top + way.offsetHeight - stage.clientHeight, behavior: 'smooth' });
      setTimeout(function () { var b = way.querySelector('.end a'); if (arrived) b.focus({ preventScroll: true }); }, 2600);
    });
    rig.addEventListener('pointerdown', function () { car.vy += 260; car.vt -= 26; wake(); }); // poke it and it hops

    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', measure);
    calm.addEventListener('change', measure);
    fetch('/site/car.json').then(function (r) { return r.json(); }).then(build).catch(function () { rig.classList.add('whole'); }).then(measure);
  });
})();
