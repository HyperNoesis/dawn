const assert = require('assert'), M = require('../../js/ed/model.js'); globalThis.EdModel = M; const S = require('../../js/ed/s44-speed.js');
/* stutter: a 4 s clip, 0.5 s slice at 1 s played 3 times, the next clip moves along */
const p = M.newProject('t'); p.assets.a = { id: 'a', kind: 'video', dur: 30 };
const main = M.mainTrack(p); main.clips = [0, 4].map((s, i) => M.baseClip({ id: 'c' + i, type: 'video', start: s, dur: 4, in: 0, assetId: 'a' }));
const ids = S.stutter(p, 'c0', 1, 0.5, 3); assert.strictEqual(ids.length, 3);
const got = M.mainTrack(p).clips.map((c) => [+c.start.toFixed(2), +c.dur.toFixed(2), +c.in.toFixed(2)]);
assert.deepStrictEqual(got, [[0, 1, 0], [1, 0.5, 1], [1.5, 0.5, 1], [2, 0.5, 1], [2.5, 2.5, 1.5], [5, 4, 0]]);
assert(S.stutter(p, 'c1', 100, 0.5, 2).error);
/* motion: a textured square moving 8 px right is found at the halfway position */
const W = 128, H = 96, tex = (x, y) => ((x * 37 + y * 91 + ((x * y) % 17) * 13) % 200) + 30;
const frame = (ox) => { const g = new Uint8Array(W * H).fill(20); for (let y = 32; y < 64; y++) for (let x = 0; x < 40; x++) g[y * W + ox + x] = tex(x, y); return g; };
const f = S.flow(frame(40), frame(48), W, H), k = 6 * f.nx + 8;
assert.strictEqual(f.v[2 * k], 8); assert.strictEqual(f.v[2 * k + 1], 0); assert(f.conf[k] > 0.9);
/* apply keeps the original sound on its own track */
const q = M.newProject('q'); q.assets.a = p.assets.a; M.mainTrack(q).clips = [M.baseClip({ id: 'v', type: 'video', start: 0, dur: 4, in: 2, speed: 0.5, assetId: 'a' })];
S.apply(q, 'v', 'new'); const v = M.findClip(q, 'v').c, a = q.tracks.find((t) => t.kind === 'audio').clips[0];
assert.deepStrictEqual([v.assetId, v.speed, v.in, v.dur, v.muted], ['new', 1, 0, 4, true]); assert.deepStrictEqual([a.assetId, a.speed, a.in], ['a', 0.5, 2]);
console.log('s44 speed OK');
