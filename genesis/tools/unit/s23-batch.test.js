/* Batch 3 logic: histogram stats, auto colour, waveform, vectorscope, late frames, project info. */
const assert = require('assert'); global.window = global;
require('../../js/ed/model.js'); const M = global.EdModel, B = require('../../js/ed/s23-batch.js');
const px = (n, f) => { const d = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const c = f(i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } return d; };
/* analyse */
let st = B.analyse(px(100, () => [128, 128, 128]));
assert.strictEqual(st.n, 100); assert.strictEqual(st.hist.r[128], 100); assert(Math.abs(st.mean.l - 128 / 255) < 0.01); assert(st.sat === 0);
assert.strictEqual(B.analyse(new Uint8ClampedArray(0)).n, 0); assert.strictEqual(B.analyse(new Uint8ClampedArray([9, 9, 9, 0])).n, 0, 'transparent pixels ignored');
/* auto colour: dark and flat gets lifted and stretched, a balanced ramp is left alone, a washed-out one gets more contrast */
const dark = B.autoFix(B.analyse(px(1000, (i) => { const v = 20 + (i % 40); return [v, v, v]; })));
assert(dark.br > 10 && dark.co > 10, 'dark flat frame lifted: ' + JSON.stringify(dark));
const ramp = B.autoFix(B.analyse(px(1000, (i) => { const v = 8 + Math.round(i / 999 * 239); return [v, v, v]; })));
assert(Math.abs(ramp.br) <= 6 && Math.abs(ramp.co) <= 6 && ramp.sa >= 0, 'balanced ramp barely changes: ' + JSON.stringify(ramp));
const wash = B.autoFix(B.analyse(px(1000, (i) => { const v = 150 + (i % 30); return [v, v, v]; }))); assert(wash.co > 10, 'washed out gets contrast');
const cool = B.autoFix(B.analyse(px(1000, (i) => { const v = 40 + Math.round(i / 999 * 180); return [v - 30, v, v + 30]; }))); assert(cool.te > 0, 'cool picture is warmed');
const warm = B.autoFix(B.analyse(px(1000, (i) => { const v = 40 + Math.round(i / 999 * 180); return [v + 30, v, v - 30]; }))); assert(warm.te < 0, 'warm picture is cooled');
assert.deepStrictEqual(B.autoFix(null), { br: 0, co: 0, sa: 0, te: 0 });
/* waveform: a left half black and right half white lights the bottom row on the left and the top row on the right */
const W = 40, H = 20, d = px(W * H, (i) => ((i % W) < W / 2 ? [0, 0, 0] : [255, 255, 255]));
const wf = B.waveform(d, W, H, 40, 10), at = (a, x, y, w) => a[(y * w + x) * 4 + 1];
assert.strictEqual(wf.length, 40 * 10 * 4); assert(at(wf, 5, 9, 40) > 100 && at(wf, 5, 0, 40) === 0 && at(wf, 35, 0, 40) > 100 && at(wf, 35, 9, 40) === 0, 'waveform places dark low and bright high');
/* vectorscope: grey in the middle, red top-left, blue bottom-right of centre */
const S0 = 33, mid = (S0 - 1) / 2, vg = B.vectorscope(px(50, () => [128, 128, 128]), S0); assert(at(vg, mid, mid, S0) > 100, 'grey at the centre');
const vr = B.vectorscope(px(50, () => [255, 0, 0]), S0); let rx = -1, ry = -1; for (let y = 0; y < S0; y++) for (let x = 0; x < S0; x++) if (at(vr, x, y, S0) > 100) { rx = x; ry = y; } assert(rx < mid && ry < mid, 'red is up and to the left: ' + rx + ',' + ry);
const vb = B.vectorscope(px(50, () => [0, 0, 255]), S0); let bx = -1, by = -1; for (let y = 0; y < S0; y++) for (let x = 0; x < S0; x++) if (at(vb, x, y, S0) > 100) { bx = x; by = y; } assert(bx > mid && by > mid, 'blue is down and to the right');
/* late frames */
assert.strictEqual(B.lateFrames(16.7, 16.7), 0); assert.strictEqual(B.lateFrames(18, 16.7), 0); assert.strictEqual(B.lateFrames(50, 16.7), 2); assert.strictEqual(B.lateFrames(33.4, 33.4), 0);
assert.strictEqual(B.lateFrames(5000, 16.7), 0, 'a long pause is not counted as late frames'); assert.strictEqual(B.lateFrames(NaN, 16.7), 0);
/* project info */
const p = M.newProject('T', '9:16'); const info = B.projectInfo(p, M); assert.strictEqual(info.length, '0:00'); assert.strictEqual(info.canvas, '9:16'); assert.strictEqual(info.clips, 0); assert.strictEqual(info.tracks, 1); assert.strictEqual(B.projectInfo(M.newProject('c', 'c:1080x1350'), M).canvas, '1080×1350');
console.log('s23-batch OK');
