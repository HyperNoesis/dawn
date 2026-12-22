/* Light Hop: a spark circles a stage lamp; tap to send it outward to the next lamp. Rules are pure so Node can test them. */
(function (root) {
  'use strict';
  var W = 360, H = 440, ORBIT = 34, SPEED = 620;
  function create(rand) {
    var s = { rand: rand || Math.random, score: 0, hops: 0, streak: 0, over: false, flying: null, angle: 0, turn: 1, cam: 0, t: 0 };
    s.from = lamp(180, 340); s.to = next(s, s.from);
    return s;
  }
  function lamp(x, y, drift) { return { x: x, base: x, y: y, drift: drift || 0, phase: 0 }; }
  function next(s, a) {
    var x = 60 + s.rand() * 240, y = a.y - (130 + s.rand() * 50);
    return lamp(x, y, s.hops >= 8 ? Math.min(54, 18 + (s.hops - 8) * 3) : 0);
  }
  function radius(hops) { return Math.max(22, 36 - Math.max(0, hops - 12)); }   // catch ring tightens after hop 12
  function spin(hops) { return Math.min(5, 2.5 + hops * 0.09); }                 // radians per second
  function spark(s) { return s.flying ? { x: s.flying.x, y: s.flying.y } : { x: s.from.x + Math.cos(s.angle) * ORBIT, y: s.from.y + Math.sin(s.angle) * ORBIT }; }
  function tap(s) {
    if (s.over || s.flying) return false;
    var p = spark(s), dx = Math.cos(s.angle), dy = Math.sin(s.angle);
    s.flying = { x: p.x, y: p.y, dx: dx, dy: dy, ox: s.from.x, oy: s.from.y };
    return true;
  }
  /* Advances dt seconds. Returns 'catch', 'perfect', 'miss' or null. */
  function step(s, dt) {
    if (s.over) return null;
    s.t += dt;
    var to = s.to;
    if (to.drift) to.x = Math.max(30, Math.min(W - 30, to.base + Math.sin(s.t * 1.4) * to.drift));
    if (!s.flying) { s.angle += spin(s.hops) * s.turn * dt; return null; }
    var f = s.flying, n = Math.max(1, Math.ceil(SPEED * dt / 8)), d = SPEED * dt / n;
    for (var i = 0; i < n; i++) {
      f.x += f.dx * d; f.y += f.dy * d;
      if (Math.hypot(f.x - to.x, f.y - to.y) <= radius(s.hops)) return land(s);
      if (f.x < -20 || f.x > W + 20 || f.y + s.cam < -20 || f.y + s.cam > H + 20) { s.over = true; return 'miss'; }
    }
    return null;
  }
  function land(s) {
    var f = s.flying, to = s.to;
    var off = Math.abs(f.dx * (to.y - f.oy) - f.dy * (to.x - f.ox));   // how far the shot line passes from the centre
    var perfect = off <= 7;
    s.streak = perfect ? s.streak + 1 : 0;
    s.score += 1 + Math.min(s.streak, 5);
    s.hops++;
    s.angle = Math.atan2(f.y - to.y, f.x - to.x); s.turn = -s.turn; s.flying = null;
    to.drift = 0; to.base = to.x;
    s.from = to; s.to = next(s, to);
    return perfect ? 'perfect' : 'catch';
  }
  var api = { W: W, H: H, ORBIT: ORBIT, create: create, tap: tap, step: step, spark: spark, radius: radius, spin: spin };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.VSLightHop = api;
})(this);
