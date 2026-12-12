/**
 * J K L shuttle (F117). Pure state machine so Node can test it.
 * rate is in times normal speed: negative = backwards, 0 = stopped.
 *   L  forward, each press doubles 1 > 2 > 4 > 8 (from stopped or backwards it starts at 1)
 *   J  backwards, same ladder
 *   K  stop
 *   K held with L or J: slow motion at half speed in that direction
 */
export const SHUTTLE_STEPS = [1, 2, 4, 8];
export function shuttleRate(rate, key, kHeld = false) {
  if (key === 'k') return 0;
  const dir = key === 'l' ? 1 : key === 'j' ? -1 : 0;
  if (!dir) return rate;
  if (kHeld) return dir * 0.5;
  if (Math.sign(rate) !== dir) return dir;                           // reverse direction or start from stopped
  const i = SHUTTLE_STEPS.indexOf(Math.abs(rate));
  return dir * SHUTTLE_STEPS[Math.min(SHUTTLE_STEPS.length - 1, i < 0 ? 0 : i + 1)];
}
/** Move the playhead for `dtMs` of wall time at `rate`. Stops at 0 and at `end`. */
export function shuttleAdvance(t, rate, dtMs, end, ticksPerSec = 240000) {
  const next = t + Math.round(rate * (dtMs / 1000) * ticksPerSec);
  if (next <= 0) return { t: 0, rate: 0 };
  if (next >= end) return { t: end, rate: 0 };
  return { t: next, rate };
}
