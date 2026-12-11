const assert = require('assert');
const V3 = require('../js/ed/project-v3.js');

const legacy = {
  v: 2, id: 'legacy-project', name: 'Old cut', ratio: '16:9', fps: 24,
  assets: { clipA: { id: 'clipA', kind: 'video', dur: 4 } },
  tracks: [{ id: 'trackA', kind: 'main', clips: [{ id: 'clip1', assetId: 'clipA', start: 0, dur: 4 }] }],
  markers: [{ time: 1, label: 'keep' }], updated: 123,
};
const p = V3.normalizeProject(legacy, 456);
assert.strictEqual(p.v, 3);
assert.strictEqual(p.id, 'legacy-project');
assert.strictEqual(p.ratio, '16:9');
assert.strictEqual(p.fps, 24);
assert.strictEqual(p.updated, 123);
assert.strictEqual(p.tracks[0].clips[0].assetId, 'clipA');
assert.deepStrictEqual(p.tracks[0].bus, { gain: 1, pan: 0, chain: [] });
assert.deepStrictEqual(p.scenes, {});
assert.strictEqual(p.master.targetLufs, -16);
assert.deepStrictEqual(p.markers, [{ time: 1, label: 'keep' }]);

const missingMain = V3.normalizeProject({ id: 'audio-only', tracks: [{ id: 'a', kind: 'audio', clips: [] }] }, 1000);
assert.strictEqual(missingMain.v, 3);
assert.ok(missingMain.tracks.some((t) => t.kind === 'main'));
assert.strictEqual(missingMain.fps, 30);
assert.strictEqual(missingMain.updated, 1000);
assert.throws(() => V3.normalizeProject(null), /Project must be an object/);
assert.throws(() => V3.normalizeProject({ tracks: [null] }), /tracks must contain objects/);
assert.strictEqual(legacy.v, 2, 'normalization must not mutate source data');
console.log('project v3 normalization OK');
