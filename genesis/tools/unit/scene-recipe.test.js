const assert = require('assert'); const R = require('../../js/model/scene-recipe.js'); const M = require('../../js/ed/model.js'); const P = require('../../js/model/project-v3.js');
// make(): complete + clamped
const r = R.make({ environmentId: 'scene-blue-news', aspect: '16:9', quality: 'bogus', framing: { x: 5, scale: 99, fit: 'fill' }, realism: { tone: -3 } });
assert.strictEqual(r.quality, 'auto'); assert.strictEqual(r.framing.x, 1); assert.strictEqual(r.framing.scale, 3); assert.strictEqual(r.realism.tone, 0); assert.ok(R.isRecipe(r));
assert.ok(R.isRecipe(R.make()) && R.make().environmentId === '');
// meta
const tm = R.takeMeta({ title: 'T' }, r, 'rec_clean'); assert.strictEqual(tm.cleanId, 'rec_clean'); assert.ok(R.canChangeRoom(tm)); assert.ok(!R.canChangeRoom({ title: 'old take' }));
assert.strictEqual(R.cleanMeta('rec_1', r).cleanOf, 'rec_1');
// layout: room on main, person on overlay with cutout
const p = M.newProject('t', '9:16'); p.assets.room = { id: 'room', kind: 'image', dur: 0 }; p.assets.clean = { id: 'clean', kind: 'video', dur: 5 };
const out = R.applyTake(p, M, { recipe: r, roomAssetId: 'room', cleanAssetId: 'clean', dur: 5 });
const main = M.mainTrack(p); assert.strictEqual(main.clips.length, 1); assert.ok(main.clips[0].room && main.clips[0].type === 'image');
const ov = p.tracks.find((t) => t.kind === 'overlay'); assert.ok(ov && ov.clips[0].person && ov.clips[0].cutout.on);
assert.strictEqual(R.currentEnvironment(p), 'scene-blue-news');
// the v3 validator accepts it (scene exists for every sceneId)
assert.deepStrictEqual(P.validate(P.migrate(p)), []);
// changeRoom swaps the room only; the person clip and the clean asset are untouched; old scene kept
p.assets.room2 = { id: 'room2', kind: 'image', dur: 0 };
const sid2 = R.changeRoom(p, 'scene-exec-office', 'room2');
assert.strictEqual(R.currentEnvironment(p), 'scene-exec-office'); assert.strictEqual(main.clips[0].assetId, 'room2'); assert.strictEqual(ov.clips[0].assetId, 'clean');
assert.ok(p.scenes[out.sceneId] && p.scenes[sid2]); assert.strictEqual(ov.clips[0].sceneId, sid2);
assert.deepStrictEqual(P.validate(P.migrate(p)), []);
// undo-style restore of the old tracks still validates because the old scene was kept
assert.strictEqual(R.changeRoom({ tracks: [] }, 'x', 'y'), null);
console.log('scene-recipe: all assertions passed');
