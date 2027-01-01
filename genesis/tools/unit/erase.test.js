'use strict';
const test = require('node:test'), assert = require('node:assert');
const L = require('../../js/ed/s80-erase.js');

test('the model sees a square round the paint, kept inside the frame', () => {
  assert.deepStrictEqual(L.region({ x: 500, y: 900, w: 100, h: 300 }, 1080, 1920), { x: 250, y: 750, w: 600, h: 600 });
  assert.deepStrictEqual(L.region({ x: 0, y: 0, w: 10, h: 10 }, 1080, 1920), { x: 0, y: 0, w: 256, h: 256 });
  const big = L.region({ x: 100, y: 100, w: 900, h: 900 }, 1080, 1920);
  assert.ok(big.w === 1080 && big.x === 0 && big.y >= 0 && big.y + big.h <= 1920);
});

test('bounds and spreading a mask', () => {
  const a = new Float32Array(100); a[5 * 10 + 5] = 1;
  assert.deepStrictEqual(L.bounds(a, 10, 10), { x: 5, y: 5, w: 1, h: 1 });
  assert.deepStrictEqual(L.bounds(L.spread(a, 10, 10, 2), 10, 10), { x: 3, y: 3, w: 5, h: 5 });
  const soft = L.spread(L.spread(a, 10, 10, 2), 10, 10, 1, true);
  assert.ok(soft[55] === 1 && soft[5 * 10 + 8] > 0 && soft[5 * 10 + 8] < 1);
  assert.strictEqual(L.bounds(new Float32Array(100), 10, 10), null);
});
