// @ts-check
/* F133 fractional-frame-accurate timecode. Pure. Builds on ticks.js (fps is a {num,den} rational). */
import { TICKS_PER_SEC, ticksPerFrame } from './ticks.js';
const nominal = (fps) => Math.round(fps.num / fps.den);
export const supportsDropFrame = (fps) => fps.den === 1001 && nominal(fps) % 30 === 0;
const dropCount = (fps) => (nominal(fps) / 30) * 2;
const framesF = (t, fps) => t / ticksPerFrame(fps);
function toDisplayFrame(frame, fps) {
  const N = nominal(fps), d = dropCount(fps), per10 = N * 600 - d * 9, perMin = N * 60 - d;
  const D = Math.floor(frame / per10), M = frame % per10;
  return frame + d * 9 * D + (M > d ? d * Math.floor((M - d) / perMin) : 0);
}
const p2 = (n) => String(n).padStart(2, '0');
/** HH:MM:SS:FF, ';' before FF for drop-frame. opts.subframes appends .NN (hundredths of a frame). */
export function formatTimecode(ticks, fps, opts = {}) {
  const neg = ticks < 0, exact = framesF(Math.abs(ticks), fps), frame = Math.floor(exact + 1e-9), sub = Math.max(0, exact - frame);
  const df = !!opts.dropFrame && supportsDropFrame(fps), N = nominal(fps), disp = df ? toDisplayFrame(frame, fps) : frame;
  let out = `${p2(Math.floor(disp / (N * 3600)))}:${p2(Math.floor(disp / (N * 60)) % 60)}:${p2(Math.floor(disp / N) % 60)}${df ? ';' : ':'}${p2(disp % N)}`;
  if (opts.subframes) out += '.' + String(Math.min(99, Math.round(sub * 100))).padStart(2, '0');
  return (neg ? '-' : '') + out;
}
/** Inverse of formatTimecode. Null when the text is not a real timecode at this rate. */
export function parseTimecode(str, fps) {
  const m = /^(-)?(\d+):(\d{1,2}):(\d{1,2})([:;])(\d{1,3})(?:\.(\d+))?$/.exec(String(str).trim());
  if (!m) return null;
  const h = +m[2], mi = +m[3], s = +m[4], df = m[5] === ';', ff = +m[6], N = nominal(fps);
  if (mi > 59 || s > 59 || ff >= N) return null;
  let frames = ((h * 60 + mi) * 60 + s) * N + ff;
  if (df) {
    if (!supportsDropFrame(fps)) return null;
    const d = dropCount(fps); if (s === 0 && ff < d && mi % 10 !== 0) return null;
    const tm = h * 60 + mi; frames -= d * (tm - Math.floor(tm / 10));
  }
  const t = Math.round((frames + (m[7] ? Number('0.' + m[7]) : 0)) * ticksPerFrame(fps));
  return m[1] ? -t : t;
}
export { TICKS_PER_SEC };
