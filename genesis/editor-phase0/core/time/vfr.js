// @ts-check
/* Variable-frame-rate handling (F055). Pure. Input is the list of presentation timestamps of every video frame, in ticks.
 * Phone footage is often VFR; assuming a fixed rate drifts audio and breaks frame-exact seeking. */
import { TICKS_PER_SECOND as TPS } from './ticks.js';

/** Container timestamps -> ticks (timescale = units per second, e.g. 90000 or 600). */
export const ptsToTicks = (pts, timescale) => Math.round((pts * TPS) / timescale);

/** @param {number[]} pts presentation times in ticks (any order) */
export function buildFrameTable(pts) {
  const t = Array.from(pts).sort((a, b) => a - b);
  const deltas = []; for (let i = 1; i < t.length; i++) deltas.push(t[i] - t[i - 1]);
  const sorted = deltas.slice().sort((a, b) => a - b), median = sorted.length ? sorted[sorted.length >> 1] : 0;
  const min = sorted[0] || 0, max = sorted[sorted.length - 1] || 0;
  // frames whose gap differs from the median by more than 20% count as irregular
  const irregular = deltas.filter((d) => Math.abs(d - median) > median * 0.2).length;
  const span = t.length > 1 ? t[t.length - 1] - t[0] : 0;
  return { pts: t, count: t.length, medianDelta: median, minDelta: min, maxDelta: max, irregular,
    isVfr: t.length > 2 && irregular / deltas.length > 0.02, avgFps: span > 0 ? ((t.length - 1) * TPS) / span : 0, nominalFps: median > 0 ? TPS / median : 0 };
}

/** Index of the frame shown at tick (last frame with pts <= tick; first frame before the start). */
export function frameIndexAt(table, tick) {
  const p = table.pts; let lo = 0, hi = p.length - 1;
  if (!p.length) return -1; if (tick < p[0]) return 0; if (tick >= p[hi]) return hi;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (p[mid] <= tick) lo = mid; else hi = mid - 1; }
  return lo;
}

/** Resample to a constant rate: for each output frame, which source frame to show. Reports duplicates and drops. */
export function cfrPlan(table, fps, durationTicks) {
  const n = Math.max(0, Math.floor((durationTicks * fps.num) / (fps.den * TPS) + 1e-9)), map = new Int32Array(n);
  const origin = table.pts.length ? table.pts[0] : 0; let dup = 0, last = -1, used = new Set();
  for (let i = 0; i < n; i++) { const tick = origin + Math.round((i * fps.den * TPS) / fps.num); const s = frameIndexAt(table, tick); map[i] = s; if (s === last) dup++; used.add(s); last = s; }
  return { map, outputFrames: n, duplicates: dup, dropped: Math.max(0, Math.min(table.count, n ? map[n - 1] + 1 : 0) - used.size) };
}

/** Largest A/V drift (ticks) if the file were treated as constant-rate at `fps`. */
export function driftIfCfr(table, fps) {
  const step = (TPS * fps.den) / fps.num, o = table.pts[0] || 0; let worst = 0;
  for (let i = 0; i < table.count; i++) worst = Math.max(worst, Math.abs(table.pts[i] - o - i * step));
  return Math.round(worst);
}
