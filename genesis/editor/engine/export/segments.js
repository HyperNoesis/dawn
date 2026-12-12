// @ts-check
/* Export planning: 2 s resumable segments, preflight, and block-wise audio so memory stays flat. Pure. */
import { TICKS_PER_SEC, ticksPerFrame } from '../../core/time/ticks.js';
export const SEGMENT_SECONDS = 2;
/** Segments aligned to whole frames; each starts on a key frame so it can be re-made alone. */
export function planSegments(totalTicks, fps, segSec = SEGMENT_SECONDS) {
  const tpf = ticksPerFrame(fps), framesTotal = Math.ceil(totalTicks / tpf - 1e-9), per = Math.max(1, Math.round((segSec * TICKS_PER_SEC) / tpf));
  const segs = []; for (let f = 0, i = 0; f < framesTotal; f += per, i++) segs.push({ index: i, startFrame: f, frames: Math.min(per, framesTotal - f) });
  return segs;
}
/** After a crash: where to restart, given the segment indices already safely written. */
export function resumePoint(segs, done) {
  const have = new Set(done); let i = 0; while (i < segs.length && have.has(segs[i].index)) i++;
  return { nextIndex: i, startFrame: i < segs.length ? segs[i].startFrame : null, complete: i >= segs.length };
}
/** Audio rendered in fixed blocks, never the whole programme at once. */
export function planAudioBlocks(totalTicks, sampleRate = 48000, blockSec = 1) {
  const total = Math.ceil((totalTicks / TICKS_PER_SEC) * sampleRate), size = Math.round(sampleRate * blockSec), out = [];
  for (let s = 0; s < total; s += size) out.push({ startSample: s, samples: Math.min(size, total - s) });
  return out;
}
/** Preflight: honest estimates and hard blockers before the user waits. */
export function preflight({ w, h, totalTicks, bitrate, codecSupported, freeBytes, background = false }) {
  const sec = totalTicks / TICKS_PER_SEC, size = Math.round((bitrate * sec) / 8 * 1.08), issues = [], notes = [];
  if (!codecSupported) issues.push('This device cannot encode the chosen format. Pick another or use server export.');
  if (freeBytes !== undefined && freeBytes < size * 1.2) issues.push('Not enough free storage for this export.');
  if (w % 2 || h % 2) issues.push('Width and height must be even numbers.');
  if (!background) notes.push('Keep this screen open until the export finishes.');
  return { ok: issues.length === 0, estimatedBytes: size, estimatedSeconds: Math.round(sec * (w * h > 2073600 ? 2 : 0.8)), issues, notes };
}
