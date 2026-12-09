// LUT maths: .cube parsing, identity, built-ins, pack/unpack, strength. GPU parity is checked in editor_gpu_e2e.py.
const assert = require('assert'), path = require('path'); const G = require(path.join(__dirname, '..', 'js', 'ed', 'gpu.js'));
// identity LUT leaves pixels within 1 level (8-bit table, trilinear)
const id = G.identity(9), px = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 12, 130, 240, 255, 77, 33, 190, 128]), orig = px.slice();
G.applyCPU(px, id, 1); for (let i = 0; i < px.length; i++) assert.ok(Math.abs(px[i] - orig[i]) <= 1, 'identity moved ' + orig[i] + ' to ' + px[i]);
// strength 0 is a no-op, transparent pixels untouched
const t = new Uint8ClampedArray([10, 20, 30, 0]), b = G.builtin('teal-orange'); G.applyCPU(t, b, 1); assert.deepEqual(Array.from(t), [10, 20, 30, 0]);
const z = new Uint8ClampedArray([90, 120, 200, 255]), z0 = z.slice(); G.applyCPU(z, b, 0); assert.deepEqual(Array.from(z), Array.from(z0));
// every built-in changes mid grey colours but keeps black/white sane, and half strength sits between
G.LOOKS.forEach((lk) => {
  const l = G.builtin(lk.id), c = new Uint8ClampedArray([140, 110, 90, 255]); G.applyCPU(c, l, 1);
  assert.ok(Math.abs(c[0] - 140) + Math.abs(c[1] - 110) + Math.abs(c[2] - 90) > 6, lk.id + ' changes colour');
  const h = new Uint8ClampedArray([140, 110, 90, 255]); G.applyCPU(h, l, 0.5); [0, 1, 2].forEach((i) => assert.ok(Math.abs(h[i] - (c[i] + [140, 110, 90][i]) / 2) <= 2, lk.id + ' half strength'));
  const bw = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]); G.applyCPU(bw, l, 1); assert.ok(bw[0] < 60 && bw[4] > 180, lk.id + ' keeps black dark and white bright');
});
// .cube parsing: a hand-written 2x2x2 LUT that inverts colours (red fastest)
const cube = ['# test', 'TITLE "Invert"', 'LUT_3D_SIZE 2', '1 1 1', '0 1 1', '1 0 1', '0 0 1', '1 1 0', '0 1 0', '1 0 0', '0 0 0'].join('\n');
const inv = G.parseCube(cube); assert.equal(inv.size, 2); assert.equal(inv.name, 'Invert');
const q = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 255, 100, 200, 50, 255]); G.applyCPU(q, inv, 1);
assert.deepEqual(Array.from(q.slice(0, 4)), [0, 255, 255, 255]); assert.deepEqual(Array.from(q.slice(4, 8)), [255, 255, 255, 255]);
assert.ok(Math.abs(q[8] - 155) <= 1 && Math.abs(q[9] - 55) <= 1 && Math.abs(q[10] - 205) <= 1, 'trilinear invert');
// parser errors are readable
assert.throws(() => G.parseCube('LUT_1D_SIZE 4\n0 0 0\n1 1 1'), /1D/); assert.throws(() => G.parseCube('hello'), /valid/); assert.throws(() => G.parseCube('LUT_3D_SIZE 2\n0 0 0'), /incomplete/);
// domain scaling
const dom = G.parseCube('DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2\nLUT_3D_SIZE 2\n' + ['0 0 0', '2 0 0', '0 2 0', '2 2 0', '0 0 2', '2 0 2', '0 2 2', '2 2 2'].join('\n')); assert.equal(dom.d[4], 255);
// pack/unpack round trip
const pk = G.pack(inv), up = G.unpack(pk); assert.deepEqual(Array.from(up.d), Array.from(inv.d)); assert.equal(up.size, 2);
// a 33-point LUT parses and packs small enough to live in a project (about 144 KB base64)
const big = ['LUT_3D_SIZE 33']; for (let i = 0; i < 33 ** 3; i++) big.push('0.5 0.5 0.5'); const bl = G.parseCube(big.join('\n')); assert.ok(G.pack(bl).b64.length < 150000);
console.log('gpu/lut unit tests passed');
