'use strict';
const assert = require('assert');
globalThis.window = globalThis;
const M = require('../../js/ed/model.js'); globalThis.EdText = { ready: async () => {} };
let CV; try { CV = require('canvas'); } catch (_) { CV = null; }
if (CV) globalThis.document = { createElement: () => CV.createCanvas(1, 1) };
require('../../js/ed/engine.js'); require('../../js/ed/s26.js');
const K = globalThis.EdS26;
const c = M.baseClip({ type: 'image', dur: 4 }); c.mask = { shape: 'circle', size: 0.5 };
K.keyMask(c, 0, { mx: 0 }); K.keyMask(c, 2, { mx: 0.4 });
assert.strictEqual(K.maskAt(c, 1).mx, 0.2, 'halfway between keyframes');
assert.strictEqual(K.maskAt(c, 3).mx, 0.4); assert.strictEqual(K.maskAt(c, 1).size, 0.5);
const d = [0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255];
K.lumaKey(d, { dark: 20, bright: 20, soft: 4 }); assert.deepStrictEqual([d[3], d[7], d[11]], [0, 255, 0]);
console.log('s26 logic: ok');
if (!CV) { console.log('s26 pixels: skipped (no canvas)'); } else {
  const P = globalThis.EdEngine.prototype, mk = () => { const cv = CV.createCanvas(360, 360); return { cv, x: cv.getContext('2d') }; };
  const img = CV.createCanvas(100, 100); img.getContext('2d').fillStyle = '#f00'; img.getContext('2d').fillRect(0, 0, 100, 100);
  const e = Object.create(P); Object.assign(e, { w: 360, h: 360, boxes: {}, _src: () => img, _prep: (c, lt, s, sw, sh) => ({ s, sw, sh }), _anim: () => ({ dx: 0, dy: 0, s: 1, rot: 0 }) });
  const draw = (extra) => { const L = mk(), clip = Object.assign(M.baseClip({ type: 'image' }), extra); assert(e._layer(clip, 0, L)); const px = L.x.getImageData(0, 0, 360, 360).data; let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 200) n++; return n; };
  const full = draw({}); assert.strictEqual(full, 360 * 360);
  const word = draw({ tmask: 'HI' }); assert(word > 1000 && word < full / 2, 'only the letters remain: ' + word);
  assert.strictEqual(draw({ luma: { dark: 60 } }), 0, 'red is darker than the cut-off');
  console.log('s26 pixels: ok');
}
