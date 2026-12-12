// @ts-check
/* Frame-exact seeking: decode from the previous keyframe forward. samples = [{ pts, key }] in decode order sorted by pts for simple GOPs. */
export function planSeek(samples, target) {
  if (target < 0 || target >= samples.length) return null;
  let k = target; while (k > 0 && !samples[k].key) k--;
  return { startIdx: k, targetIdx: target, decodeCount: target - k + 1 };
}
/** Cheapest plan for moving forward from `current` (already decoded) to `target`. */
export function planAdvance(samples, current, target) {
  if (current >= 0 && target > current) { const fresh = planSeek(samples, target); if (fresh && fresh.startIdx <= current) return { startIdx: current + 1, targetIdx: target, decodeCount: target - current, continued: true }; }
  const p = planSeek(samples, target); return p && { ...p, continued: false };
}
