'use strict';
const assert = require('assert');
require('../../js/ed/model.js');
const M = globalThis.EdModel;
const c = { vol: 1, kf: {}, tf: { x: 0, y: 0, s: 1, r: 0, o: 1 } };
assert.deepStrictEqual(['sx', 'sy', 'ax', 'ay'].map((k) => M.propAt(c, k, 0)), [1, 1, 0, 0], 'old projects keep their look');
M.setProp(c, 'sx', 2, 0); assert.strictEqual(M.propAt(c, 'sx', 0), 2);
['color-dodge', 'color-burn', 'hard-light', 'lighter'].forEach((b) => assert(M.BLENDS.some((x) => x[0] === b), b));
console.log('s25 transform: ok');

/* pixel check through the real engine layer path; needs the `canvas` package */
let CV; try { CV = require('canvas'); } catch (_) { console.log('s25 pixels: skipped (no canvas)'); }
if (CV) {
  globalThis.window = globalThis; globalThis.EdText = { ready: async () => {} };
  globalThis.document = { createElement: () => CV.createCanvas(1, 1) };
  require('../../js/ed/engine.js');
  const P = globalThis.EdEngine.prototype, mk = () => { const cv = CV.createCanvas(360, 360); return { cv, x: cv.getContext('2d') }; };
  const img = CV.createCanvas(100, 100); img.getContext('2d').fillStyle = '#f00'; img.getContext('2d').fillRect(0, 0, 100, 100);
  const draw = (tf, deco) => {
    const L = mk(), e = Object.create(P); Object.assign(e, { w: 360, h: 360, boxes: {}, _src: () => img, _prep: (c, lt, s, sw, sh) => ({ s, sw, sh }), _anim: () => ({ dx: 0, dy: 0, s: 1, rot: 0 }) });
    const c = M.baseClip({ type: 'image' }); Object.assign(c.tf, tf); c.deco = deco;
    assert(P._layer.call(e, c, 0, L)); return { box: e.boxes[c.id], a: (x, y) => L.x.getImageData(x, y, 1, 1).data[3] };
  };
  assert.strictEqual(draw({ s: 0.5, sx: 0.5 }).box.w, 90, 'width scales alone');
  assert.strictEqual(draw({ ax: -0.5 }).box.cx, 180, 'anchor alone moves nothing at 100%');
  assert.strictEqual(draw({ s: 0.5, ax: -0.5 }).box.cx, 90, 'scaling keeps the left edge');
  assert.strictEqual(draw({ sx: 2, ax: -0.5 }).box.cx, 360, 'left edge stays put when widened');
  assert.strictEqual(draw({ s: 0.5 }).a(80, 180), 0);
  assert(draw({ s: 0.5 }, { outline: 12 }).a(84, 180) > 200, 'outline drawn outside the layer');
  assert(draw({ s: 0.5 }, { shadow: 20 }).a(275, 275) > 0, 'shadow cast down and right');
  console.log('s25 pixels: ok');
}
