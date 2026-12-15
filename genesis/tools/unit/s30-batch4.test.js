/* Batch 4 logic: clipping stats, zebra mask, Dehaze filter, Pro flag sync. */
const assert = require('assert'); global.window = global;
require('../../js/ed/model.js'); const M = global.EdModel, B = require('../../js/ed/s30-batch4.js');
const px = (n, f) => { const d = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const c = f(i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } return d; };
/* clip stats: a quarter black, a quarter white, the rest grey */
const cs = B.clipStats(px(100, (i) => (i < 25 ? [0, 0, 0] : i < 50 ? [255, 255, 255] : [120, 120, 120])));
assert(Math.abs(cs.shadows - 0.25) < 1e-9 && Math.abs(cs.highlights - 0.25) < 1e-9, JSON.stringify(cs));
assert.deepStrictEqual(B.clipStats(new Uint8ClampedArray(0)), { shadows: 0, highlights: 0 });
assert.strictEqual(B.clipStats(px(10, () => [255, 255, 40])).highlights, 0, 'a channel below the line is not blown');
/* zebra: stripes only on white pixels */
const W = 16, H = 8, z = B.zebraMask(px(W * H, (i) => ((i % W) < 8 ? [255, 255, 255] : [100, 100, 100])), W, H);
let left = 0, right = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (z[(y * W + x) * 4 + 3] > 0) { if (x < 8) left++; else right++; }
assert(left > 10 && right === 0, 'stripes on the white half only: ' + left + '/' + right);
/* dehaze filter: more contrast and colour above zero, less below, nothing at zero */
assert.strictEqual(B.dehazeFilter(0), ''); const up = B.dehazeFilter(100), dn = B.dehazeFilter(-100);
assert(/contrast\(1\.350\) saturate\(1\.250\) brightness\(0\.900\)/.test(up), up); assert(/contrast\(0\.650\) saturate\(0\.750\) brightness\(1\.100\)/.test(dn), dn);
assert(B.dehazeFilter(500) === up, 'clamped');
/* Pro sync */
const p = M.newProject('T', '9:16'); const a = M.baseClip({ type: 'video' }), b = M.baseClip({ type: 'video' }); p.tracks[0].clips.push(a, b);
assert.strictEqual(B.proSync(p), 0); assert(!a.pro);
a.adj.dh = 20; assert.strictEqual(B.proSync(p), 1); assert(a.pro && a.proAuto && a.proName === 'Dehaze' && !b.pro);
a.adj.cl = 30; B.proSync(p); assert.strictEqual(a.proName, 'Dehaze + Clarity');
a.adj.dh = 0; a.adj.cl = 0; assert.strictEqual(B.proSync(p), 0); assert(!a.pro && !a.proAuto && !a.proName, 'flag removed when the tools are off');
b.pro = true; b.proName = 'Other'; B.proSync(p); assert(b.pro && b.proName === 'Other', 'a Pro flag we did not set is left alone');
assert.strictEqual(B.fmt(65.25), '1:05.3'.replace('5.3', '5.3')); 
console.log('s30-batch4 OK');
