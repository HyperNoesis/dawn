'use strict';
const assert = require('assert'), L = require('../../js/ed/s62-logic.js');
const d = new Uint8ClampedArray(20 * 20 * 4).fill(90); for (let y = 8; y < 12; y++) for (let x = 8; x < 12; x++) d[(y * 20 + x) * 4] = 255;
L.fillRect(d, 20, 20, 7, 7, 13, 13); assert.strictEqual(d[(10 * 20 + 10) * 4], 90);
const w = 48, A = new Uint8Array(w * w), B = new Uint8Array(w * w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const f = (u, v) => (u * 37 + v * 91 + (u * v) % 53) % 256; A[y * w + x] = f(x, y); B[y * w + x] = f(x - 3, y - 2); }
const F = L.flow(A, B, w, w, 4, 4, 5); assert.ok(Math.abs(F[10] - 3) < 0.5 && Math.abs(F[11] - 2) < 0.5, [F[10], F[11]]);
assert.ok(L.checkLink('http://a.com/x.mp4').error); assert.ok(L.checkLink('javascript:alert(1)').error); assert.strictEqual(L.checkLink('https://a.com/my%20clip.mp4').name, 'my clip.mp4');
console.log('s62 ok');
