import { test, done, assert } from './_t.js';
import { fpsToRational, frameToTicks } from '../../core/time/ticks.js';
import { formatTimecode, parseTimecode, supportsDropFrame } from '../../core/time/timecode.js';
const F30 = fpsToRational(30), F2997 = fpsToRational(29.97), F25 = fpsToRational(25), F5994 = fpsToRational(59.94);
test('non-drop', () => { assert.equal(formatTimecode(0, F30), '00:00:00:00'); assert.equal(formatTimecode(frameToTicks(1845, F30), F30), '00:01:01:15'); assert.equal(formatTimecode(frameToTicks(91525, F25), F25), '01:01:01:00'); });
test('drop-frame skips :00/:01 except every 10th minute', () => {
  assert.ok(supportsDropFrame(F2997) && !supportsDropFrame(F30));
  const f = (n) => formatTimecode(frameToTicks(n, F2997), F2997, { dropFrame: true });
  assert.equal(f(1799), '00:00:59;29'); assert.equal(f(1800), '00:01:00;02'); assert.equal(f(17981), '00:09:59;29'); assert.equal(f(17982), '00:10:00;00'); assert.equal(f(107892), '01:00:00;00');
});
test('parse inverts format', () => {
  for (const [f, df] of [[F30, false], [F25, false], [F2997, true], [F2997, false], [F5994, true]]) for (const n of [0, 1, 29, 30, 1799, 1800, 1801, 17982, 107892, 215784]) {
    const t = frameToTicks(n, f), s = formatTimecode(t, f, { dropFrame: df }); assert.equal(parseTimecode(s, f), t, s);
  }
});
test('fractional frames survive a round trip', () => { const t = frameToTicks(12, F30) + 4000, s = formatTimecode(t, F30, { subframes: true }); assert.equal(s, '00:00:00:12.50'); assert.equal(parseTimecode(s, F30), t); });
test('invalid timecode is rejected', () => { for (const [s, f] of [['nope', F30], ['00:00:00:30', F30], ['00:60:00:00', F30], ['00:01:00;00', F2997], ['00:00:00;00', F30]]) assert.equal(parseTimecode(s, f), null, s); });
test('negative', () => { const t = -frameToTicks(45, F30); assert.equal(formatTimecode(t, F30), '-00:00:01:15'); assert.equal(parseTimecode('-00:00:01:15', F30), t); });
done('timecode (F133)');
