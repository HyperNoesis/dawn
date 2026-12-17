const assert = require('assert'), M = require('../../js/ed/model.js'), V = require('../../js/ed/s42-variants.js');
const p = M.newProject('V', '9:16'); p.assets.m = { id: 'm', kind: 'video', name: 'm.mp4', dur: 30, w: 1920, h: 1080 };
const a = M.baseClip({ type: 'video', assetId: 'm', dur: 6 }), b = M.baseClip({ type: 'video', assetId: 'm', dur: 6, in: 6 }); M.addClip(p, a); M.addClip(p, b);
const t = M.textClip(1, 'Title'); M.addClip(p, t); V.ensureKeys(p);
V.setLayout(p, '16:9', V.key(a), { tf: { s: 0.7, x: -120 }, fit: 'fit' }); V.setLayout(p, '16:9', V.key(t), { tf: { y: 300 }, tsize: 60 }); V.setLayout(p, '1:1', V.key(b), { tf: { s: 1.3 } });
assert.deepStrictEqual(V.list(p).map((v) => v.ratio + ':' + v.overrides), ['16:9:2', '1:1:1']);
let w = V.variantProject(p, '16:9'); const wa = w.tracks[0].clips[0];
assert.strictEqual(w.ratio, '16:9'); assert.strictEqual(wa.tf.s, 0.7); assert.strictEqual(wa.tf.x, -120); assert.strictEqual(wa.fit, 'fit');
assert.strictEqual(w.tracks[0].clips[1].tf.s, a.tf.s, 'a clip with no override keeps the master layout');
assert.strictEqual(a.tf.s, 1, 'the master is not touched'); assert.strictEqual(p.ratio, '9:16'); assert(!w.variants);
/* change the cut once in the master: trim, split, reorder. Every variant follows. */
const before16 = V.variantProject(p, '16:9'); const total = (q) => M.duration(q);
a.dur = 4; M.tidy(p); const nb = M.splitAt(p, b.id, M.mainTrack(p).clips[1].start + 2);
assert(nb, 'split made a new clip');
for (const r of ['16:9', '1:1']) { const q = V.variantProject(p, r); assert(Math.abs(total(q) - total(p)) < 1e-9, r + ' has the same length as the master after the edit'); assert.strictEqual(M.mainTrack(q).clips.length, 3); }
assert(total(V.variantProject(p, '16:9')) < total(before16), 'the shorter cut shows in the variant');
const q1 = V.variantProject(p, '1:1'); assert.deepStrictEqual(M.mainTrack(q1).clips.slice(1).map((c) => c.tf.s), [1.3, 1.3], 'both halves of the split clip keep the 1:1 layout');
assert.strictEqual(V.effective(p, '16:9', a).tf.s, 0.7); assert.strictEqual(V.effective(p, '16:9', a).fit, 'fit');
/* text size per ratio */
const wt = V.variantProject(p, '16:9').tracks.flatMap((x) => x.clips).find((c) => c.type === 'text'); assert.strictEqual(wt.text.size, 60); assert(t.text.size !== 60);
/* reset a field; remove a clip; prune */
V.setLayout(p, '16:9', V.key(a), { tf: { s: null, x: null }, fit: null }); assert(!V.layoutOf(p, '16:9', a), 'an override with nothing left is removed');
M.removeClip(p, t.id); assert.strictEqual(V.prune(p), 1);
assert.strictEqual(V.add(p, '9:16'), false, 'the master ratio is not a variant');
console.log('s42 variants ok');
