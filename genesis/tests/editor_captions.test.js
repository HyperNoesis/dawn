// Caption grouping, timing and placement (Whisper itself needs a browser and the model download; see editor_captions_e2e.py for the UI with a stand-in transcriber).
const assert = require('assert'), path = require('path'), M = require(path.join(__dirname, '..', 'js', 'ed', 'model.js')); global.EdModel = M;
const C = require(path.join(__dirname, '..', 'js', 'ed', 'captions.js'));
const W = (s) => s.split(' ').map((t, i) => ({ text: t, start: i * 0.4, end: i * 0.4 + 0.35 }));
// pause splits lines; no overlaps; every word kept in order
let words = W('hello there my friend welcome back').concat(W('to the show today').map((w) => ({ text: w.text, start: w.start + 6, end: w.end + 6 })));
let g = C.group(words); assert.ok(g.length >= 2, 'pause splits'); assert.equal(g.map((l) => l.text).join(' '), 'hello there my friend welcome back to the show today');
for (let i = 1; i < g.length; i++) assert.ok(g[i].start >= g[i - 1].end - 1e-9, 'no overlap'); g.forEach((l) => { assert.ok(l.end - l.start >= 0.2); assert.ok(l.text.length <= 40); });
// long speech never exceeds line limits
const long = []; for (let i = 0; i < 60; i++) long.push({ text: 'word' + i, start: i * 0.3, end: i * 0.3 + 0.25 }); C.group(long).forEach((l) => { assert.ok(l.text.length <= 34, 'len ' + l.text.length); assert.ok(l.end - l.start <= 3.8); });
// sentence end breaks after at least three words, punctuation spacing is clean
g = C.group([{ text: 'Yes', start: 0, end: .3 }, { text: 'it', start: .35, end: .5 }, { text: 'is.', start: .55, end: .8 }, { text: 'Next', start: .85, end: 1.1 }, { text: 'one', start: 1.15, end: 1.4 }]); assert.equal(g.length, 2); assert.equal(g[0].text, 'Yes it is.');
// garbage in, nothing out
assert.deepEqual(C.group([{ text: '', start: 0, end: 1 }, { text: 'x', start: NaN, end: 1 }, null && 0].filter(Boolean)), []); assert.deepEqual(C.group(null), []);
// transformers.js chunk format: null end times are filled from the next word
const fc = C.fromChunks([{ text: ' Hi', timestamp: [0, 0.4] }, { text: ' there', timestamp: [0.5, null] }, { text: ' you', timestamp: [0.9, 1.2] }], 2); assert.equal(fc.length, 3); assert.equal(fc[1].end, 0.9); assert.equal(fc[0].text, 'Hi');
// phrase-only fallback spreads words evenly
const sp = C.spreadSegments([{ text: 'one two three four', start: 1, end: 3 }]); assert.equal(sp.length, 4); assert.ok(Math.abs(sp[1].start - 1.5) < 1e-9 && Math.abs(sp[3].end - 3) < 1e-9);
// placement honours trim, speed and clip start
const p = M.newProject('t', '9:16'); p.assets.a = { id: 'a', kind: 'video', dur: 20 };
const clip = M.baseClip({ type: 'video', assetId: 'a', dur: 5, in: 2, speed: 2 }); M.addClip(p, clip); clip.start = 10;
// source 2..12 on timeline 10..15 at 2x. line at source 4..6 -> local 1..2 -> timeline 11..12
let pl = C.place(clip, [{ start: 4, end: 6, text: 'inside' }, { start: 0, end: 1, text: 'before the trim' }, { start: 20, end: 22, text: 'after' }, { start: 11, end: 14, text: 'crossing end' }], 'bold');
assert.equal(pl.length, 2, 'outside lines dropped'); assert.ok(Math.abs(pl[0].start - 11) < 1e-6 && Math.abs(pl[0].dur - 1) < 1e-6, 'speed-aware start/dur ' + pl[0].start + ' ' + pl[0].dur);
assert.ok(Math.abs(pl[1].start + pl[1].dur - 15) < 1e-6, 'crossing line trimmed to the clip end'); assert.ok(pl.every((c) => c.cap === clip.id && c.type === 'text'));
assert.equal(pl[0].text.font.indexOf('Impact') >= 0, true); assert.equal(pl[0].aIn, 'pop');
// every style produces a valid text clip
C.STYLES.forEach((s) => { const q = C.place(clip, [{ start: 4, end: 6, text: 'x' }], s.id)[0]; assert.ok(q && q.text.size > 0 && q.tf.y > 0, s.id); });
// stand-in transcriber end to end (no browser: skip decode)
(async () => {
  C.setTranscriber(async () => ({ words: [{ text: 'good', start: 0.1, end: 0.4 }, { text: 'morning', start: 0.45, end: 0.9 }], device: 'test' }));
  const r = await C.transcribe(new Float32Array(16000), {}); assert.equal(r.words.length, 2);
  console.log('captions unit tests passed');
})();
