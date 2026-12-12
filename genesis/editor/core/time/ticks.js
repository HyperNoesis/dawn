/**
 * Integer time. One second = 240000 ticks, so every common frame rate has a whole number
 * of ticks per frame (24, 25, 30, 50, 60 and the NTSC 24000/1001, 30000/1001, 60000/1001 family).
 * Pure: no DOM, no browser APIs.
 */
export const TICKS_PER_SEC = 240000;

/** @typedef {{num:number, den:number}} Rational */

/** Seconds (float) to integer ticks. */
export const secToTicks = (s) => Math.round(Number(s) * TICKS_PER_SEC);
/** Integer ticks to seconds (float). */
export const ticksToSec = (t) => t / TICKS_PER_SEC;

const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const NTSC = [[24000, 1001], [30000, 1001], [60000, 1001], [120000, 1001], [48000, 1001]];

/** A float frame rate (as the v2 editor stores it) to an exact rational. */
export function fpsToRational(f) {
  f = Number(f);
  if (!Number.isFinite(f) || f <= 0) return { num: 30, den: 1 };
  for (const [n, d] of NTSC) if (Math.abs(f - n / d) < 0.005) return { num: n, den: d };
  if (Number.isInteger(f)) return { num: f, den: 1 };
  const n = Math.round(f * 1000), g = gcd(n, 1000);
  return { num: n / g, den: 1000 / g };
}
export const rationalToFps = (r) => r.num / r.den;

/** Ticks in one frame at this rate. Whole for every standard rate. */
export const ticksPerFrame = (fps) => (TICKS_PER_SEC * fps.den) / fps.num;
/** Frame number (may be fractional) to ticks. */
export const frameToTicks = (n, fps) => Math.round(n * ticksPerFrame(fps));
/** Ticks to the frame that is showing at that moment (floor). */
export const ticksToFrame = (t, fps) => Math.floor(t / ticksPerFrame(fps) + 1e-9);
/** Snap ticks to the nearest frame boundary. */
export const snapToFrame = (t, fps) => frameToTicks(Math.round(t / ticksPerFrame(fps)), fps);
/** True when `fps` divides a second of ticks into a whole number per frame. */
export const isWholeFrame = (fps) => Number.isInteger(ticksPerFrame(fps));
