const assert = require('assert');
const oldWindow = global.window;
global.window = global;
delete global.GenesisEditorWorkbench;
require('../../js/ed/editor-workbench.js');
const W = global.GenesisEditorWorkbench;
assert.ok(W, 'workbench helpers are exported for deterministic tests');
assert.deepStrictEqual(W.PRIMARY, ['Media', 'Image', 'Text', 'Audio', 'Effects', 'Captions', 'Ratio']);
assert.deepStrictEqual(W.SECONDARY, ['Stickers', 'Overlay', 'Filters', 'Adjust', 'Brand']);
assert.strictEqual(W.shouldCompactTools(640, false), false);
assert.strictEqual(W.shouldCompactTools(641, false), false);
assert.strictEqual(W.shouldCompactTools(390, true), false);
const summary = W.summarizeProject({
  tracks: [{ clips: [{}, {}] }, { clips: [{}] }],
  assets: {
    a: { kind: 'video' }, b: { kind: 'image' }, c: { kind: 'audio' },
    d: { kind: 'other' }, font_1: { kind: 'font' }
  }
});
assert.deepStrictEqual(summary, {
  clips: 3, assets: 4, kinds: { video: 1, image: 1, audio: 1, other: 1 }
});
assert.deepStrictEqual(W.summarizeProject(null), {
  clips: 0, assets: 0, kinds: { video: 0, image: 0, audio: 0, other: 0 }
});
console.log('editor-workbench ok');
if (oldWindow === undefined) delete global.window;
else global.window = oldWindow;
