const assert = require('assert'), path = require('path'), M = require(path.join(__dirname, '..', '..', 'js', 'ed', 'model.js'));
const p = M.newProject('t', '9:16');
assert.equal(M.masterOf(p), 1); assert.equal(M.lufsOf(p), -16); p.lufs = 'off'; assert.equal(M.lufsOf(p), null);
assert.ok(M.toggleMarker(p, 2)); assert.ok(!M.toggleMarker(p, 2.05)); assert.deepEqual(p.markers, []);
const v = M.baseClip({ type: 'video', assetId: 'a', dur: 4 }); M.addClip(p, v);
const a = M.detachAudio(p, v); assert.ok(v.muted && a.from === v.id);
assert.ok(M.reattachAudio(p, a.id)); assert.ok(!v.muted && !p.tracks.some((t) => t.clips.some((c) => c.id === a.id)));
p.master = 0.5; const s = M.snap(p); p.master = 2;
console.log('s114 audio tests passed');
