const assert = require('assert'), M = require('../../js/ed/model.js'), X = require('../../js/ed/s42-macros.js');
const mk = (name, assetId) => { const p = M.newProject(name, '9:16'); p.assets[assetId] = { id: assetId, kind: 'video', name: assetId + '.mp4', dur: 20, w: 1080, h: 1920 };
  const a = M.baseClip({ type: 'video', assetId, dur: 6 }), b = M.baseClip({ type: 'video', assetId, dur: 4, in: 6 }); M.addClip(p, a); M.addClip(p, b); return { p, a, b }; };
/* ---- project A: the person edits the first clip: filter, contrast, speed, adds text, splits, changes loudness ---- */
const A = mk('A', 'm1'); const ctx = { sel: A.a.id, multi: [], t: 3 };
let before = M.snap(A.p), steps = [];
const run = (fn) => { before = M.snap(A.p); fn(); M.tidy(A.p); steps.push(...X.diffToSteps(before, A.p, ctx)); };
run(() => { A.a.filter = { id: 'vivid', k: 80 }; });
run(() => { A.a.adj = Object.assign({}, A.a.adj, { co: 12 }); });
run(() => { A.a.speed = 1.5; });
run(() => { A.a.tf.s = 1.2; });
run(() => { M.addClip(A.p, M.textClip(3.5, 'Subscribe'), {}); });
run(() => { M.splitAt(A.p, A.a.id, 3); });
run(() => { A.p.lufs = '-14'; A.p.tp = -1; A.p.lp = 'youtube'; });
run(() => { A.b.start = A.b.start + 0; }); /* nothing changed: records nothing */
const macro = X.compact(steps);
console.log(macro.map(X.describe).join('\n'));
assert.deepStrictEqual(macro.map((s) => s.op), ['set', 'add', 'split', 'proj'], 'the four set steps on the selected clip became one');
assert(macro[0].paths.some(([p, v]) => p.join('.') === 'tf.s' && v === 1.2), 'only the changed leaf is recorded, not the whole tf');
assert(!macro[0].paths.some(([p]) => p.join('.') === 'tf.x'), 'tf.x was not touched');
assert.strictEqual(macro[1].rel, 0.5);
/* ---- project B: different ids, a different selected clip, a different playhead ---- */
const B = mk('B', 'zz'); B.p.tracks[0].clips[1].tf.s = 0.8; const ctxB = { sel: B.b.id, multi: [], t: 8.5 };
const before2 = M.snap(B.p), rep = X.apply(B.p, JSON.parse(JSON.stringify(macro)), ctxB);
assert.deepStrictEqual(rep.skipped, []);
assert.strictEqual(B.b.filter.id, 'vivid'); assert.strictEqual(B.b.adj.co, 12); assert.strictEqual(B.b.speed, 1.5); assert.strictEqual(B.b.tf.s, 1.2);
assert.strictEqual(B.a.filter.id, 'none', 'the first clip of B was not selected, so it is untouched');
const txt = B.p.tracks.flatMap((t) => t.clips).filter((c) => c.type === 'text'); assert.strictEqual(txt.length, 1); assert.strictEqual(txt[0].start, 9); assert.strictEqual(txt[0].text.str, 'Subscribe');
const mains = M.mainTrack(B.p).clips; assert(mains.length === 3, 'the selected clip was split at the playhead: ' + mains.length);
assert.strictEqual(B.p.lufs, '-14'); assert.strictEqual(B.p.tp, -1); assert.strictEqual(B.p.lp, 'youtube');
/* a macro whose target is missing says so instead of failing silently */
const empty = M.newProject('E', '9:16'); const r2 = X.apply(empty, [{ op: 'set', target: { sel: true }, paths: [[['speed'], 2]] }], { sel: null, t: 0 });
assert.strictEqual(r2.done, 0); assert.strictEqual(r2.skipped.length, 1);
/* applying to "every text clip" */
const C = mk('C', 'q'); M.addClip(C.p, M.textClip(1, 'a')); M.addClip(C.p, M.textClip(5, 'b'));
const st = X.diffToSteps(M.snap(C.p), (() => { const q = JSON.parse(JSON.stringify(C.p)); q.tracks.forEach((t) => t.clips.forEach((c) => { if (c.type === 'text') c.text.size = 40; })); return q; })(), { sel: null, t: 0 });
assert.strictEqual(st.length, 2); const st2 = X.compact(st); assert.strictEqual(st2.length, 1, 'same target merges'); assert.deepStrictEqual(st2[0].target, { type: 'text' });
X.apply(C.p, st2, { t: 0 }); assert(C.p.tracks.flatMap((t) => t.clips).filter((c) => c.type === 'text').every((c) => c.text.size === 40));
console.log('s42 macros ok');
