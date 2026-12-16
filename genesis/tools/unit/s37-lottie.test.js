const assert = require('assert'), L = require('../../js/ed/s37-lottie.js');
const ok = { w: 100, h: 100, fr: 30, ip: 0, op: 60, layers: [] };
assert(L.check(JSON.stringify(ok)).data);
assert(L.check('nope').error);
assert(L.check(JSON.stringify({ ...ok, assets: [{ p: 'a.png' }] })).error);
assert.strictEqual(L.frameAt(ok, 3), 30);
console.log('s37 lottie ok');
