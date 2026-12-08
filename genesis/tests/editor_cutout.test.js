/* chroma key math + matte store (pure, no DOM) */
const assert = require('assert'), path = require('path');
const C = require(path.join(__dirname, '..', 'js', 'ed', 'cutout.js'));
const px = (r, g, b) => new Uint8ClampedArray([r, g, b, 255]);
const key = (p, ck) => C.keyPixels(p, Object.assign({ color: '#1fd04a', tol: 0.35, soft: 0.2, spill: 0.5 }, ck || {}));
assert.deepEqual(C.hex2rgb('#ff8000'), [255, 128, 0]);
assert.equal(key(px(31, 208, 74))[3], 0, 'exact key colour is transparent');
assert.equal(key(px(20, 230, 60))[3], 0, 'greenish pixel is transparent');
assert.equal(key(px(230, 170, 140))[3], 255, 'skin tone stays opaque');
assert.equal(key(px(220, 30, 30))[3], 255, 'red stays opaque');
assert.equal(key(px(30, 60, 220))[3], 255, 'blue stays opaque against a green key');
assert.equal(key(px(31, 208, 74), { tol: 1, soft: 0 })[3], 0);
const mid = key(px(120, 170, 100), { tol: 0.2, soft: 0.6 })[3]; assert.ok(mid > 0 && mid < 255, 'soft edge has partial alpha ' + mid);
const a1 = key(px(31, 208, 74), { tol: 0.05, soft: 0.01 })[3]; assert.equal(a1, 0);
// despill lowers green on a greenish-white pixel that stays visible
const sp = key(px(200, 235, 205), { tol: 0.05, soft: 0.05, spill: 1 }); assert.ok(sp[3] > 0 && sp[1] < 235, 'spill reduced: g=' + sp[1]);
const sp0 = key(px(200, 235, 205), { tol: 0.05, soft: 0.05, spill: 0 }); assert.equal(sp0[1], 235);
// blue key works too
assert.equal(key(px(27, 75, 255), { color: '#1b4bff' })[3], 0); assert.equal(key(px(31, 208, 74), { color: '#1b4bff' })[3], 255);
// nearest-frame lookup
const frames = [0, 0.1, 0.2, 0.5].map((t) => ({ t, a: new Uint8Array(1) }));
assert.equal(C.nearest(frames, 0.12).t, 0.1); assert.equal(C.nearest(frames, 0.4).t, 0.5); assert.equal(C.nearest(frames, 9).t, 0.5);
C.put('a1', { w: 1, h: 1, frames });
assert.ok(C.matteAt('a1', 0.19)); assert.equal(C.matteAt('a1', 0.19).f.t, 0.2); assert.equal(C.matteAt('a1', 3), null, 'too far from any frame'); assert.equal(C.matteAt('zzz', 0), null);
console.log('cutout OK');
