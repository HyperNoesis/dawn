// @ts-check
/* Integer-tick time (240000 per second) and frame/timecode maths. Pure, no DOM.
 * 240000 divides evenly by 24, 25, 30, 48, 50, 60 and by the 1001-based NTSC rates,
 * so frame boundaries are whole ticks for every common frame rate. */

export const TICKS_PER_SECOND = 240000;

/** @typedef {{num:number, den:number}} Fps */

const NTSC = [[24000, 1001, 23.976], [30000, 1001, 29.97], [60000, 1001, 59.94], [120000, 1001, 119.88]];

/** Normalise a number or {num,den} into an exact rational frame rate. */
export function toFps(v) {
  if (v && typeof v === 'object' && v.num > 0 && v.den > 0) return { num: v.num, den: v.den };
  const n = Number(v);
  if (!(n > 0) || !Number.isFinite(n)) return { num: 30, den: 1 };
  for (const [num, den, approx] of NTSC) if (Math.abs(n - approx) < 0.02) return { num, den };
  if (Number.isInteger(n)) return { num: n, den: 1 };
  return { num: Math.round(n * 1000), den: 1000 };
}
export const fpsValue = (f) => f.num / f.den;
/** Ticks in one frame (exact for common rates, fractional otherwise). */
export const ticksPerFrame = (f) => (TICKS_PER_SECOND * f.den) / f.num;

export const secToTicks = (s) => Math.round(s * TICKS_PER_SECOND);
export const ticksToSec = (t) => t / TICKS_PER_SECOND;

/** Frame index -> tick of that frame's start. */
export const frameToTicks = (frame, fps) => Math.round((frame * fps.den * TICKS_PER_SECOND) / fps.num);
/** Tick -> whole frame index containing it (floor, with a tiny epsilon so exact boundaries stay put). */
export const ticksToFrame = (t, fps) => Math.floor((t * fps.num) / (fps.den * TICKS_PER_SECOND) + 1e-9);
/** Tick -> fractional frame position (frame 12.5 = halfway through frame 12). */
export const ticksToFrameF = (t, fps) => (t * fps.num) / (fps.den * TICKS_PER_SECOND);
/** Snap a tick to the nearest frame boundary. */
export const snapToFrame = (t, fps) => frameToTicks(Math.round(ticksToFrameF(t, fps)), fps);

/* ---------- timecode ---------- */

const nominal = (fps) => Math.round(fpsValue(fps));
/** Drop-frame only exists for 29.97 and 59.94 (and 119.88). */
export const supportsDropFrame = (fps) => fps.den === 1001 && nominal(fps) % 30 === 0;
const dropCount = (fps) => (nominal(fps) / 30) * 2;

/** Frame count -> display frame count (adds the skipped numbers back for drop-frame). */
function frameToDisplayFrame(frame, fps) {
  const N = nominal(fps), d = dropCount(fps);
  const per10 = N * 600 - d * 9, perMin = N * 60 - d;
  const D = Math.floor(frame / per10), M = frame % per10;
  return frame + d * 9 * D + (M > d ? d * Math.floor((M - d) / perMin) : 0);
}

const p2 = (n) => String(n).padStart(2, '0');

/**
 * Format ticks as HH:MM:SS:FF (";" before FF when drop-frame).
 * opts.dropFrame: use drop-frame numbering (ignored on rates that do not support it)
 * opts.subframes: append the fractional frame, e.g. 00:00:01:12.50
 */
export function formatTimecode(ticks, fps, opts = {}) {
  const neg = ticks < 0; const t = Math.abs(ticks);
  const df = !!opts.dropFrame && supportsDropFrame(fps);
  const N = nominal(fps);
  const exact = ticksToFrameF(t, fps);
  let frame = Math.floor(exact + 1e-9);
  const sub = Math.max(0, exact - frame);
  const disp = df ? frameToDisplayFrame(frame, fps) : frame;
  const ff = disp % N, s = Math.floor(disp / N) % 60, m = Math.floor(disp / (N * 60)) % 60, h = Math.floor(disp / (N * 3600));
  let out = `${p2(h)}:${p2(m)}:${p2(s)}${df ? ';' : ':'}${p2(ff)}`;
  if (opts.subframes) out += '.' + Math.round(sub * 100).toString().padStart(2, '0').replace(/^100$/, '99');
  return (neg ? '-' : '') + out;
}

/** Parse HH:MM:SS:FF (or ;FF, or .sub fraction) back to ticks. Returns null when invalid. */
export function parseTimecode(str, fps) {
  const m = /^(-)?(\d+):(\d{1,2}):(\d{1,2})([:;])(\d{1,3})(?:\.(\d+))?$/.exec(String(str).trim());
  if (!m) return null;
  const neg = !!m[1], h = +m[2], mi = +m[3], s = +m[4], df = m[5] === ';', ff = +m[6];
  const frac = m[7] ? Number('0.' + m[7]) : 0;
  const N = nominal(fps);
  if (mi > 59 || s > 59 || ff >= N) return null;
  let frames = ((h * 60 + mi) * 60 + s) * N + ff;
  if (df) {
    if (!supportsDropFrame(fps)) return null;
    const d = dropCount(fps);
    if (s === 0 && ff < d && mi % 10 !== 0) return null; // those numbers do not exist
    const totalMin = h * 60 + mi;
    frames -= d * (totalMin - Math.floor(totalMin / 10));
  }
  const ticks = Math.round(((frames + frac) * fps.den * TICKS_PER_SECOND) / fps.num);
  return neg ? -ticks : ticks;
}
