const assert = require('assert');
const C = require('../../js/ed/cutout.js');

// run-length coding round-trips, including runs longer than 255 and a gradient edge
const n = 1000, a = new Uint8Array(n); a.fill(255, 300, 700); for (let i = 0; i < 6; i++) a[298 + i] = i * 40;
const z = C.rleEncode(a), back = C.rleDecode(z, n);
assert.deepStrictEqual(Array.from(back), Array.from(a), 'rle round trip');
assert(z.length < a.length / 10, 'rle shrinks a flat matte (' + z.length + ' of ' + a.length + ')');
assert.deepStrictEqual(Array.from(C.rleDecode(C.rleEncode(new Uint8Array(600)), 600)), Array.from(new Uint8Array(600)), 'all zero');

// stabilize: small wobble is calmed, a real move is left alone, equal pixels are untouched
const prev = Uint8Array.from([0, 100, 100, 255, 0]), cur = Uint8Array.from([0, 120, 220, 255, 200]);
C.stabilize(prev, cur);
assert.strictEqual(cur[0], 0); assert.strictEqual(cur[3], 255);
assert.strictEqual(cur[1], 110, 'small change pulled halfway to the previous frame');
assert.strictEqual(cur[2], 220, 'large change (motion) kept');
assert.strictEqual(cur[4], 200, 'large change from 0 kept');

// plan: auto matches the export tier, best is never lower, fast is quickest
const B = { qualityPlan: (q, d) => require('../../js/providers/matte-bake.js') && ({ fast: { export: d === 'low' ? 'small' : 'medium' }, best: { export: d === 'low' ? 'large' : 'xl' }, auto: { export: d === 'low' ? 'medium' : 'large' } })[q] };
assert.deepStrictEqual(C.bakePlan('auto', 'low', B), { tier: 'medium', maxSide: 640, fps: 20, quality: 'auto' });
assert.deepStrictEqual(C.bakePlan('best', 'mid', B), { tier: 'xl', maxSide: 768, fps: 30, quality: 'best' });
assert.strictEqual(C.bakePlan('fast', 'low', B).fps, 12);
assert.strictEqual(C.bakePlan('nonsense', 'mid', B).quality, 'auto');
console.log('cutout-bake: ok');
