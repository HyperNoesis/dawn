/* Unit tests: project bundles (js/ed/bundle.js) and polish data (js/ed/polish.js). Run: node tests/editor_bundle.test.js */
'use strict';
const assert = require('assert');
const B = require('../js/ed/bundle.js');
const P = require('../js/ed/polish.js');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok  ' + name); };

const project = () => ({ id: 'p1', name: 'My edit', ratio: '9:16', updated: 1, markers: [1.5], tracks: [
  { id: 't1', kind: 'main', clips: [{ id: 'c1', type: 'video', assetId: 'a1', start: 0, dur: 3 }, { id: 'c2', type: 'image', assetId: 'a2', start: 3, dur: 2 }] },
  { id: 't2', kind: 'audio', clips: [{ id: 'c3', type: 'audio', assetId: 'a1', start: 0, dur: 3 }] }],
  assets: { a1: { id: 'a1', kind: 'video', name: 'one.webm', proxy: true }, a2: { id: 'a2', kind: 'image', name: 'two.png' } } });
const blobOf = (len, type, fill) => new Blob([new Uint8Array(len).fill(fill)], { type });
const bytes = async (b) => new Uint8Array(await b.arrayBuffer());

(async () => {
  await t('round trip keeps project, media bytes, names and types', async () => {
    const A = blobOf(1000, 'video/webm', 7), Bm = blobOf(33, 'image/png', 9);
    const out = B.pack(project(), [{ id: 'a1', blob: A, name: 'one.webm' }, { id: 'a2', blob: Bm, name: 'two.png' }]);
    const r = await B.unpack(out);
    assert.strictEqual(r.project.name, 'My edit'); assert.strictEqual(r.items.length, 2);
    assert.strictEqual(r.items[0].id, 'a1'); assert.strictEqual(r.items[0].blob.size, 1000); assert.strictEqual(r.items[0].blob.type, 'video/webm');
    assert.deepStrictEqual(await bytes(r.items[0].blob), await bytes(A)); assert.deepStrictEqual(await bytes(r.items[1].blob), await bytes(Bm));
    assert.strictEqual(r.items[1].name, 'two.png');
  });
  await t('proxy flag is not carried in a bundle', async () => {
    const r = await B.unpack(B.pack(project(), [{ id: 'a1', blob: blobOf(5, 'video/webm', 1) }]));
    assert.strictEqual(r.project.assets.a1.proxy, undefined);
  });
  await t('a project with no media still round trips', async () => {
    const r = await B.unpack(B.pack(project(), [])); assert.strictEqual(r.items.length, 0); assert.strictEqual(r.project.tracks.length, 2);
  });
  await t('rejects a file that is not a bundle', async () => {
    await assert.rejects(B.unpack(new Blob(['hello world, definitely not a bundle'])), /not a Genesis project file/);
    await assert.rejects(B.unpack(new Blob([])), /not a Genesis project file/);
  });
  await t('detects a bundle cut short while copying', async () => {
    const full = B.pack(project(), [{ id: 'a1', blob: blobOf(500, 'video/webm', 3) }]);
    await assert.rejects(B.unpack(full.slice(0, full.size - 100)), /incomplete/);
  });
  await t('rejects damaged headers and hostile ids', async () => {
    const mk = (hdr) => { const e = new TextEncoder(), h = e.encode(hdr), l = new Uint8Array(4); new DataView(l.buffer).setUint32(0, h.length); return new Blob([e.encode('GENP1'), l, h]); };
    await assert.rejects(B.unpack(mk('{not json')), /damaged/);
    await assert.rejects(B.unpack(mk(JSON.stringify({ v: 2, project: {}, media: [] }))), /damaged/);
    await assert.rejects(B.unpack(mk(JSON.stringify({ v: 1, project: { tracks: [], assets: {} }, media: [{ id: '../../x', size: 1 }] }))), /damaged/);
    const e = new TextEncoder(), l = new Uint8Array(4); new DataView(l.buffer).setUint32(0, 0xffffffff); await assert.rejects(B.unpack(new Blob([e.encode('GENP1'), l, e.encode('x')])), /damaged/);
  });
  await t('remapAssets renames only colliding ids and rewrites every clip', async () => {
    const p = project(); const map = B.remapAssets(p, new Set(['a1']));
    assert.deepStrictEqual(Object.keys(map), ['a1']); const nid = map.a1;
    assert.ok(nid && nid !== 'a1'); assert.ok(p.assets[nid] && !p.assets.a1); assert.strictEqual(p.assets[nid].id, nid); assert.ok(p.assets.a2);
    assert.strictEqual(p.tracks[0].clips[0].assetId, nid); assert.strictEqual(p.tracks[1].clips[0].assetId, nid); assert.strictEqual(p.tracks[0].clips[1].assetId, 'a2');
  });
  await t('remapAssets with nothing taken changes nothing', async () => {
    const p = project(), before = JSON.stringify(p); assert.deepStrictEqual(B.remapAssets(p, new Set()), {}); assert.strictEqual(JSON.stringify(p), before);
  });
  await t('prepareImport gives a new id, labels the copy and leaves the original alone', async () => {
    const src = project(), p = B.prepareImport(src);
    assert.notStrictEqual(p.id, 'p1'); assert.strictEqual(src.id, 'p1'); assert.strictEqual(p.name, 'My edit (imported)'); assert.strictEqual(p.assets.a1.proxy, undefined); assert.strictEqual(src.assets.a1.proxy, true);
    assert.strictEqual(B.prepareImport(src, '').name, 'My edit');
  });
  await t('file names are made safe', async () => {
    assert.strictEqual(B.slug('a/b\\c:d*?"<>|e'), 'abcde'); assert.strictEqual(B.slug(''), 'project'); assert.ok(B.slug('x'.repeat(200)).length <= 40);
  });

  await t('help lists are complete and have no duplicate keys', async () => {
    assert.ok(P.SHORTCUTS.length >= 8 && P.GESTURES.length >= 5); assert.strictEqual(new Set(P.SHORTCUTS.map((s) => s[0])).size, P.SHORTCUTS.length);
    P.SHORTCUTS.concat(P.GESTURES).forEach((r) => { assert.ok(r[0] && r[1]); });
    assert.ok(P.SHORTCUTS.some((s) => s[0] === '?') && P.SHORTCUTS.some((s) => /Space/.test(s[0])));
  });
  await t('tour has titled steps and remembers completion', async () => {
    assert.ok(P.TOUR.length >= 3); P.TOUR.forEach((s) => { assert.ok(s.t && s.b && s.b.length > 20); });
    const mem = {}, st = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
    assert.strictEqual(P.tourDone(st), false); P.markTour(st); assert.strictEqual(P.tourDone(st), true);
    const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    assert.strictEqual(P.tourDone(broken), true); P.markTour(broken); /* storage that throws must never break the editor */
  });
  console.log('\n' + n + ' passed');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
