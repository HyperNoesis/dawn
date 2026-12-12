import { test, atest, done, assert } from './_t.js';
import { kindOf, sortFiles, skipNote, kindsPresent, binRows, formatClock, pickMime, recordingName, cameraMessage,
  sniffVideo, isHevc, unplayableMessage, hdrNote, replaceAsset, replaceImpact } from '../../ui/media-logic.js';

test('file kind from type, then from extension', () => {
  assert.equal(kindOf({ type: 'video/mp4', name: 'a' }), 'video');
  assert.equal(kindOf({ type: '', name: 'IMG_0001.MOV' }), 'video');
  assert.equal(kindOf({ type: '', name: 'song.m4a' }), 'audio');
  assert.equal(kindOf({ type: '', name: 'pic.HEIC' }), 'image');
  assert.equal(kindOf({ type: '', name: 'notes.txt' }), null);
  assert.equal(kindOf({ type: '', name: 'folder' }), null);
});
test('import keeps video and says what it skipped', () => {
  const r = sortFiles([{ type: 'video/mp4', name: 'a.mp4' }, { type: 'image/png', name: 'b.png' }, { type: '', name: 'c.mov' }, { type: 'audio/mp3', name: 'd.mp3' }]);
  assert.deepEqual(r.videos.map(f => f.name), ['a.mp4', 'c.mov']);
  assert.equal(skipNote(r.skipped), 'b.png, d.mp3 were not added. Only video can be imported for now.');
  assert.equal(skipNote([{ name: 'x.png' }]), 'x.png was not added. Only video can be imported for now.');
  assert.equal(skipNote([]), '');
  assert.match(skipNote([{ name: 'a' }, { name: 'b' }, { name: 'c' }]), /a, b and 1 more were not added/);
});

const project = (items, assets) => ({ fps: { num: 30, den: 1 }, assets, sequences: { main: { tracks: [{ id: 'main', kind: 'main', items }] } } });
const clip = (id, assetId, start, duration, from = 0, speed = 1) => ({ id, start, duration, source: { assetId, in: from, timeMap: { speed } } });
test('media bin rows count uses and filter by type', () => {
  const p = project([clip('c1', 'a', 0, 10), clip('c2', 'a', 10, 10)], { a: { kind: 'video', name: 'A', duration: 100 }, b: { kind: 'audio', name: 'B', duration: 50 }, c: { kind: 'image', name: 'C' } });
  assert.deepEqual(kindsPresent(p.assets), ['video', 'audio', 'image']);
  assert.deepEqual(binRows(p).map(r => [r.id, r.uses]), [['a', 2], ['b', 0], ['c', 0]]);
  assert.deepEqual(binRows(p, 'audio').map(r => r.id), ['b']);
  assert.deepEqual(binRows(p, 'video').map(r => r.id), ['a']);
  assert.deepEqual(kindsPresent({}), []);
  assert.deepEqual(binRows(project([], undefined)), []);
});
test('clock rounds up so a short clip never reads 0:00', () => {
  assert.equal(formatClock(240000 * 12), '0:12'); assert.equal(formatClock(96000), '0:01'); assert.equal(formatClock(240000 * 75), '1:15');
});
test('recording format, name and camera errors', () => {
  assert.equal(pickMime(m => m === 'video/mp4'), 'video/mp4');
  assert.equal(pickMime(m => m === 'video/webm'), 'video/webm');
  assert.equal(pickMime(() => { throw new Error('x'); }), '');
  assert.equal(recordingName('video/mp4;codecs=avc1', new Date(2026, 11, 12, 9, 5, 7)), 'Recording 2026-12-12 09-05-07.mp4');
  assert.equal(recordingName('video/webm', new Date(2026, 0, 1, 0, 0, 0)), 'Recording 2026-01-01 00-00-00.webm');
  assert.match(cameraMessage({ name: 'NotAllowedError' }), /blocked/);
  assert.match(cameraMessage({ name: 'NotFoundError' }), /No camera/);
  assert.match(cameraMessage(null), /could not be started/);
});

// ---- tiny MP4 writer for the header reader
const box = (type, ...kids) => { const body = Buffer.concat(kids); const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length, 0); h.write(type, 4, 'latin1'); return Buffer.concat([h, body]); };
const u32b = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const hdlr = kind => box('hdlr', Buffer.alloc(8), Buffer.from(kind, 'latin1'), Buffer.alloc(12));
const colr = (prim, trc) => { const b = Buffer.alloc(11); b.write('nclx', 0, 'latin1'); b.writeUInt16BE(prim, 4); b.writeUInt16BE(trc, 6); b.writeUInt16BE(9, 8); return box('colr', b); };
const trak = (kind, codec, ...kids) => box('trak', box('mdia', hdlr(kind), box('minf', box('stbl', box('stsd', Buffer.alloc(4), u32b(1), box(codec, Buffer.alloc(70), ...kids))))));
const file = (...parts) => Buffer.concat(parts);
const reader = buf => async (o, n) => new Uint8Array(buf.subarray(o, o + n));
const sniff = buf => sniffVideo(reader(buf), buf.length);
const head = box('ftyp', Buffer.from('isom0000isom', 'latin1')), mdat = box('mdat', Buffer.alloc(5000));

await atest('H.264 SDR is plain', async () => {
  const f = file(head, mdat, box('moov', trak('vide', 'avc1', colr(1, 1))));
  assert.deepEqual(await sniff(f), { codec: 'avc1', hdr: null, primaries: 1, transfer: 1 });
});
await atest('HEVC HLG phone footage, with the audio track first and the header at the end', async () => {
  const f = file(head, mdat, box('moov', trak('soun', 'mp4a'), trak('vide', 'hvc1', box('hvcC', Buffer.alloc(20)), colr(9, 18))));
  const r = await sniff(f);
  assert.equal(r.codec, 'hvc1'); assert.equal(r.hdr, 'hlg'); assert.ok(isHevc(r.codec));
  assert.match(unplayableMessage('v.mov', r), /HEVC/); assert.match(hdrNote('v.mov', r), /v\.mov is HDR/);
});
await atest('PQ and Dolby Vision are flagged as HDR', async () => {
  assert.equal((await sniff(file(head, box('moov', trak('vide', 'hvc1', colr(9, 16)))))).hdr, 'pq');
  assert.equal((await sniff(file(head, box('moov', trak('vide', 'dvh1'))))).hdr, 'dolby');
  assert.equal((await sniff(file(head, box('moov', trak('vide', 'hvc1', box('dvcC', Buffer.alloc(24))))))).hdr, 'dolby');
});
await atest('anything that is not a readable MP4 gives null, never an error', async () => {
  assert.equal(await sniff(Buffer.from('not a video at all, just text')), null);
  assert.equal(await sniff(file(head, mdat)), null);
  assert.equal(await sniff(Buffer.alloc(0)), null);
  assert.equal(await sniffVideo(reader(file(head, box('moov', trak('vide', 'avc1')))), 100, 4), null); // header too big to read
  assert.equal(await sniffVideo(async () => { throw new Error('read failed'); }, 100), null);
});
test('messages are plain when nothing is known', () => {
  assert.equal(unplayableMessage('a.mp4', null), 'Cannot read a.mp4. Try an MP4 (H.264) file.');
  assert.match(unplayableMessage('a.mp4', { codec: 'av01' }), /AV1/);
  assert.equal(hdrNote('a', { hdr: null }), ''); assert.equal(hdrNote('a', null), '');
});

const base = () => project(
  [clip('c1', 'a', 0, 2400000), clip('c2', 'b', 2400000, 1200000), clip('c3', 'a', 3600000, 1200000, 1200000)],
  { a: { id: 'a', kind: 'video', name: 'old.mp4', duration: 3600000, w: 1080, h: 1920, legacyDur: ['dur'] }, b: { id: 'b', kind: 'video', name: 'b.mp4', duration: 1200000 } });
const next = { name: 'new.mp4', duration: 1800000, w: 1920, h: 1080, kind: 'video' };
test('replace keeps edits, shortens clips that no longer fit and closes the gap', () => {
  const p = base();
  assert.equal(replaceImpact(p, 'a', 1800000), 2);
  assert.equal(replaceAsset(p, 'a', 'r1', next), 'Replace media');
  const [c1, c2, c3] = p.sequences.main.tracks[0].items;
  assert.equal(c1.source.assetId, 'r1'); assert.equal(c1.duration, 1800000); assert.equal(c1.start, 0);
  assert.equal(c2.source.assetId, 'b'); assert.equal(c2.start, 1800000);
  assert.equal(c3.source.assetId, 'r1'); assert.equal(c3.source.in, 1200000); assert.equal(c3.duration, 600000); assert.equal(c3.start, 3000000);
  assert.equal(p.assets.a, undefined);
  assert.deepEqual(p.assets.r1, { id: 'r1', kind: 'video', name: 'new.mp4', duration: 1800000, w: 1920, h: 1080, legacyDur: ['dur'] });
});
test('a longer replacement changes nothing but the media', () => {
  const p = base();
  assert.equal(replaceImpact(p, 'a', 9e6), 0);
  replaceAsset(p, 'a', 'r1', { ...next, duration: 9e6 });
  assert.deepEqual(p.sequences.main.tracks[0].items.map(i => [i.start, i.duration, i.source.in]), [[0, 2400000, 0], [2400000, 1200000, 0], [3600000, 1200000, 1200000]]);
});
test('a clip starting past the end of a much shorter file keeps one frame', () => {
  const p = base();
  replaceAsset(p, 'a', 'r1', { ...next, duration: 600000 });
  const c3 = p.sequences.main.tracks[0].items[2];
  assert.equal(c3.source.in, 600000 - 8000); assert.equal(c3.duration, 8000);
});
test('speed is respected when fitting', () => {
  const p = project([clip('c1', 'a', 0, 400000, 0, 2)], { a: { kind: 'video', name: 'a', duration: 900000 } });
  replaceAsset(p, 'a', 'r1', { name: 'n', duration: 600000, w: 1, h: 1 });
  assert.equal(p.sequences.main.tracks[0].items[0].duration, 300000); // 600000 ticks of source fills 300000 ticks of timeline at 2x
});
test('replace refuses the wrong kind, a missing asset and a reused id', () => {
  assert.throws(() => replaceAsset(base(), 'a', 'r1', { ...next, kind: 'audio' }), /Choose a video file/);
  assert.throws(() => replaceAsset(base(), 'zzz', 'r1', next), /not in this project/);
  assert.throws(() => replaceAsset(base(), 'a', 'b', next), /already taken/);
});
done('ingest ui');
