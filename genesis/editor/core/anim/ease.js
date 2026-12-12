/** Easing curves. Names and maths match js/ed/model.js (v2) so migrated keyframes play the same. */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);

export function parseBezier(name) {
  if (Array.isArray(name)) return name.length === 4 && name.every(Number.isFinite) ? name : null;
  if (typeof name !== 'string' || name.slice(0, 3) !== 'bz:') return null;
  const v = name.slice(3).split(',').map(Number);
  return v.length === 4 && v.every(Number.isFinite) ? [clamp(v[0], 0, 1), clamp(v[1], -0.5, 1.5), clamp(v[2], 0, 1), clamp(v[3], -0.5, 1.5)] : null;
}

export function bezier(x1, y1, x2, y2, t) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  let u = t;
  for (let i = 0; i < 6; i++) { const x = ((ax * u + bx) * u + cx) * u - t, d = (3 * ax * u + 2 * bx) * u + cx; if (Math.abs(x) < 1e-6 || Math.abs(d) < 1e-6) break; u -= x / d; }
  if (u < 0 || u > 1) { let lo = 0, hi = 1; u = t; for (let i = 0; i < 30; i++) { const x = ((ax * u + bx) * u + cx) * u; if (x < t) lo = u; else hi = u; u = (lo + hi) / 2; } }
  return ((ay * u + by) * u + cy) * u;
}

/** @param {string|number[]|undefined} name  preset name, 'bz:x1,y1,x2,y2', or [x1,y1,x2,y2] */
export function easeFn(name, t) {
  t = clamp(t, 0, 1);
  const bz = parseBezier(name); if (bz) return bezier(bz[0], bz[1], bz[2], bz[3], t);
  switch (name) {
    case 'linear': return t;
    case 'in': return t * t * t;
    case 'out': return 1 - Math.pow(1 - t, 3);
    case 'inout': return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case 'back': { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
    case 'bounce': { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) { t -= 1.5 / d; return n * t * t + 0.75; } if (t < 2.5 / d) { t -= 2.25 / d; return n * t * t + 0.9375; } t -= 2.625 / d; return n * t * t + 0.984375; }
    case 'hold': return t >= 1 ? 1 : 0;
    default: return smooth(t);
  }
}
