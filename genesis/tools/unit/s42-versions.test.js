const assert = require('assert'), M = require('../../js/ed/model.js'), Vr = require('../../js/ed/versions.js');
const p = M.newProject('P', '9:16'); p.assets.m = { id: 'm', kind: 'video', name: 'beach.mp4', dur: 30, w: 1920, h: 1080 };
const a = M.baseClip({ type: 'video', assetId: 'm', dur: 6 }), b = M.baseClip({ type: 'video', assetId: 'm', dur: 6, in: 6 }); M.addClip(p, a); M.addClip(p, b);
const list = []; const v1 = Vr.make(p, 'First cut'); list.unshift(v1); assert.strictEqual(v1.branch, 'main');
a.dur = 4; M.tidy(p); a.filter = { id: 'vivid', k: 70 }; M.addClip(p, M.textClip(2, 'Hello')); p.lufs = '-14'; const v2 = Vr.make(p, 'Tighter'); list.unshift(v2);
const d = Vr.diff(v1.snap, v2.snap, p.assets), kinds = d.map((x) => x.kind + ':' + x.label);
assert(kinds.includes('trimmed:beach.mp4') && kinds.includes('changed:beach.mp4') && kinds.includes('added:“Hello”') && kinds.includes('project:Export loudness'), kinds.join(' | '));
assert(d.find((x) => x.kind === 'moved' && x.clipId === b.id), 'the second clip moved up when the first was trimmed');
assert.strictEqual(Vr.diff(v2.snap, v2.snap, p.assets).length, 0);
/* branches: go back to the first cut, work on as "Slow version", then switch back */
const r = Vr.startBranch(p, v1, 'Slow version', list); assert.strictEqual(r.branch, 'Slow version'); assert.strictEqual(M.mainTrack(p).clips[0].dur, 6);
M.mainTrack(p).clips[0].speed = 0.5; const v3 = Vr.make(p, 'Slowed'); list.unshift(v3); assert.strictEqual(v3.branch, 'Slow version');
const bs = Vr.branches(list); assert.deepStrictEqual(bs.map((x) => x.name + ':' + x.versions.length), ['main:2', 'Slow version:1']);
const sw = Vr.switchTo(p, list, 'main'); assert.strictEqual(sw.version.id, v2.id); assert.strictEqual(p.branch, 'main'); assert.strictEqual(M.mainTrack(p).clips[0].dur, 4);
assert.strictEqual(Vr.branchName('Slow version', list), 'Slow version 2'); assert.strictEqual(Vr.switchTo(p, list, 'nope'), null);
console.log('s42 versions ok');
