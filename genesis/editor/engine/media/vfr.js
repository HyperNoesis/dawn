// @ts-check
/* F055 variable-frame-rate handling. Pure: works on sample timestamps (microseconds) from any demuxer. */
import { fpsToRational as toFps, TICKS_PER_SEC as TPS } from '../../core/time/ticks.js';

/** @returns {{count:number, isVfr:boolean, avgFps:number, nominal:{num:number,den:number}, minDelta:number, maxDelta:number}} */
export function analyzeTimestamps(ptsUs) {
  const p = [...ptsUs].sort((a, b) => a - b);
  if (p.length < 2) return { count: p.length, isVfr: false, avgFps: 0, nominal: toFps(30), minDelta: 0, maxDelta: 0 };
  const d = []; for (let i = 1; i < p.length; i++) d.push(p[i] - p[i - 1]);
  const sorted = [...d].sort((a, b) => a - b), median = sorted[sorted.length >> 1];
  const minDelta = sorted[0], maxDelta = sorted[sorted.length - 1];
  const avgFps = ((p.length - 1) * 1e6) / (p[p.length - 1] - p[0]);
  const medFps = 1e6 / median;
  // VFR when a meaningful share of gaps deviates >15% from the median gap
  const off = d.filter((x) => Math.abs(x - median) > median * 0.15).length;
  const isVfr = off / d.length > 0.02;
  return { count: p.length, isVfr, avgFps, nominal: toFps(isVfr ? Math.round(avgFps * 1000) / 1000 : Math.round(medFps * 1000) / 1000), minDelta, maxDelta };
}
const usToTicks = (us) => Math.round((us * TPS) / 1e6);
/** Sorted presentation times as ticks, for frame-exact lookup. */
export const buildFrameIndex = (ptsUs) => Float64Array.from([...ptsUs].sort((a, b) => a - b).map(usToTicks));
/** Index of the frame showing at `tick` (last frame whose pts <= tick). -1 before the first frame. */
export function frameAt(index, tick) {
  let lo = 0, hi = index.length - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (index[m] <= tick) { r = m; lo = m + 1; } else hi = m - 1; }
  return r;
}
/** Conform VFR to a constant rate: for each output frame, which source sample to show (duplicates and drops fall out). */
export function conformToCfr(index, fps, outFrames) {
  const per = (TPS * fps.den) / fps.num, map = new Array(outFrames);
  for (let n = 0; n < outFrames; n++) map[n] = Math.max(0, frameAt(index, Math.round(n * per + per / 2)));
  return map;
}
