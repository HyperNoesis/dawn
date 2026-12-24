const assert = require('assert'), cp = require('child_process'), Q = require('../../js/ed/s42-quality.js');
/* ---- audio ---- */
const fs = 48000, a = new Float32Array(fs * 2); a.fill(0.2); for (let i = 0; i < 6; i++) a[fs + i] = 1; for (let i = 0; i < 2; i++) a[5000 + i] = 1; /* a 6-sample run at 1.0 s, a 2-sample run that is not clipping */
const runs = Q.clippedRuns([a], fs); assert.strictEqual(runs.length, 1); assert(Math.abs(runs[0].t - (fs + 2) / fs) < 0.001);
assert.strictEqual(Q.loudnessIssue(-14.2, -14, -2, -1, 9), null);
assert(/cannot raise/.test(Q.loudnessIssue(-40, -14, -20, -1, 9).msg) && Q.loudnessIssue(-40, -14, -20, -1, 9).sev === 'warn');
/* ---- black frames ---- */
const S = []; for (let i = 0; i < 20; i++) S.push({ t: i * 0.5, mean: i >= 4 && i < 9 ? 0.005 : 0.4, max: i >= 4 && i < 9 ? 0.02 : 0.9 });
const bl = Q.blackRuns(S, 0.5, 0.5); assert.strictEqual(bl.length, 1); assert(bl[0].from === 2 && bl[0].to === 4.5);
assert.strictEqual(Q.blackRuns([{ t: 0, mean: 0, max: 0 }], 0.5, 1).length, 0, 'one short black sample is not an issue');
/* ---- offline, upscale, text ---- */
const p = { assets: { a1: { name: 'Beach.mp4', w: 640, h: 360 }, a2: { name: 'Gone.mp4', w: 1920, h: 1080 } }, tracks: [{ clips: [
  { id: 'c1', type: 'video', assetId: 'a1', start: 1, dur: 3, fit: 'fill', tf: { s: 1 } }, { id: 'c2', type: 'video', assetId: 'a2', start: 5, dur: 2, fit: 'fit', tf: { s: 1 } }, { id: 'c3', type: 'video', assetId: 'a2', start: 9, dur: 2, fit: 'fit', tf: { s: 1 } }] }] };
const off = Q.offlineClips(p, (id) => id !== 'a2'); assert.deepStrictEqual(off.map((x) => x.clipId), ['c2', 'c3']); assert(off.every((x) => x.sev === 'bad' && /Gone/.test(x.msg)));
const up = Q.upscaledClips(p, 1080, 1920, null); assert.deepStrictEqual(up.map((x) => x.clipId), ['c1'], '640x360 filling 1080x1920 is 5.3x; 1920x1080 fit into 1080 wide is 0.56x'); assert.strictEqual(up[0].sev, 'bad');
const tx = Q.textOutside({ t1: { cx: 540, cy: 960, w: 400, h: 100, r: 0 }, t2: { cx: 1000, cy: 960, w: 400, h: 100, r: 0 }, t3: { cx: 540, cy: 20, w: 300, h: 60, r: 0 } }, 1080, 1920, { t2: 3, t3: 7 });
assert.deepStrictEqual(tx.map((x) => x.clipId).sort(), ['t2', 't3']); assert(tx.find((x) => x.clipId === 't2').sev === 'bad' && tx.find((x) => x.clipId === 't2').at === 3);
assert.deepStrictEqual(Q.sortIssues([{ sev: 'info', at: 0 }, { sev: 'bad', at: 9 }, { sev: 'bad', at: 2 }]).map((x) => x.at), [2, 9, 0]);
/* ---- scopes against a reference tool: ffmpeg signalstats (BT.709, full range) on a test chart and on SMPTE bars ---- */
let ref = true; try { cp.execSync('ffmpeg -version', { stdio: 'ignore' }); } catch (_) { ref = false; }
if (!ref) console.log('ffmpeg not found: reference comparison skipped');
else for (const src of ['testsrc2', 'smptebars', 'rgbtestsrc', 'yuvtestsrc']) {
  const sz = '320x240', rgba = cp.execSync(`ffmpeg -loglevel error -f lavfi -i "${src}=size=${sz}:rate=1,format=rgb24" -frames:v 1 -f rawvideo -pix_fmt rgba -`, { maxBuffer: 1e8 });
  const out = cp.execSync(`ffmpeg -loglevel error -f lavfi -i "${src}=size=${sz}:rate=1,format=rgb24" -frames:v 1 -vf "scale=in_range=full:out_range=full:out_color_matrix=bt709,format=yuvj444p,signalstats,metadata=print:file=-" -f null - `, { maxBuffer: 1e8 }).toString();
  const R = {}; out.split('\n').forEach((l) => { const m = /signalstats\.(\w+)=([\d.]+)/.exec(l); if (m) R[m[1]] = +m[2]; });
  const A = Q.analyse(new Uint8Array(rgba), 320, 240).stats;
  // FFmpeg 8/libswscale shifts generated-chart chroma averages and luma extrema by up to 2 code values.
  const pair = [['YAVG', A.yAvg, 1], ['UAVG', A.uAvg, 2], ['VAVG', A.vAvg, 2], ['YMIN', A.yMin, 2], ['YMAX', A.yMax, 2], ['UMIN', A.uMin, 2], ['UMAX', A.uMax, 2], ['VMIN', A.vMin, 2], ['VMAX', A.vMax, 2]];
  const mismatches = pair.filter(([k, got, tol]) => Math.abs(got - R[k]) > tol);
  assert.strictEqual(mismatches.length, 0, src + ' mismatches: ' + mismatches.map(([k, got, tol]) => k + ' ours ' + got + ', ffmpeg ' + R[k] + ', tolerance ' + tol).join('; '));
  console.log(src, 'matches ffmpeg:', pair.map(([k, g]) => k + ' ' + (+g).toFixed(1) + '/' + R[k]).join('  '));
  const an = Q.analyse(new Uint8Array(rgba), 320, 240); assert.strictEqual(an.hist.y.reduce((s, v) => s + v, 0), 320 * 240); assert.strictEqual(an.vs.reduce((s, v) => s + v, 0), 320 * 240);
}
/* a pure red frame sits on the R target of the vectorscope */
const red = new Uint8Array(16 * 16 * 4); for (let i = 0; i < red.length; i += 4) { red[i] = 255; red[i + 3] = 255; }
const ar = Q.analyse(red, 16, 16, { vec: 128 }), pt = Q.vecPoint(255, 0, 0, 128); assert.strictEqual(ar.vs[pt[1] * 128 + pt[0]], 256);
console.log('s42 quality ok');
