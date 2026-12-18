const assert = require('assert'), M = require('../../js/ed/model.js'); globalThis.EdModel = M; const E = require('../../js/ed/s45-motion.js');
const line = E.resample([[0, 0], [0.1, 0], [1, 0]], 5).map((p) => +p[0].toFixed(2)); assert.deepStrictEqual(line, [0, 0.25, 0.5, 0.75, 1]);
const c = M.baseClip({ type: 'image', start: 0, dur: 2 });
assert(E.applyPath(c, [[0.2, 0.5], [0.8, 0.5], [0.8, 0.9]])); assert.strictEqual(c.kf.x.length, 17);
assert(Math.abs(M.propAt(c, 'x', 0) + 0.3) < 1e-6 && Math.abs(M.propAt(c, 'y', 2) - 0.4) < 1e-6);
assert(!E.applyPath(c, [[0.5, 0.5]]));
assert.strictEqual(E.camera({ move: 'in' }, 0, 3).z, 0); assert.strictEqual(E.camera({ move: 'in' }, 3, 3).z, 1); assert.strictEqual(E.camera({ move: 'out' }, 3, 3).z, 0);
console.log('s45 motion OK');
