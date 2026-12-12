/**
 * The one evaluator for Animatable values. Preview, thumbnails and export all call this.
 * Animatable = number | { keys: [{ t: ticks, value, ease? }] }   (t is local to the item, in ticks)
 */
import { easeFn } from './ease.js';

export const isAnimated = (a) => !!a && typeof a === 'object' && Array.isArray(a.keys);

/** Value at local time `t` (ticks). */
export function valueAt(a, t) {
  if (!isAnimated(a)) return a;
  const k = a.keys;
  if (!k.length) return 0;
  if (t <= k[0].t) return k[0].value;
  const last = k[k.length - 1];
  if (t >= last.t) return last.value;
  let lo = 0, hi = k.length - 1;                       // binary search for the segment
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (k[mid].t <= t) lo = mid; else hi = mid; }
  const A = k[lo], B = k[hi];
  return A.value + (B.value - A.value) * easeFn(A.ease, (t - A.t) / (B.t - A.t));
}

/** Insert or update a key at `t`. Returns a new Animatable (does not mutate). */
export function withKey(a, t, value, ease) {
  const keys = isAnimated(a) ? a.keys.map((q) => Object.assign({}, q)) : [];
  const i = keys.findIndex((q) => q.t === t);
  if (i >= 0) keys[i].value = value; else { keys.push(ease === undefined ? { t, value } : { t, value, ease }); keys.sort((p, q) => p.t - q.t); }
  return { keys };
}

/** Cut an Animatable at local time `at`. Returns [left, right]; right is re-based to start at 0. Static numbers are returned as is.
 *  Both halves keep exactly the shape the original had on their side of the cut. */
export function splitAnimatable(a, at) {
  if (!isAnimated(a)) return [a, a];
  const v = valueAt(a, at);
  const prev = [...a.keys].reverse().find((k) => k.t <= at);          // key whose easing governs the segment holding the cut
  const left = a.keys.filter((k) => k.t < at).map((k) => Object.assign({}, k));
  left.push({ t: at, value: v });
  const rest = a.keys.filter((k) => k.t > at).map((k) => Object.assign({}, k, { t: k.t - at }));
  const head = { t: 0, value: v };
  if (rest.length && prev && prev.ease !== undefined) head.ease = prev.ease;
  return [{ keys: left }, { keys: [head, ...rest] }];
}

/** Shift every key earlier by `by` ticks (used when the front of an item is trimmed). */
export function shiftAnimatable(a, by) {
  return isAnimated(a) ? { keys: a.keys.map((k) => Object.assign({}, k, { t: k.t - by })) } : a;
}
