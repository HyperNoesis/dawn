'use strict';
const assert = require('assert');
globalThis.window = globalThis;
const M = require('../../js/ed/model.js');
const fresh = (o) => { const p = M.newProject('t', '9:16'); const c = M.baseClip(Object.assign({ type: 'video', assetId: 'v', dur: 4 }, o)); M.addClip(p, c); return { p, c }; };
const clips = (p) => p.tracks.find((t) => t.kind === 'main').clips;
{ const { p, c } = fresh(); M.boomerang(p, c.id); const [a, b] = clips(p);
  assert.strictEqual(clips(p).length, 2); assert(b.rev && b.muted); assert.strictEqual(M.srcAt(a, a.dur), M.srcAt(b, 0), 'no jump at the turn'); assert(Math.abs(b.start - 4) < 0.01); }
{ const { p, c } = fresh(); assert.strictEqual(M.loopClip(p, c.id, 3).length, 2); assert.strictEqual(clips(p).length, 3); assert(Math.abs(clips(p)[2].start - 8) < 0.01); }
{ const { p, c } = fresh(); M.setRemap(c, 2, 3);
  assert.strictEqual(M.srcAt(c, 1), 1.5); assert.strictEqual(M.srcAt(c, 3), 3.5);
  const id = M.splitAt(p, c.id, 2); assert.strictEqual(M.srcAt(M.findClip(p, id).c, 0), 3, 'split keeps the picture'); assert.strictEqual(M.srcAt(c, 1), 1.5); }
console.log('s27 time: ok');

let CV; try { CV = require('canvas'); } catch (_) { console.log('s27 blend: skipped (no canvas)'); }
if (CV) {
  globalThis.document = { createElement: () => CV.createCanvas(1, 1) }; globalThis.EdText = { ready: async () => {} };
  require('../../js/ed/engine.js');
  const E = globalThis.EdEngine; E.prototype._src = function () { return frame; };
  const frame = CV.createCanvas(2, 2), fill = (col) => { const x = frame.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 2, 2); };
  require('../../js/ed/s27.js');
  const e = Object.create(E.prototype); e.assets = { v: { fps: 10 } };
  const c = M.baseClip({ type: 'video', assetId: 'v', dur: 4, speed: 0.25, fblend: true });
  const red = (t) => e._src(c, t).getContext('2d').getImageData(0, 0, 1, 1).data[0];
  fill('#000'); assert.strictEqual(red(0), 0);
  fill('#fff'); const mid = red(0.6); /* source 0.15 s = half way through frame 1 */
  assert(mid > 110 && mid < 145, 'half blend, got ' + mid);
  console.log('s27 blend: ok');
}
