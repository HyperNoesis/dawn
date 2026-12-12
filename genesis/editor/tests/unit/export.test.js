import { test, atest, done, assert } from './_t.js';
import { fpsToRational, TICKS_PER_SEC, ticksPerFrame } from '../../core/time/ticks.js';
import { planSegments, resumePoint, planAudioBlocks, preflight } from '../../engine/export/segments.js';
import { createSink, memoryWriter } from '../../engine/export/sink.js';
const F2997 = fpsToRational(29.97), F30 = fpsToRational(30);
test('segments tile every frame exactly once (10 min, 29.97)', () => {
  const total = 600 * TICKS_PER_SEC, segs = planSegments(total, F2997), frames = Math.ceil(total / ticksPerFrame(F2997));
  assert.equal(segs.reduce((n, s) => n + s.frames, 0), frames); segs.forEach((s, i) => { assert.equal(s.index, i); if (i) assert.equal(s.startFrame, segs[i - 1].startFrame + segs[i - 1].frames); });
});
test('segments are about 2 s long', () => { const s = planSegments(60 * TICKS_PER_SEC, F30); assert.equal(s[0].frames, 60); assert.equal(s.length, 30); });
test('resume continues after the last contiguous segment', () => {
  const segs = planSegments(20 * TICKS_PER_SEC, F30); assert.deepEqual(resumePoint(segs, [0, 1, 2]), { nextIndex: 3, startFrame: 180, complete: false });
  assert.equal(resumePoint(segs, [0, 1, 3]).nextIndex, 2); assert.equal(resumePoint(segs, segs.map((s) => s.index)).complete, true); assert.equal(resumePoint(segs, []).startFrame, 0);
});
test('audio blocks keep memory flat and cover every sample', () => {
  const b = planAudioBlocks(600 * TICKS_PER_SEC, 48000, 1); assert.equal(b.reduce((n, x) => n + x.samples, 0), 600 * 48000); assert.ok(Math.max(...b.map((x) => x.samples)) <= 48000);
  assert.equal(planAudioBlocks(1.5 * TICKS_PER_SEC, 48000, 1).at(-1).samples, 24000);
});
test('preflight blocks unsupported codec, odd size and low storage; passes a good job', () => {
  const ok = preflight({ w: 1080, h: 1920, totalTicks: 60 * TICKS_PER_SEC, bitrate: 8e6, codecSupported: true, freeBytes: 5e9 }); assert.ok(ok.ok); assert.ok(ok.estimatedBytes > 60e6 && ok.estimatedBytes < 80e6); assert.match(ok.notes[0], /open/);
  assert.ok(!preflight({ w: 1080, h: 1920, totalTicks: 1, bitrate: 1, codecSupported: false }).ok); assert.ok(!preflight({ w: 1081, h: 1920, totalTicks: 1, bitrate: 1, codecSupported: true }).ok);
  assert.ok(preflight({ w: 1080, h: 1920, totalTicks: 600 * TICKS_PER_SEC, bitrate: 20e6, codecSupported: true, freeBytes: 1e8 }).issues.some((i) => /storage/.test(i)));
});
await atest('kill at 50% then resume yields identical output to an uninterrupted run (B14)', async () => {
  const segs = planSegments(60 * TICKS_PER_SEC, F30), render = (i) => new Uint8Array([i, i, i + 1, 7]);
  const w1 = memoryWriter(), s1 = createSink(w1); for (const s of segs) await s1.write(s.index, render(s.index));
  const w2 = memoryWriter(), s2 = createSink(w2); for (const s of segs.slice(0, 15)) await s2.write(s.index, render(s.index));
  w2.files.set('seg-000015.bin', new Uint8Array([9])); // killed mid-write: bytes on disk but never listed
  const s3 = createSink(w2), rp = resumePoint(segs, await s3.segments()); assert.equal(rp.nextIndex, 15);
  for (const s of segs.slice(rp.nextIndex)) await s3.write(s.index, render(s.index));
  assert.deepEqual(await s3.readAll(segs.length), await s1.readAll(segs.length));
});
await atest('sink never lists a segment whose write failed', async () => {
  const w = memoryWriter(), sink = createSink(w), orig = w.write; w.write = async (n, b) => { if (n === 'seg-000001.bin') throw new Error('disk full'); return orig(n, b); };
  await sink.write(0, new Uint8Array([1])); await assert.rejects(() => sink.write(1, new Uint8Array([2])), /disk full/); assert.deepEqual(await sink.segments(), [0]);
});
await atest('readAll reports a missing segment instead of producing a corrupt file', async () => { const s = createSink(memoryWriter()); await s.write(0, new Uint8Array([1])); await assert.rejects(() => s.readAll(2), /missing segment 1/); });
done('export: segments, resume, audio blocks, preflight, streamed sink');
