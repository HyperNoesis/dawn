// Step 1.6: timeline operations (F066 F073 F081 F094 F095 F099 F101 F102 F117 F118 F120 F125 F126), pure logic.
const assert = require('assert'), path = require('path');
globalThis.window = globalThis; const M = require(path.join(__dirname, '../../js/ed/model.js')); const T = require(path.join(__dirname, '../../js/ed/timeline-ops.js'));
const vid = (s, d, a) => M.baseClip({ type: 'video', assetId: a || 'a', start: s, dur: d });
const mk = () => { const p = M.newProject('t', '9:16'); p.assets.a = { id: 'a', kind: 'video', dur: 60 }; return p; };
const near = (a, b, m) => assert(Math.abs(a - b) < 1e-3, (m || '') + ' got ' + a + ' want ' + b);
let p, a, b, ov, au;
// F066 magnet
p = mk(); a = vid(0, 3); b = vid(3, 3); M.addClip(p, a); M.addClip(p, b); T.toggleMagnet(p); assert.strictEqual(p.magnet, false);
M.findClip(p, b.id).c.start = 5; T.tidy(p); near(M.findClip(p, b.id).c.start, 5, 'gap kept with magnet off');
M.findClip(p, b.id).c.start = 1; T.tidy(p); near(M.findClip(p, b.id).c.start, 3, 'overlap pushed right');
T.toggleMagnet(p); M.findClip(p, b.id).c.start = 9; T.tidy(p); near(M.findClip(p, b.id).c.start, 3, 'magnet on closes gap');
// F073 split all tracks, F102 link survives split
p = mk(); a = vid(0, 10); M.addClip(p, a); ov = vid(2, 6); M.addClip(p, ov, { overlay: true }); au = M.baseClip({ type: 'audio', assetId: 'a', start: 0, dur: 10 }); M.addClip(p, au);
const lk = T.link(p, [a.id, au.id]); assert(lk);
const lockedTr = M.findClip(p, ov.id).tr; lockedTr.locked = true; let r = T.splitAll(p, 4); assert.strictEqual(r.length, 2, 'locked track skipped');
lockedTr.locked = false; assert.strictEqual(T.splitAll(p, 5).length, 3, 'all unlocked tracks split');
const rights = M.findClip(p, a.id); assert(rights);
const rv = p.tracks.flatMap((t) => t.clips).filter((c) => c.linkId && c.linkId !== lk); assert.strictEqual(rv.length, 4, 'right halves share new link ids'); assert.strictEqual(new Set(rv.map((c) => c.linkId)).size, 2);
// F081 ripple delete on an overlay/audio track
p = mk(); M.addClip(p, vid(0, 10)); const x1 = M.baseClip({ type: 'audio', assetId: 'a', start: 0, dur: 2 }), x2 = M.baseClip({ type: 'audio', assetId: 'a', start: 2, dur: 3 }), x3 = M.baseClip({ type: 'audio', assetId: 'a', start: 5, dur: 1 });
[x1, x2, x3].forEach((c) => { const t = p.tracks.find((q) => q.kind === 'audio') || null; if (t) { t.clips.push(c); } else M.addClip(p, c); }); M.tidy(p);
const res = T.rippleDelete(p, [x2.id]); assert.strictEqual(res.removed, 1); near(M.findClip(p, x3.id).c.start, 2, 'later clip closed the gap'); near(M.findClip(p, x1.id).c.start, 0);
// F094 F095 mute and solo
p = mk(); M.addClip(p, vid(0, 4)); au = M.baseClip({ type: 'audio', assetId: 'a', start: 0, dur: 4 }); M.addClip(p, au);
const mt = M.findClip(p, p.tracks[0].clips[0].id).tr, at = M.findClip(p, au.id).tr;
assert(T.audible(p, mt) && T.audible(p, at)); T.toggleMute(p, at.id); assert(!T.clipAudible(p, au)); T.toggleMute(p, at.id);
T.toggleSolo(p, at.id); assert(T.audible(p, at) && !T.audible(p, mt), 'solo silences the rest'); T.toggleSolo(p, at.id); assert(T.audible(p, mt));
// F099 marquee
p = mk(); a = vid(0, 3); b = vid(3, 3); M.addClip(p, a); M.addClip(p, b);
assert.deepStrictEqual(T.clipsInRect(p, 2, 4).sort(), [a.id, b.id].sort()); assert.deepStrictEqual(T.clipsInRect(p, 3.5, 5), [b.id]); assert.deepStrictEqual(T.clipsInRect(p, 3.5, 5, ['nope']), []);
// F101 group
p = mk(); a = vid(0, 3); b = vid(3, 3); M.addClip(p, a); M.addClip(p, b); const g = T.group(p, [a.id, b.id]); assert(g); assert.strictEqual(T.partners(p, [a.id]).length, 2);
assert.strictEqual(T.ungroup(p, [a.id]), 2); assert.strictEqual(T.partners(p, [a.id]).length, 1);
// F117 shuttle
let s = T.shuttle(null, 'l'); assert.deepStrictEqual(s, { dir: 1, speed: 1 }); s = T.shuttle(s, 'l'); s = T.shuttle(s, 'l'); assert.strictEqual(s.speed, 4); s = T.shuttle(s, 'j'); assert.strictEqual(s.speed, 2);
s = T.shuttle(s, 'j'); s = T.shuttle(s, 'j'); assert.deepStrictEqual(s, { dir: 0, speed: 0 }); s = T.shuttle(T.shuttle(null, 'j'), 'k'); assert.deepStrictEqual(s, { dir: 0, speed: 0 });
// F118 range, F120 jump
p = mk(); M.addClip(p, vid(0, 4)); M.addClip(p, vid(4, 6)); near(T.setRange(p, 8, 2).in, 2); near(p.range.out, 8); assert.strictEqual(T.setRange(p, 5, 5.01), null);
near(T.jumpCut(p, 1, 1), 4); near(T.jumpCut(p, 4, 1), 10); near(T.jumpCut(p, 4, -1), 0); near(T.jumpCut(p, 6, -1), 4);
// F125 disable, F126 replace
p = mk(); a = vid(0, 5); M.addClip(p, a); assert.strictEqual(T.toggleDisabled(p, [a.id]), true); assert(M.findClip(p, a.id).c.disabled); assert.strictEqual(T.toggleDisabled(p, [a.id]), false); assert(!M.findClip(p, a.id).c.disabled);
M.findClip(p, a.id).c.tf.s = 1.4; assert(T.replaceClip(p, a.id, { id: 'b', kind: 'video', dur: 3 })); const rc = M.findClip(p, a.id).c; assert.strictEqual(rc.assetId, 'b'); near(rc.dur, 3); near(rc.tf.s, 1.4, 'transform kept');
assert(!T.replaceClip(p, a.id, { id: 'c', kind: 'audio', dur: 3 }), 'audio cannot replace video');
console.log('PASS s16: timeline ops (magnet, split all, ripple, mute/solo, marquee, group/link, JKL, range, cuts, disable, replace)');
