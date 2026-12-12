// @ts-check
/* F141 / F142: snapping while dragging a layer on the canvas. Pure; all distances in canvas pixels
 * (callers convert from screen pixels: threshold = 6 / zoom). */
import { aabb } from './geometry.js';

/** @param moving {l,r,t,b,cx,cy} bounding box of the dragged layer AFTER the raw move
 *  @param canvas {w,h}  @param others array of bounding boxes of other layers
 *  @returns {{dx:number, dy:number, guides:{axis:'x'|'y', pos:number, kind:'centre'|'edge'|'layer'}[]}} offset to add, lines to draw */
export function snapMove(moving, canvas, others = [], threshold = 6, opt = {}) {
  const xs = [{ p: canvas.w / 2, kind: 'centre' }, { p: 0, kind: 'edge' }, { p: canvas.w, kind: 'edge' }], ys = [{ p: canvas.h / 2, kind: 'centre' }, { p: 0, kind: 'edge' }, { p: canvas.h, kind: 'edge' }];
  if (opt.layers !== false) for (const o of others) { for (const p of [o.l, o.cx, o.r]) xs.push({ p, kind: 'layer' }); for (const p of [o.t, o.cy, o.b]) ys.push({ p, kind: 'layer' }); }
  const best = (mine, cands) => { let r = null; for (const m of mine) for (const c of cands) { const d = c.p - m, a = Math.abs(d); if (a <= threshold && (!r || a < Math.abs(r.d) - 1e-9 || (Math.abs(a - Math.abs(r.d)) < 1e-9 && rank(c.kind) < rank(r.kind)))) r = { d, pos: c.p, kind: c.kind }; } return r; };
  const rank = (k) => (k === 'centre' ? 0 : k === 'edge' ? 1 : 2);
  const bx = best([moving.l, moving.cx, moving.r], xs), by = best([moving.t, moving.cy, moving.b], ys), guides = [];
  if (bx) guides.push({ axis: 'x', pos: bx.pos, kind: bx.kind }); if (by) guides.push({ axis: 'y', pos: by.pos, kind: by.kind });
  return { dx: bx ? bx.d : 0, dy: by ? by.d : 0, guides };
}
export { aabb };

const norm = (d) => { d = ((d % 360) + 360) % 360; return d > 180 ? d - 360 : d; };
/** F142: snap a rotation (degrees) to 0 / 90 / 180 / 270. `prev` = result of the previous call, gives hysteresis so the handle
 *  "sticks" then releases. `haptic` is true only on the frame the snap engages (trigger a vibration once). */
export function snapRotation(deg, prev = null, opt = {}) {
  const enter = opt.threshold ?? 4, leave = enter * 1.75, targets = opt.targets || [0, 90, 180, -90, -180], v = norm(deg);
  const near = (t, lim) => Math.abs(norm(v - t)) <= lim;
  if (prev && prev.snapped && near(prev.target, leave)) return { value: prev.target === -180 ? 180 : prev.target, snapped: true, target: prev.target, haptic: false };
  for (const t of targets) if (near(t, enter)) return { value: t === -180 ? 180 : t, snapped: true, target: t, haptic: !(prev && prev.snapped && prev.target === t) };
  return { value: v, snapped: false, target: null, haptic: false };
}
