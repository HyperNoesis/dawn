// @ts-check
/* Animatable values: number | { keys: [{ t, value, ease:[x1,y1,x2,y2] }] }  (t = ticks from the item's start).
 * One evaluator for preview and export (Part 5). Pure. */

/** CSS-style cubic-bezier easing: x (0..1) -> y. Newton with bisection fallback. */
export function bezier(x1, y1, x2, y2, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  if (x1 === y1 && x2 === y2) return x;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t, sy = (t) => ((ay * t + by) * t + cy) * t, dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  let t = x;
  for (let i = 0; i < 8; i++) { const e = sx(t) - x; if (Math.abs(e) < 1e-7) return sy(t); const d = dx(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
  let lo = 0, hi = 1; t = x;
  for (let i = 0; i < 40; i++) { const e = sx(t); if (Math.abs(e - x) < 1e-7) break; if (e < x) lo = t; else hi = t; t = (lo + hi) / 2; }
  return sy(t);
}

export const isAnimated = (a) => !!a && typeof a === 'object' && Array.isArray(a.keys);

/** Value of an Animatable at tick t (clamped to first/last key). */
export function evaluate(a, t) {
  if (!isAnimated(a)) return a;
  const k = a.keys; if (!k.length) return 0;
  if (t <= k[0].t) return k[0].value;
  const last = k[k.length - 1]; if (t >= last.t) return last.value;
  let i = 1; while (k[i].t < t) i++;
  const p = k[i - 1], n = k[i], span = n.t - p.t;
  if (span <= 0) return n.value;
  const e = p.ease || [0, 0, 1, 1];
  return p.value + (n.value - p.value) * bezier(e[0], e[1], e[2], e[3], (t - p.t) / span);
}

/** Split an Animatable at item-relative tick `at`. Left keeps [0..at], right is re-based so its t=0 is `at`.
 *  The boundary value is exact; the easing of the segment that was cut is approximated by the same curve. */
export function split(a, at) {
  if (!isAnimated(a)) return [a, a];
  const v = evaluate(a, at), keys = a.keys;
  const before = keys.filter((k) => k.t < at), after = keys.filter((k) => k.t > at);
  const segEase = (keys.filter((k) => k.t <= at).pop() || keys[0] || {}).ease || [0, 0, 1, 1];
  const onKey = keys.find((k) => k.t === at);
  const left = before.map((k) => ({ ...k })).concat([{ t: at, value: v, ease: onKey ? onKey.ease : segEase }]);
  const right = [{ t: 0, value: v, ease: onKey ? onKey.ease : segEase }].concat(after.map((k) => ({ ...k, t: k.t - at })));
  return [{ keys: left }, { keys: right }];
}

/** Keep only [a..b] of an Animatable, re-based to a. */
export function window(an, a, b) {
  if (!isAnimated(an)) return an;
  const right = a > 0 ? split(an, a)[1] : an;
  return b - a < Infinity ? split(right, b - a)[0] : right;
}

/** Shift every key by dt ticks (used when a clip is extended on its left edge). */
export function shift(a, dt) { return isAnimated(a) ? { keys: a.keys.map((k) => ({ ...k, t: k.t + dt })) } : a; }
