import { test, done, assert } from './_t.js';
import { analyzeTimestamps, buildFrameIndex, frameAt, conformToCfr } from '../../engine/media/vfr.js';
import { planSeek, planAdvance } from '../../engine/media/seekplan.js';
import { FrameCache } from '../../engine/media/framecache.js';
import { chooseBackend, probeCaps } from '../../engine/media/backend.js';
import { fpsToRational } from '../../core/time/ticks.js';

const cfr = (n, fps) => Array.from({ length: n }, (_, i) => Math.round((i * 1e6) / fps));
test('constant 30 fps is not VFR', () => { const a = analyzeTimestamps(cfr(300, 30)); assert.equal(a.isVfr, false); assert.deepEqual(a.nominal, { num: 30, den: 1 }); });
test('29.97 constant is exact NTSC and not VFR', () => { const a = analyzeTimestamps(cfr(300, 30000 / 1001)); assert.equal(a.isVfr, false); assert.deepEqual(a.nominal, { num: 30000, den: 1001 }); });
test('phone-style VFR (30 then 15 fps stretches) is detected', () => {
  const p = []; let t = 0; for (let i = 0; i < 300; i++) { p.push(t); t += i % 10 < 4 ? 66667 : 33333; }
  const a = analyzeTimestamps(p); assert.equal(a.isVfr, true); assert.ok(a.maxDelta > a.minDelta * 1.9);
});
test('frameAt is exact at boundaries and between frames', () => {
  const idx = buildFrameIndex(cfr(100, 30)); assert.equal(frameAt(idx, 0), 0); assert.equal(frameAt(idx, 8000), 1); assert.equal(frameAt(idx, 7999), 0); assert.equal(frameAt(idx, 1e9), 99); assert.equal(frameAt(idx, -5), -1);
});
test('conformToCfr duplicates in gaps and never goes backwards', () => {
  const p = []; let t = 0; for (let i = 0; i < 60; i++) { p.push(t); t += i % 2 ? 33333 : 100000; }
  const map = conformToCfr(buildFrameIndex(p), fpsToRational(30), 120); for (let i = 1; i < map.length; i++) assert.ok(map[i] >= map[i - 1]);
  assert.ok(new Set(map).size < map.length);
});
const gop = (n, k) => Array.from({ length: n }, (_, i) => ({ pts: i, key: i % k === 0 }));
test('seek decodes from the previous keyframe forward', () => {
  const s = gop(100, 30); assert.deepEqual(planSeek(s, 75), { startIdx: 60, targetIdx: 75, decodeCount: 16 }); assert.deepEqual(planSeek(s, 60), { startIdx: 60, targetIdx: 60, decodeCount: 1 }); assert.equal(planSeek(s, 500), null);
});
test('short proxy GOP bounds the worst-case decode', () => { const worst = (k) => Math.max(...Array.from({ length: 300 }, (_, i) => planSeek(gop(300, k), i).decodeCount)); assert.equal(worst(30), 30); assert.equal(worst(8), 8); });
test('advancing one frame continues, jumping back restarts', () => {
  const s = gop(100, 30); assert.deepEqual(planAdvance(s, 40, 41), { startIdx: 41, targetIdx: 41, decodeCount: 1, continued: true });
  assert.equal(planAdvance(s, 40, 10).continued, false); assert.equal(planAdvance(s, 40, 70).continued, false);
});
test('frame cache stays within budget, evicts farthest, closes every frame', () => {
  const closed = []; const c = new FrameCache(1000, (f) => closed.push(f));
  for (let i = 0; i < 10; i++) { c.setCenter(i); c.put(i, 'f' + i, 300); }
  assert.ok(c.bytes <= 1000); assert.ok(c.has(9)); assert.ok(!c.has(0)); assert.equal(closed.length + c.map.size, 10);
  c.clear(); assert.equal(closed.length, 10); assert.equal(c.bytes, 0);
});
test('backend choice is honest', () => {
  assert.equal(chooseBackend({ webcodecs: true, videoElement: true }, { supported: true, codec: 'avc1' }).backend, 'webcodecs');
  const h = chooseBackend({ webcodecs: true, videoElement: true }, { supported: false, codec: 'hvc1.1.6' }); assert.equal(h.backend, 'video-element'); assert.match(h.reason, /HEVC/); assert.equal(h.exact, false);
  assert.equal(chooseBackend({ webcodecs: false, videoElement: true }, null).backend, 'video-element'); assert.equal(chooseBackend({ webcodecs: false, videoElement: false }, null).backend, 'none');
  assert.equal(probeCaps({}).webcodecs, false);
});
done('media: VFR, seek plan, frame cache, backend choice');
