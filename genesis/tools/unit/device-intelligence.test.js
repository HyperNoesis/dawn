'use strict';
const assert = require('assert');
const DI = require('../../js/ed/device-intelligence.js');
const DT = require('../../js/ed/device-transfer.js');
const M = require('../../js/ed/model.js');

const files = [
  { name: 'scene10.png', type: 'image/png' },
  { name: 'scene2.png', type: 'image/png' },
  { name: 'scene1.png', type: 'image/png' },
  { name: 'notes.txt', type: 'text/plain' }
];
assert.deepStrictEqual(DI.orderSequenceFiles(files).map((f) => f.name), ['scene1.png', 'scene2.png', 'scene10.png']);
const slots = DI.sequenceFrameMap(DI.orderSequenceFiles(files), 25, 4);
assert.strictEqual(slots.length, 3);
assert.strictEqual(slots[0].start, 4);
assert.strictEqual(slots[1].start, 4.04);
assert.strictEqual(slots[2].duration, 0.04);
assert.throws(() => DI.sequenceFrameMap(files, 0, 0), /Frame rate/);

const svg = '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><rect width="10" height="10" onclick="alert(2)"/><use href="#shape"/><image href="https://example.invalid/a.png"/></svg>';
const safe = DI.sanitizeSvgText(svg);
assert(!/<script\b/i.test(safe));
assert(!/\bonload\s*=/i.test(safe));
assert(!/\bonclick\s*=/i.test(safe));
assert(!/https:\/\/example\.invalid/i.test(safe));
assert(/<use href="#shape"/i.test(safe));
assert.throws(() => DI.sanitizeSvgText('<html></html>'), /complete SVG/);
assert.throws(() => DI.sanitizeSvgText(''), /empty/);

assert.strictEqual(DI.assTime(3661.239), '1:01:01.24');
assert.strictEqual(DI.assColor('#112233'), '&H00332211');
assert.strictEqual(DI.assColor('invalid'), '&H00FFFFFF');
assert.strictEqual(DI.assEscape('A {title}\nB'), 'A \\{title\\}\\NB');
const project = {
  name: 'Test',
  ratio: '16:9',
  tracks: [{ kind: 'text', clips: [{
    id: 'c1', type: 'text', start: 1.25, dur: 2.5, cap: true,
    tf: { x: 0, y: 0.25 },
    text: { str: 'Hello\nworld', size: 38, color: '#ffffff', stroke: '#000000', font: 'Arial', bold: true }
  }] }]
};
const ass = DI.exportASS(project, { captionsOnly: true });
assert(ass.includes('[V4+ Styles]'));
assert(ass.includes('PlayResX: 1920'));
assert(ass.includes('Dialogue: 0,0:00:01.25,0:00:03.75'));
assert(ass.includes('Hello\\Nworld'));

const p = {
  ratio: '16:9', fps: 30, markers: [1],
  tracks: [{ id: 'main0', kind: 'main', clips: [{ id: 'clip1' }] }]
};
DI.ensureSequences(p);
assert.strictEqual(p.sequences.length, 1);
const beforeSequenceEdit = M.snap(p);
const original = p.activeSequenceId;
DI.createSequence(p, 'Alt cut', false);
const afterSequenceEdit = M.snap(p);
assert.strictEqual(p.sequences.length, 2);
M.restore(p, beforeSequenceEdit);
assert.strictEqual(p.sequences.length, 1, 'undo restores timeline metadata');
M.restore(p, afterSequenceEdit);
assert.strictEqual(p.sequences.length, 2, 'redo restores timeline metadata');
assert.strictEqual(p.tracks[0].clips.length, 0);
DI.activateSequence(p, original);
assert.strictEqual(p.tracks[0].clips.length, 1);
DI.createSequence(p, 'Copy', true);
assert.strictEqual(p.tracks[0].clips.length, 1);
assert.strictEqual(DI.deleteSequence(p, original), true);
const other = p.sequences.find((s) => s.id !== p.activeSequenceId);
assert.strictEqual(DI.deleteSequence(p, other.id), true);
assert.strictEqual(DI.deleteSequence(p, p.activeSequenceId), false);
assert.strictEqual(DI.defaultTrackColor('audio'), '#35B58A');
p.tracks[0].clips[0].start = 2;
DI.persistSequence(p);
assert.strictEqual(p.sequences.find((s) => s.id === p.activeSequenceId).tracks[0].clips[0].start, 2,
  'active sequence persists ordinary timeline edits');

const layering = {
  ratio: '16:9', fps: 30, markers: [], assets: {},
  tracks: [
    { id: 'main', kind: 'main', clips: [{ id: 'foreground', type: 'video', start: 0, dur: 4 }] },
    { id: 'import', kind: 'overlay', clips: [{ id: 'background', type: 'video', start: 0, dur: 4 }] },
    { id: 'existing-overlay', kind: 'overlay', clips: [{ id: 'hud', type: 'text', start: 0, dur: 4 }] }
  ]
};
const promoted = DI.promoteBackground(layering, 'background', M);
assert.strictEqual(promoted.foregroundCount, 1);
assert.strictEqual(M.findClip(layering, 'background').tr.kind, 'main');
assert.strictEqual(M.findClip(layering, 'foreground').tr.kind, 'overlay');
assert.strictEqual(M.findClip(layering, 'hud').tr.kind, 'overlay');
assert.deepStrictEqual(M.plan(layering, 1).map((item) => item.c.id), ['background', 'foreground', 'hud'],
  'foreground stays above the new background and below pre-existing overlay tracks');

const transferSet = DT.validateFiles([
  { name: 'phone-video.mp4', size: 1024, type: 'video/mp4' },
  { name: 'voice.m4a', size: 2048, type: 'audio/mp4' }
]);
assert.strictEqual(transferSet.files.length, 2);
assert.strictEqual(transferSet.total, 3072);
assert(DT.validateManifest({
  files: transferSet.files.map((x) => ({ name: x.name, type: x.type, size: x.size })),
  total: transferSet.total
}));
assert.strictEqual(DT.validateManifest({
  files: [{ name: '../private.mp4', type: 'video/mp4', size: 128 }],
  total: 128
}), false, 'manifest rejects path-like filenames');
assert.throws(() => DT.validateFiles([{ name: 'unsafe.exe', size: 10, type: 'application/octet-stream' }]), /not a supported/);
assert.throws(() => DT.validateFiles([{ name: 'large.mp4', size: DT.MAX_FILE_BYTES + 1, type: 'video/mp4' }]), /200 MB/);
assert.throws(() => DT.validateFiles([]), /at least one/);
const room = DT.newRoomCode(require('crypto').webcrypto);
assert(/^[a-f0-9]{40}$/.test(room), 'pairing room codes contain 160 random bits');

console.log('device-intelligence unit tests passed');
/* F162 background repeats under longer footage */
{
  const p = M.newProject ? M.newProject('t', '16:9') : { tracks: [{ id: 't1', kind: 'main', clips: [] }] };
  const main = M.mainTrack(p);
  main.clips.push({ id: 'bg', type: 'video', start: 0, dur: 2 });
  p.tracks.push({ id: 'o1', kind: 'overlay', clips: [{ id: 'fg', type: 'video', start: 0, dur: 5 }] });
  const n = DI.loopBackground(p, 'bg', M);
  assert.strictEqual(n, 2, 'a 2 s background needs 2 repeats to cover 5 s');
  assert.strictEqual(main.clips.length, 3);
  assert.ok(main.clips[2].start + main.clips[2].dur >= 5);
  assert.strictEqual(new Set(main.clips.map((c) => c.id)).size, 3, 'repeats get their own ids');
  assert.strictEqual(DI.loopBackground(p, 'bg', M), 0, 'nothing to add when already covered');
}
console.log('background loop unit tests passed');
