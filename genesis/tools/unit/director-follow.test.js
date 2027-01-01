'use strict';
const test = require('node:test'), assert = require('node:assert');
const D = require('../../js/ed/s75-director-logic.js');
const M = require('../../js/ed/model.js');

const S = 48;
/* a textured still room with a bright square at (x, y) */
function frame(x, y, shift) {
  const lum = new Float32Array(S * S);
  for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) lum[r * S + c] = ((c + (shift || 0)) % 8 < 4 ? 0.3 : 0.55);
  if (x != null) for (let r = Math.round(y * S) - 3; r < Math.round(y * S) + 3; r++) for (let c = Math.round(x * S) - 3; c < Math.round(x * S) + 3; c++) lum[r * S + c] = 0.98;
  return lum;
}
const walk = (from, to) => Array.from({ length: 9 }, (_, i) => frame(from + (to - from) * i / 8, 0.5));

test('a subject walking past a still background is followed', () => {
  const path = D.follow(walk(0.2, 0.8), S);
  assert.ok(path && path.length === 9 && path[0].p === 0 && path[8].p === 1);
  path.forEach((q, i) => assert.ok(Math.abs(q.x - (0.2 + 0.6 * i / 8)) < 0.05, i + ' ' + q.x));
});

test('no following when it is not safe', () => {
  assert.strictEqual(D.follow(Array.from({ length: 9 }, () => frame(0.5, 0.5)), S), null, 'nothing moves');
  assert.strictEqual(D.follow(Array.from({ length: 9 }, (_, i) => frame(null, null, i)), S), null, 'the camera moves');
  assert.strictEqual(D.follow(Array.from({ length: 9 }, (_, i) => frame(i % 2 ? 0.15 : 0.85, 0.5)), S), null, 'it jumps about');
  assert.strictEqual(D.follow(walk(0.45, 0.48), S), null, 'it hardly moves');
});

test('the crop moves with the subject and reframes for another shape', () => {
  const p = M.newProject('t', '9:16'), c = M.baseClip({ type: 'video', assetId: 'a', start: 0, dur: 4, fit: 'fill' });
  M.mainTrack(p).clips.push(c);
  M.followClip(p, c, [{ p: 0, x: 0.2, y: 0.5 }, { p: 1, x: 0.8, y: 0.5 }], 16 / 9);
  assert.deepStrictEqual(c.kf.x.map((q) => q.t), [0, 4]);
  assert.ok(c.kf.x[0].v > 0.5 && c.kf.x[1].v < -0.5, 'left first, then right');
  assert.ok(Math.abs(M.propAt(c, 'x', 2)) < 1e-9);
  const tall = c.kf.x[0].v;
  p.ratio = '1:1'; M.reaim(p);
  assert.ok(c.kf.x[0].v > 0 && c.kf.x[0].v < tall, 'less to move in a wider shape');
  p.ratio = '16:9'; M.reaim(p);
  assert.ok(c.kf.x.every((q) => q.v === 0), 'no crop, no movement');
  p.ratio = '9:16'; M.reaim(p);
  assert.strictEqual(c.kf.x[0].v, tall, 'and back again');
});
