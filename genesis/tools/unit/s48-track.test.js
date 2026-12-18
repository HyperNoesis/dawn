'use strict';
/* Step 3.16 F503: the tracker on synthetic footage with a known path. */
const assert = require('assert');
const L = require('../../js/ed/s48-track-logic.js');
const W = 192, H = 108;
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const bg = new Uint8Array(W * H).map(() => 60 + rnd() * 120);          /* fixed busy background */
const subj = new Uint8Array(20 * 20).map(() => 20 + rnd() * 220);      /* the thing to follow */

function frame(cx, cy, o) {
  o = o || {}; const d = Uint8Array.from(bg);
  if (!o.hidden) for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
    const px = Math.round(cx) - 10 + x, py = Math.round(cy) - 10 + y;
    if (px >= 0 && py >= 0 && px < W && py < H) d[py * W + px] = subj[y * 20 + x];
  }
  if (o.gain) for (let i = 0; i < d.length; i++) d[i] = Math.min(255, d[i] * o.gain + (o.add || 0));
  return { w: W, h: H, d };
}
const path = (t) => [30 + 90 * t, 54 + 25 * Math.sin(t * 4)];

/* F503: follows a moving subject within a pixel */
{
  const ts = L.sampleTimes(0, 1.6, 15, 240), frames = ts.map((t) => ({ t, g: frame(...path(t)) }));
  const r = L.track(frames, { x: path(0)[0], y: path(0)[1] }, { box: 24 });
  assert.strictEqual(r.lostAt, null); assert.strictEqual(r.pts.length, ts.length);
  let worst = 0; r.pts.forEach((p, i) => { const [x, y] = path(ts[i]); worst = Math.max(worst, Math.hypot(p.x - x, p.y - y)); });
  assert.ok(worst < 1.6, 'worst error ' + worst.toFixed(2) + ' px');
  assert.ok(!r.flat);
}
/* brightness change does not break it */
{
  const ts = L.sampleTimes(0, 1.2, 15, 240), frames = ts.map((t, i) => ({ t, g: frame(...path(t), i > 6 ? { gain: 0.7, add: 25 } : {}) }));
  const r = L.track(frames, { x: path(0)[0], y: path(0)[1] }, { box: 24 });
  assert.strictEqual(r.lostAt, null);
  const last = r.pts[r.pts.length - 1], [ex, ey] = path(1.2); assert.ok(Math.hypot(last.x - ex, last.y - ey) < 2.5, 'after a brightness change');
}
/* subject disappears: tracking stops, says when, and keeps the points before */
{
  const ts = L.sampleTimes(0, 1.6, 15, 240), frames = ts.map((t, i) => ({ t, g: frame(...path(t), { hidden: i >= 12 }) }));
  const r = L.track(frames, { x: path(0)[0], y: path(0)[1] }, { box: 24 });
  assert.ok(r.lostAt !== null && r.lostAt <= ts[11] + 1e-9 && r.lostAt >= ts[9], 'lostAt ' + r.lostAt);
  assert.ok(r.pts.length >= 10 && r.pts.length < ts.length);
  assert.strictEqual(r.pts[r.pts.length - 1].t, r.lostAt);
}
/* a flat patch is reported, not silently followed */
{
  const flat = { w: W, h: H, d: new Uint8Array(W * H).fill(90) };
  const r = L.track([{ t: 0, g: flat }, { t: 0.1, g: flat }], { x: 90, y: 50 }, { box: 24 });
  assert.ok(r.flat);
}
/* keyframes: few, linear, relative to where the clip started, clip-local times */
{
  const ts = L.sampleTimes(2, 3.6, 15, 240), frames = ts.map((t) => ({ t, g: frame(...path(t - 2)) }));
  const r = L.track(frames, { x: path(0)[0], y: path(0)[1] }, { box: 24 });
  const k = L.toKeyframes(r.pts, { w: W, h: H, clipStart: 2, base: { x: -0.25, y: 0.1 } });
  assert.strictEqual(k.x.length, k.y.length); assert.ok(k.x.length >= 3 && k.x.length <= Math.ceil(r.pts.length * 0.75), k.x.length + ' keys');
  assert.strictEqual(k.x[0].t, 0); assert.ok(Math.abs(k.x[0].v + 0.25) < 1e-9 && Math.abs(k.y[0].v - 0.1) < 1e-9, 'starts at the clip place');
  assert.ok(k.x.every((q) => q.e === 'linear') && k.x.every((q, i) => i === 0 || q.t > k.x[i - 1].t));
  const at = (a, t) => { for (let i = 1; i < a.length; i++) if (t <= a[i].t) { const u = (t - a[i - 1].t) / (a[i].t - a[i - 1].t); return a[i - 1].v + (a[i].v - a[i - 1].v) * u; } return a[a.length - 1].v; };
  let worst = 0; for (let t = 0; t <= 1.6; t += 0.05) { const [x, y] = path(t); worst = Math.max(worst, Math.abs(at(k.x, t) - (-0.25 + (x - path(0)[0]) / W)), Math.abs(at(k.y, t) - (0.1 + (y - path(0)[1]) / H))); }
  assert.ok(worst < 0.012, 'keyframes stay within 1.2% of the frame: ' + worst.toFixed(4));
}
/* helpers */
assert.deepStrictEqual(L.sampleTimes(1, 2, 2, 240), [1, 1.5, 2]);
assert.strictEqual(L.sampleTimes(0, 100, 30, 240).length, 241);
assert.deepStrictEqual(L.simplify([0, 1, 2], [0, 1, 2], [0, 1, 2], 0.01), [0, 2]);
assert.deepStrictEqual(L.simplify([0, 1, 2], [0, 5, 0], [0, 0, 0], 0.01), [0, 1, 2]);
console.log('s48-track: all assertions passed');
