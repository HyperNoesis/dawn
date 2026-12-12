import { test, done, assert } from './_t.js';
import { TICKS_PER_SECOND as TPS, toFps, frameToTicks, ticksToFrame, ticksToFrameF, snapToFrame, formatTimecode, parseTimecode, supportsDropFrame, secToTicks } from '../../core/time/ticks.js';

const F30 = toFps(30), F2997 = toFps(29.97), F24 = toFps(24), F2398 = toFps(23.976), F5994 = toFps(59.94), F25 = toFps(25);

test('toFps snaps NTSC rates to exact rationals', () => {
  assert.deepEqual(F2997, { num: 30000, den: 1001 }); assert.deepEqual(F2398, { num: 24000, den: 1001 });
  assert.deepEqual(F5994, { num: 60000, den: 1001 }); assert.deepEqual(toFps(30), { num: 30, den: 1 }); assert.deepEqual(toFps('x'), { num: 30, den: 1 });
});
test('frame boundaries are whole ticks for every common rate', () => {
  for (const f of [F24, F25, F30, toFps(48), toFps(50), toFps(60), F2997, F2398, F5994]) {
    for (const fr of [0, 1, 7, 1000, 107892]) { const t = frameToTicks(fr, f); assert.ok(Number.isInteger(t)); assert.equal(ticksToFrame(t, f), fr); }
    assert.equal((TPS * f.den) % f.num, 0, `ticks per frame is integral at ${f.num}/${f.den}`);
  }
});
test('no drift: 29.97 frames land on exact whole ticks (8008 per frame)', () => {
  assert.equal(frameToTicks(1, F2997), 8008); assert.equal(frameToTicks(107892, F2997), 107892 * 8008);
  assert.ok(Math.abs(frameToTicks(107892, F2997) / TPS - 3600) < 0.01); // drop-frame hour is within 4 ms of the wall clock
});
test('snapToFrame and fractional frames', () => {
  assert.equal(snapToFrame(frameToTicks(10, F30) + 3, F30), frameToTicks(10, F30));
  assert.ok(Math.abs(ticksToFrameF(frameToTicks(12, F30) + 4000, F30) - 12.5) < 1e-9); // 4000 ticks = half of an 8000 tick frame
});
test('non-drop timecode', () => {
  assert.equal(formatTimecode(0, F30), '00:00:00:00');
  assert.equal(formatTimecode(secToTicks(61.5), F30), '00:01:01:15');
  assert.equal(formatTimecode(secToTicks(3661), F25), '01:01:01:00');
});
test('drop-frame: skips :00 and :01 each minute except every tenth', () => {
  assert.ok(supportsDropFrame(F2997) && !supportsDropFrame(F30) && !supportsDropFrame(F2398));
  const f = (n) => formatTimecode(frameToTicks(n, F2997), F2997, { dropFrame: true });
  assert.equal(f(1799), '00:00:59;29'); assert.equal(f(1800), '00:01:00;02'); // frames 00 and 01 dropped
  assert.equal(f(17981), '00:09:59;29'); assert.equal(f(17982), '00:10:00;00'); // 10th minute keeps them
  assert.equal(f(107892), '01:00:00;00'); // drop-frame TC matches wall clock at 1 hour
});
test('parse inverts format (non-drop, drop, sub-frame)', () => {
  for (const [f, df] of [[F30, false], [F25, false], [F2997, true], [F2997, false], [F5994, true]]) {
    for (const fr of [0, 1, 29, 30, 1799, 1800, 1801, 17982, 107892, 215784]) {
      const t = frameToTicks(fr, f), s = formatTimecode(t, f, { dropFrame: df });
      assert.equal(parseTimecode(s, f), t, `${s} @ ${f.num}/${f.den} df=${df}`);
    }
  }
  const t = frameToTicks(12, F30) + 4000; const s = formatTimecode(t, F30, { subframes: true });
  assert.equal(s, '00:00:00:12.50'); assert.equal(parseTimecode(s, F30), t);
});
test('parse rejects invalid timecode', () => {
  assert.equal(parseTimecode('nope', F30), null); assert.equal(parseTimecode('00:00:00:30', F30), null);
  assert.equal(parseTimecode('00:60:00:00', F30), null); assert.equal(parseTimecode('00:01:00;00', F2997), null); // dropped number
  assert.equal(parseTimecode('00:00:00;00', F30), null); // DF on a non-DF rate
});
test('negative times', () => { const t = -frameToTicks(45, F30); assert.equal(formatTimecode(t, F30), '-00:00:01:15'); assert.equal(parseTimecode('-00:00:01:15', F30), t); });
done();
