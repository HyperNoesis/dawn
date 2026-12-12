import { test, done, assert } from './_t.js';
import { buildFixtures } from './fixtures.js';
import { migrateToV4 } from '../../core/migrate/v4.js';
import { TICKS_PER_SECOND as S, toFps } from '../../core/time/ticks.js';
import { ptsToTicks, buildFrameTable, frameIndexAt, cfrPlan, driftIfCfr } from '../../core/time/vfr.js';
import { assetFromProbe, chooseBackend, ingestPlan } from '../../engine/media/probe.js';
import { resolveSource, MissingOriginalError } from '../../engine/media/resolve.js';
import { createFrameCache } from '../../engine/media/framecache.js';
import { planSeek, createFrameServer } from '../../engine/media/seek.js';
import { describeFrame } from '../../engine/render/describe.js';
import { planSegments, jobHash, preflight, runJob, createQueue, createStreamSink } from '../../engine/export/plan.js';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/* ---------- VFR (F055) ---------- */
const frames = (n, fps) => Array.from({ length: n }, (_, i) => Math.round((i * S) / fps));
test('CFR file is not flagged VFR', () => { const t = buildFrameTable(frames(300, 30)); assert.equal(t.isVfr, false); assert.ok(Math.abs(t.nominalFps - 30) < 0.01); });
test('phone-style VFR (dropped frames in low light) is detected and avgFps is honest', () => {
  const pts = []; let t = 0; for (let i = 0; i < 300; i++) { pts.push(t); t += i % 7 === 0 ? Math.round(S / 15) : Math.round(S / 30); }
  const tb = buildFrameTable(pts); assert.equal(tb.isVfr, true); assert.ok(tb.avgFps < 30 && tb.avgFps > 24, '' + tb.avgFps);
});
test('timestamps convert exactly (90 kHz and 600 timescale)', () => { assert.equal(ptsToTicks(90000, 90000), S); assert.equal(ptsToTicks(1001, 30000), 8008); assert.equal(ptsToTicks(20, 600), 8000); });
test('frameIndexAt: exact boundaries, before start, after end, VFR', () => {
  const tb = buildFrameTable([0, 100, 250, 400]); assert.equal(frameIndexAt(tb, -5), 0); assert.equal(frameIndexAt(tb, 100), 1); assert.equal(frameIndexAt(tb, 249), 1); assert.equal(frameIndexAt(tb, 250), 2); assert.equal(frameIndexAt(tb, 9999), 3);
});
test('cfrPlan: VFR source at 30 fps output shows duplicates, never reads out of range, is monotonic', () => {
  const pts = []; let t = 0; for (let i = 0; i < 90; i++) { pts.push(t); t += i % 3 === 0 ? Math.round(S / 12) : Math.round(S / 40); }
  const tb = buildFrameTable(pts), plan = cfrPlan(tb, toFps(30), t); assert.ok(plan.outputFrames > 0);
  for (let i = 0; i < plan.map.length; i++) { assert.ok(plan.map[i] >= 0 && plan.map[i] < tb.count); if (i) assert.ok(plan.map[i] >= plan.map[i - 1]); }
});
test('treating VFR as constant rate drifts; the table does not', () => {
  const pts = []; let t = 0; for (let i = 0; i < 300; i++) { pts.push(t); t += i % 7 === 0 ? Math.round(S / 15) : Math.round(S / 30); }
  assert.ok(driftIfCfr(buildFrameTable(pts), toFps(30)) > S / 30, 'drift larger than one frame');
});

/* ---------- ingest / backend ---------- */
test('probe: rotation swaps size, HDR and VFR flags set, fps from table', () => {
  const a = assetFromProbe({ duration: 2, width: 1920, height: 1080, rotation: 90, codec: 'hvc1', pts: frames(60, 30), colour: { transfer: 'smpte2084' } });
  assert.deepEqual([a.w, a.h, a.media.hdr, a.media.vfr], [1080, 1920, true, false]); assert.equal(a.duration, 2 * S);
  assert.equal(ingestPlan(a).proxy, true);
});
test('backend: WebCodecs first, <video> fallback with an honest HEVC message', () => {
  const a = assetFromProbe({ duration: 1, width: 640, height: 360, codec: 'hvc1' });
  assert.equal(chooseBackend({ videoDecoder: true, codecSupported: { hvc1: true } }, a).backend, 'webcodecs');
  const f = chooseBackend({ videoDecoder: true, codecSupported: { hvc1: false } }, a); assert.equal(f.backend, 'video-element'); assert.ok(f.offerTranscode && /HEVC/.test(f.reason));
  assert.equal(chooseBackend({ videoDecoder: false }, a).backend, 'video-element');
});

/* ---------- B22: export reads originals ---------- */
test('B22 behaviour: export never returns a proxy, even when the original is missing', () => {
  const store = { a: { original: 'O', proxy: 'P' }, b: { proxy: 'P' } };
  assert.deepEqual(resolveSource('a', 'preview', store), { handle: 'P', isProxy: true }); assert.deepEqual(resolveSource('a', 'export', store), { handle: 'O', isProxy: false });
  assert.throws(() => resolveSource('b', 'export', store), MissingOriginalError); assert.equal(resolveSource('b', 'preview', store).isProxy, true);
});
test('B22 automated check: no export module reads a proxy field', () => {
  const dir = fileURLToPath(new URL('../../engine/export/', import.meta.url));
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) assert.ok(!/\.proxy\b|proxy:|purl|useProxy/.test(readFileSync(dir + f, 'utf8')), f + ' must not touch proxies');
});

/* ---------- frame cache and frame-exact seeking ---------- */
const GOP = 30, N = 300, index = { frames: N, keyframes: Array.from({ length: N / GOP }, (_, i) => i * GOP) };
const mkDecoder = () => { const d = { calls: [], live: new Set(), made: 0, async decodeRange(a, b, cb) { d.calls.push([a, b]); for (let i = a; i <= b; i++) { const fr = { index: i, closed: false, close() { this.closed = true; d.live.delete(this); } }; d.made++; d.live.add(fr); cb(i, fr); } } }; return d; };
test('planSeek: previous keyframe', () => { assert.deepEqual(planSeek(index, 0), { from: 0, count: 1 }); assert.deepEqual(planSeek(index, 29), { from: 0, count: 30 }); assert.deepEqual(planSeek(index, 30), { from: 30, count: 1 }); assert.deepEqual(planSeek(index, 299), { from: 270, count: 30 }); assert.throws(() => planSeek(index, 300)); });
test('frame-exact: 500 random seeks always return exactly the requested frame', () => {
  const d = mkDecoder(), cache = createFrameCache(40), srv = createFrameServer({ decoder: d, index, cache });
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  return (async () => { for (let i = 0; i < 500; i++) { const n = Math.floor(rnd() * N), f = await srv.frameAt(n); assert.equal(f.index, n); assert.equal(f.closed, false); } })();
});
test('sequential playback decodes forward without re-seeking', async () => {
  const d = mkDecoder(), srv = createFrameServer({ decoder: d, index, cache: createFrameCache(1000) });
  for (let n = 0; n < 120; n++) assert.equal((await srv.frameAt(n)).index, n); assert.equal(srv.stats().seeks, 1); assert.ok(srv.stats().decodedFrames <= 120 + 8);
});
test('scrubbing back across a GOP costs at most one GOP', async () => {
  const d = mkDecoder(), srv = createFrameServer({ decoder: d, index, cache: createFrameCache(5) }); await srv.frameAt(100); d.calls.length = 0; await srv.frameAt(75);
  const [a, b] = d.calls.at(-1); assert.ok(b - a + 1 <= GOP + 8, 'decoded ' + (b - a + 1));
});
test('cache never leaks: every evicted frame is closed, live frames bounded by budget', async () => {
  const d = mkDecoder(), cache = createFrameCache(20), srv = createFrameServer({ decoder: d, index, cache });
  for (const n of [5, 250, 40, 41, 42, 199, 0]) await srv.frameAt(n);
  assert.ok(cache.stats().frames <= 20 && d.live.size === cache.stats().frames, `live ${d.live.size}, cached ${cache.stats().frames}`); cache.clear(); assert.equal(d.live.size, 0);
});

/* ---------- render description ---------- */
const fx = buildFixtures().map(migrateToV4);
test('describeFrame: order bottom->top, active window, evaluated keyframes, disabled/hidden skipped, deterministic', () => {
  const p = JSON.parse(JSON.stringify(fx[2])); const a = describeFrame(p, Math.round(1 * S)), b = describeFrame(p, Math.round(1 * S));
  assert.deepEqual(a, b); assert.equal(a.layers[0].trackId, p.sequences.main.tracks[0].id); assert.ok(a.layers.map((l) => l.type).join().includes('text'));
  assert.equal(describeFrame(p, Math.round(7 * S)).layers.length, 0);
  p.sequences.main.tracks[0].items[0].disabled = true; assert.ok(!describeFrame(p, S).layers.some((l) => l.itemId === 'c1'));
  p.sequences.main.tracks[1].flags.hide = true; assert.ok(!describeFrame(p, S).layers.some((l) => l.type === 'text'));
});
test('describeFrame: keyframed scale and source time with speed', () => {
  const p = JSON.parse(JSON.stringify(fx[1])), it = p.sequences.main.tracks[0].items[0]; // speed 2, zoomIn keys
  const l = describeFrame(p, it.start + Math.round(it.duration / 2)).layers[0]; assert.ok(l.transform.scaleX !== it.transform.scaleX, 'evaluated, not the raw key object');
  assert.ok(Math.abs(l.source.tick - (it.source.in + Math.round((it.duration / 2) * 2))) <= 2);
});

/* ---------- export: segments, queue, resume (B14), streaming sink ---------- */
test('segments tile the timeline exactly (NTSC too)', () => {
  for (const f of [toFps(30), toFps(29.97), toFps(24), toFps(60)]) { const p = planSegments(37 * S + 123, f, 2); assert.equal(p.segments[0].startFrame, 0); assert.equal(p.segments.at(-1).endFrame, p.totalFrames); p.segments.forEach((s, i) => { if (i) assert.equal(s.startFrame, p.segments[i - 1].endFrame); }); }
});
const render = (seg) => Promise.resolve(Uint8Array.from({ length: 10 }, (_, i) => (seg.index * 31 + i) & 255));
const memWritable = () => { const w = { chunks: [], closed: false, async write(d) { w.chunks.push(d); }, async close() { w.closed = true; } }; return w; };
const bytesOf = (w) => w.chunks.flatMap((c) => [...c]).join(',');
test('B14: kill at 50%, restore the queue, resume -> output identical to an uninterrupted run, no segment twice', async () => {
  const proj = fx[0], settings = { codec: 'avc1' }, spec = { durationTicks: 20 * S, fps: toFps(30), segmentSeconds: 2, hash: jobHash(proj, settings), settings };
  const ref = memWritable(); const j0 = createQueue().add(spec); await runJob(j0, { renderSegment: render, sink: createStreamSink(ref) });
  const q = createQueue(), job = q.add(spec), out = memWritable(), ctl = new AbortController(); const sink = createStreamSink(out); let count = 0;
  await runJob(job, { renderSegment: async (s) => { const d = await render(s); if (++count === 5) ctl.abort(); return d; }, sink, signal: ctl.signal });
  assert.equal(job.state, 'paused'); assert.ok(job.done.length >= 4 && job.done.length < 10);
  const saved = q.serialize(), q2 = createQueue(saved), j2 = q2.next(); assert.equal(j2.state, 'paused'); assert.ok(q2.canResume(j2, proj));
  const done0 = j2.done.length, sink2 = createStreamSink(out, { resumeFrom: done0 }); await runJob(j2, { renderSegment: render, sink: sink2 });
  assert.equal(j2.state, 'done'); assert.equal(bytesOf(out), bytesOf(ref)); assert.equal(new Set(j2.done).size, j2.done.length);
});
test('B14: a killed tab (state=running) restores as paused; changed edit refuses resume', () => {
  const q = createQueue([{ id: 'j', state: 'running', done: [0, 1], hash: jobHash(fx[0], { a: 1 }), settings: { a: 1 } }]); assert.equal(q.list()[0].state, 'paused');
  const changed = JSON.parse(JSON.stringify(fx[0])); changed.sequences.main.tracks[0].items[0].duration += 1000; assert.equal(q.canResume(q.list()[0], fx[0]), true); assert.equal(q.canResume(q.list()[0], changed), false);
});
test('streaming sink keeps at most one segment in memory even if segments finish out of order', async () => {
  const w = memWritable(), s = createStreamSink(w); await s.writeSegment(1, new Uint8Array(100)); await s.writeSegment(0, new Uint8Array(100)); await s.writeSegment(2, new Uint8Array(100));
  assert.ok(s.stats().peakHeldBytes <= 200); assert.equal(s.stats().written, 300); await s.finish(); assert.ok(w.closed);
  const s2 = createStreamSink(memWritable()); await s2.writeSegment(1, new Uint8Array(1)); await assert.rejects(() => s2.finish());
});
test('10-minute export plan: 300 segments, memory flat (sink holds one), sync = frame count matches duration', async () => {
  const fps = toFps(30), p = planSegments(600 * S, fps, 2); assert.equal(p.segments.length, 300); assert.equal(p.totalFrames, 18000);
  const w = memWritable(), job = createQueue().add({ durationTicks: 600 * S, fps, segmentSeconds: 2 }), sink = createStreamSink(w);
  await runJob(job, { renderSegment: () => Promise.resolve(new Uint8Array(1000)), sink }); assert.equal(sink.stats().peakHeldBytes, 1000); assert.equal(job.state, 'done');
});
test('preflight: codec, storage and size problems are reported before rendering', () => {
  assert.equal(preflight({ codecs: { hvc1: false }, wantCodec: 'hvc1', freeBytes: 1e12, bitrate: 8e6, durationSeconds: 60, width: 1080, height: 1920 }).ok, false);
  const r = preflight({ codecs: { avc1: true }, wantCodec: 'avc1', freeBytes: 10e6, bitrate: 8e6, durationSeconds: 600, width: 1080, height: 1920 }); assert.equal(r.ok, false); assert.ok(/MB/.test(r.issues[0].message));
  assert.equal(preflight({ codecs: { avc1: true }, wantCodec: 'avc1', freeBytes: 5e9, bitrate: 8e6, durationSeconds: 60, width: 1080, height: 1920 }).ok, true);
});
done();
