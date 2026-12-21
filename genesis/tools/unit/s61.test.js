'use strict';
const assert = require('assert'), L = require('../../js/ed/s61-logic.js');
(async () => {
  const t = { name: 'x', ratio: '9:16', fps: 30, bg: { type: 'blur' }, slots: [{ type: 'video', dur: 4 }], layers: [{ type: 'text', start: 0, dur: 2, assetId: 'a1', text: { str: 'Hi', img: 'https://evil.example/a.png' } }, { type: 'video' }] };
  const back = await L.decodeTemplate(await L.encodeTemplate(t));
  assert.strictEqual(back.layers.length, 1); assert.strictEqual(back.layers[0].text.str, 'Hi'); assert.strictEqual(back.layers[0].text.img, ''); assert.ok(!('assetId' in back.layers[0]));
  assert.strictEqual(await L.decodeTemplate('!!'), null); assert.strictEqual(await L.decodeTemplate('AAAA'), null); assert.strictEqual(L.checkTemplate({ ratio: 'x', slots: [], layers: [] }), null);
  assert.ok(!Object.prototype.hasOwnProperty.call(L.checkTemplate(JSON.parse('{"ratio":"1:1","slots":[{"type":"image","__proto__":{"a":1}}],"layers":[]}')).slots[0], '__proto__'));
  for (const id of Object.keys(L.LAYOUTS)) L.cellRects(id, 900, 1600, 20).forEach((r) => assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 900.001 && r.y + r.h <= 1600.001 && r.w > 0 && r.h > 0));
  const W = 40, d = new Uint8ClampedArray(W * W * 4).fill(200), at = (x, y) => (y * W + x) * 4; d.set([0, 0, 0, 255], at(20, 20));
  L.healSpot(d, W, W, 20, 20, 3); assert.ok(Math.abs(d[at(20, 20)] - 200) <= 2); assert.strictEqual(d[at(1, 1)], 200);
  d.set([220, 30, 30, 255], at(10, 10)); d.set([120, 100, 90, 255], at(11, 10)); assert.strictEqual(L.fixRedEye(d, W, W, 10, 10, 3), 1); assert.ok(d[at(10, 10)] < 40); assert.strictEqual(d[at(11, 10)], 120);
  console.log('s61 ok');
})().catch((e) => { console.error(e); process.exit(1); });
