// Step 2.3: edit tools (ripple, roll, slip, slide, gaps, tracks, markers, compounds). node tests/editor_edit.test.js
const assert = require('assert'); const M = require('../js/ed/model.js'); globalThis.EdModel = M; const E = require('../js/ed/edit-tools.js');
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAIL', name); throw e; } };
const vid = (start, dur, extra) => M.baseClip(Object.assign({ type: 'video', start, dur, in: 0, speed: 1, asset: 'a' }, extra || {}));
const mk = () => { const p = M.newProject ? M.newProject() : { tracks: [] }; p.assets = { a: { id: 'a', kind: 'video', dur: 30 } }; const m = M.mainTrack(p); m.clips = [vid(0, 4, { id: 'c1' }), vid(4, 4, { id: 'c2' }), vid(8, 4, { id: 'c3' })]; return p; };
const st = (p, id) => { const f = M.findClip(p, id); return f && [+f.c.start.toFixed(2), +f.c.dur.toFixed(2), +f.c.in.toFixed(2)]; };
t('ripple right trim pulls later clips', () => { const p = mk(); assert(E.ripple(p, 'c1', 'r', -1)); assert.deepEqual(st(p, 'c1'), [0, 3, 0]); assert.equal(st(p, 'c2')[0], 3); assert.equal(st(p, 'c3')[0], 7); });
t('roll keeps total length', () => { const p = mk(); assert(E.roll(p, 'c2', 'l', 1)); assert.equal(st(p, 'c1')[1], 5); assert.equal(st(p, 'c2')[0], 5); assert.equal(M.duration(p), 12); });
t('slip changes in only', () => { const p = mk(); M.findClip(p, 'c2').c.in = 5; assert(E.slip(p, 'c2', 1)); assert.deepEqual(st(p, 'c2'), [4, 4, 4]); });
t('slide moves between neighbours', () => { const p = mk(); assert(E.slide(p, 'c2', 1)); assert.equal(st(p, 'c2')[0], 5); assert.equal(st(p, 'c1')[1], 5); assert.equal(M.duration(p), 12); assert.equal(E.slide(p, 'c1', 1), false); });
t('gap insert and close', () => { const p = mk(); const g = E.insertGap(p, 4, 2); assert.equal(M.findClip(p, g).c.type, 'gap'); assert.equal(st(p, 'c2')[0], 6); assert.equal(E.closeGaps(p, M.mainTrack(p).id) > 0, true); assert.equal(st(p, 'c2')[0], 4); });
t('tracks', () => { const p = mk(); const a = M.addTrack ? null : null; p.tracks.push({ id: 'o1', kind: 'overlay', clips: [] }, { id: 'o2', kind: 'overlay', clips: [] }); assert.equal(E.moveTrack(p, 'o2', 'up'), false); assert(E.moveTrack(p, 'o1', 'up')); assert.equal(p.tracks.findIndex((x) => x.id === 'o1') > p.tracks.findIndex((x) => x.id === 'o2'), true); E.renameTrack(p, 'o1', '  B roll '); assert.equal(p.tracks.find((x) => x.id === 'o1').name, 'B roll'); E.setHeight(p, 'o1', 'l'); assert.equal(p.tracks.find((x) => x.id === 'o1').height, 'l'); });
t('markers', () => { const p = mk(); p.markers = [2, 5]; E.setMarker(p, 2, { color: '#fff', note: 'hi' }); const l = E.markers(p); assert.equal(l.length, 2); assert.equal(l[0].note, 'hi'); E.removeMarker(p, 2); assert.equal(E.markers(p).length, 1); assert.equal(p.markers.length, 1); });
t('compound make, enter, exit, break', () => {
  const p = mk(); const r = E.makeCompound(p, ['c1', 'c2']); assert(r && !r.error, JSON.stringify(r)); const cid = typeof r === 'string' ? r : r.id; const f = M.findClip(p, cid); assert.equal(f.c.type, 'compound'); assert.equal(f.c.dur, 8);
  E.enter(p, cid); assert.equal(p.tracks[0].clips.length, 2); E.exit(p); assert(M.findClip(p, cid)); const out = E.breakApart(p, cid); assert(out); assert(M.findClip(p, 'c1') || M.mainTrack(p).clips.length >= 3);
});
t('describe names a step', () => { const p = mk(); const a = M.snap(p); E.ripple(p, 'c1', 'r', -1); assert.equal(typeof E.describe(a, M.snap(p)), 'string'); });
console.log('editor_edit: ' + n + ' groups passed');
