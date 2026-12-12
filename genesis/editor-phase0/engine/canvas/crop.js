// @ts-check
/* F175: crop handles. Editing happens on the UNCROPPED picture shown in a view rectangle (the layer with crop set to zero),
 * as in mobile editors. Crop = fractions removed from each side of the source: {l,t,r,b}. Everything is pure.
 * viewRect = {x,y,w,h} in screen/canvas px where the full source is drawn; size = {w,h} source pixels (for aspect lock). */
export const HANDLES = ['tl', 't', 'tr', 'r', 'br', 'b', 'bl', 'l'];
export const ZERO = Object.freeze({ l: 0, t: 0, r: 0, b: 0 });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function boxOf(crop) { return { x0: crop.l, y0: crop.t, x1: 1 - crop.r, y1: 1 - crop.b }; }
/** Handle positions in view px. */
export function handlePoints(crop, view) {
  const { x0, y0, x1, y1 } = boxOf(crop), X = (u) => view.x + u * view.w, Y = (v) => view.y + v * view.h, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  return { tl: [X(x0), Y(y0)], t: [X(mx), Y(y0)], tr: [X(x1), Y(y0)], r: [X(x1), Y(my)], br: [X(x1), Y(y1)], b: [X(mx), Y(y1)], bl: [X(x0), Y(y1)], l: [X(x0), Y(my)] };
}
/** Which handle (or 'body') is under the pointer. Corners win over edges; touch radius in px; shrinks if the box is tiny so handles never overlap. */
export function hitHandle(crop, view, px, py, touch = 24) {
  const pts = handlePoints(crop, view), { x0, y0, x1, y1 } = boxOf(crop), bw = (x1 - x0) * view.w, bh = (y1 - y0) * view.h;
  const r = Math.min(touch, Math.max(8, Math.min(bw, bh) / 3));
  for (const h of ['tl', 'tr', 'br', 'bl', 't', 'r', 'b', 'l']) { const [x, y] = pts[h]; if (Math.hypot(px - x, py - y) <= r) return h; }
  const X0 = view.x + x0 * view.w, X1 = view.x + x1 * view.w, Y0 = view.y + y0 * view.h, Y1 = view.y + y1 * view.h;
  return px >= X0 && px <= X1 && py >= Y0 && py <= Y1 ? 'body' : null;
}
/** Drag: (dx,dy) is the pointer movement since the gesture began, in view px; startCrop is the crop at gesture start.
 *  opt: { size:{w,h}, lockAspect:boolean, min:0.05, snap:0.012 (fraction; snaps edges to the picture edge) } */
export function dragCrop(startCrop, handle, dx, dy, view, opt = {}) {
  const min = opt.min ?? 0.05, snap = opt.snap ?? 0.012, fx = dx / view.w, fy = dy / view.h;
  let { x0, y0, x1, y1 } = boxOf(startCrop); const W = x1 - x0, H = y1 - y0;
  if (handle === 'body') {
    let nx = clamp(x0 + fx, 0, 1 - W), ny = clamp(y0 + fy, 0, 1 - H);
    if (Math.abs(nx) < snap) nx = 0; if (Math.abs(1 - W - nx) < snap) nx = 1 - W; if (Math.abs(ny) < snap) ny = 0; if (Math.abs(1 - H - ny) < snap) ny = 1 - H;
    x0 = nx; x1 = nx + W; y0 = ny; y1 = ny + H;
  } else {
    const hasL = handle.includes('l'), hasR = handle.includes('r'), hasT = handle.includes('t'), hasB = handle.includes('b'), corner = handle.length === 2;
    if (hasL) x0 = clamp(x0 + fx, 0, x1 - min); if (hasR) x1 = clamp(x1 + fx, x0 + min, 1);
    if (hasT) y0 = clamp(y0 + fy, 0, y1 - min); if (hasB) y1 = clamp(y1 + fy, y0 + min, 1);
    if (opt.lockAspect && opt.size) {
      const asp = (W * opt.size.w) / (H * opt.size.h); // keep the ratio the box had at the start, in source pixels
      const ax = hasL ? x1 : x0, ay = hasT ? y1 : y0; // the anchored corner / edge
      if (corner) {
        let w = x1 - x0, h = y1 - y0; if ((w * opt.size.w) / (h * opt.size.h) > asp) w = (h * opt.size.h * asp) / opt.size.w; else h = (w * opt.size.w) / (asp * opt.size.h);
        const maxW = hasL ? ax : 1 - ax, maxH = hasT ? ay : 1 - ay, k = Math.min(1, maxW / w, maxH / h); w *= k; h *= k;
        if (hasL) { x1 = ax; x0 = ax - w; } else { x0 = ax; x1 = ax + w; } if (hasT) { y1 = ay; y0 = ay - h; } else { y0 = ay; y1 = ay + h; }
      } else { // edge handle: the opposite axis grows about the box centre
        const horizontal = hasL || hasR; let w = x1 - x0, h = y1 - y0;
        if (horizontal) { h = (w * opt.size.w) / (asp * opt.size.h); const cy = (startCrop.t + 1 - startCrop.b) / 2; h = Math.min(h, 2 * Math.min(cy, 1 - cy)); w = (h * opt.size.h * asp) / opt.size.w; if (hasL) x0 = x1 - w; else x1 = x0 + w; y0 = cy - h / 2; y1 = cy + h / 2; }
        else { w = (h * opt.size.h * asp) / opt.size.w; const cx = (startCrop.l + 1 - startCrop.r) / 2; w = Math.min(w, 2 * Math.min(cx, 1 - cx)); h = (w * opt.size.w) / (asp * opt.size.h); if (hasT) y0 = y1 - h; else y1 = y0 + h; x0 = cx - w / 2; x1 = cx + w / 2; }
      }
    } else { if (Math.abs(x0) < snap) x0 = 0; if (Math.abs(1 - x1) < snap) x1 = 1; if (Math.abs(y0) < snap) y0 = 0; if (Math.abs(1 - y1) < snap) y1 = 1; }
  }
  if (x1 - x0 < min - 1e-9 || y1 - y0 < min - 1e-9) return { ...startCrop }; // a lock that would squash the box below the minimum: ignore this step
  const r6 = (v) => Math.round(v * 1e6) / 1e6, out = { l: r6(clamp(x0, 0, 1)), t: r6(clamp(y0, 0, 1)), r: r6(clamp(1 - x1, 0, 1)), b: r6(clamp(1 - y1, 0, 1)) };
  return out;
}
/** The layer as drawn while its crop is being edited (full picture). */
export const uncropped = (layer) => ({ ...layer, crop: { ...ZERO } });
