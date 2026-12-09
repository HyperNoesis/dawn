const assert = require('assert'), path = require('path');
const P = require(path.join(__dirname, '..', '..', 'js', 'model', 'project-v3.js'));
const M = require(path.join(__dirname, '..', '..', 'js', 'ed', 'model.js'));

// create() is valid
const fresh = P.create({ name: 'x' });
assert.deepStrictEqual(P.validate(fresh), []);
assert.strictEqual(fresh.master.targetLufs, -16);

// migrate a real Editor v2 project, without touching the original
const v2 = M.newProject('Old', '16:9');
v2.assets.a = { id: 'a', kind: 'video', dur: 10 };
M.addClip(v2, M.baseClip({ type: 'video', assetId: 'a', dur: 10 }));
const before = JSON.stringify(v2);
const v3 = P.migrate(v2);
assert.strictEqual(JSON.stringify(v2), before, 'input must not be mutated');
assert.strictEqual(v3.v, 3);
assert.strictEqual(v3.assets.a.duration, 10);
assert.strictEqual(v3.assets.a.dur, 10, 'v2 field kept so the Editor still works');
assert.ok(v3.tracks.every((t) => t.bus && t.bus.chain.length === 0));
assert.strictEqual(v3.bg.type, 'blur', 'unknown v2 fields survive');
assert.deepStrictEqual(P.validate(v3), []);
assert.strictEqual(v3.tracks[0].clips.length, 1, 'clips survive');

// idempotent
assert.deepStrictEqual(P.migrate(v3), v3);

// bad input
assert.throws(() => P.migrate(null));
assert.throws(() => P.migrate({ v: 9 }));

// validation catches dangling references
const bad = P.migrate(v2); bad.tracks[0].clips[0].assetId = 'nope'; bad.tracks[0].clips[0].sceneId = 's9';
const errs = P.validate(bad);
assert.ok(errs.some((e) => /missing asset/.test(e)) && errs.some((e) => /missing scene/.test(e)));

// asset records
const blob = { size: 5, type: 'video/webm' };
const rec = P.assetRecord({ id: 'a1', blob, source: 'studio' });
assert.strictEqual(rec.mime, 'video/webm'); assert.strictEqual(rec.size, 5);
assert.throws(() => P.assetRecord({ id: 'a1', blob, source: 'cloud' }));
assert.throws(() => P.assetRecord({ blob, source: 'studio' }));
console.log('project-v3: ok');
