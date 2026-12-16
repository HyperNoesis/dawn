const assert = require('assert'), B = require('../../js/ed/s39-brand.js');
const p = { tracks: [{ clips: [{ id: 'a', type: 'video', assetId: 1, in: 2, dur: 5, fit: 'fill' }, { id: 'b', type: 'video', assetId: 2, in: 0, dur: 3 }] }, { clips: [{ id: 't', type: 'text', text: { color: '#fff' } }, { id: 'c', type: 'text', cap: 'a', text: { color: '#fff' } }] }] };
assert.strictEqual(B.applyText(p, { color: '#000' }, true), 1);
assert.strictEqual(p.tracks[1].clips[0].text.color, '#fff');
assert(B.replaceSource(p, 'a', 'b'));
assert.deepStrictEqual(p.tracks[0].clips, [{ id: 'a', type: 'video', assetId: 2, in: 0, dur: 3, fit: 'fill' }]);
console.log('s39 brand ok');
