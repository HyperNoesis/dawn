const assert = require('assert'), path = require('path'), ed = (f) => require(path.join(__dirname, '..', '..', 'js', 'ed', f));
const M = ed('model.js'), G = ed('gpu.js');
const at = (a, v) => { const l = G.toneLut(a), i = Math.round(v * 16); return l.d[(i * 289 + i * 17 + i) * 4]; };
assert.ok(at({ sh: 100 }, 0.25) > at({}, 0.25)); assert.ok(at({ hl: -100 }, 0.75) < at({}, 0.75));
assert.ok(at({ bk: 100 }, 0) > 0); assert.ok(at({ wh: -100 }, 1) < 255); assert.equal(at({ sh: 100 }, 0), 0);
const d = new Uint8ClampedArray(36).fill(100); d[16] = 150; G.sharpenPixels(d, 3, 3, 0.5); assert.ok(d[16] > 150);
const p = M.newProject('t', '9:16'), a = M.baseClip({ type: 'video', assetId: 'a', dur: 2 }), b = M.baseClip({ type: 'video', assetId: 'a', dur: 2 });
M.addClip(p, a); M.addClip(p, b); a.adj = { sh: 40 }; assert.equal(M.copyGrade(p, a), 1); assert.equal(b.adj.sh, 40);
console.log('s115 colour tests passed');
