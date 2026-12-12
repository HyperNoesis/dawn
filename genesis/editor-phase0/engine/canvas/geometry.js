// @ts-check
/* Where a layer is on the canvas: the same maths the compositors use (see cpu.js / gl2.js). Pure.
 * Layer box = source size fitted into the canvas (contain, or cover), then scaled, rotated clockwise about its centre, moved. */
/** Size of the visible part of a source after cropping (fractions l,t,r,b removed from each side). */
export function croppedSize(size, crop) { return crop ? { w: size.w * (1 - (crop.l || 0) - (crop.r || 0)), h: size.h * (1 - (crop.t || 0) - (crop.b || 0)) } : size; }
export function fitRect(canvas, size, fit = 'contain') { const k = (fit === 'cover' ? Math.max : Math.min)(canvas.w / size.w, canvas.h / size.h); return { w: size.w * k, h: size.h * k }; }

/** Four corners (clockwise from top-left) of a layer in canvas pixels, y down. */
export function layerCorners(canvas, layer, size) {
  const r = fitRect(canvas, croppedSize(size, layer.crop), layer.fit), t = layer.transform, th = (t.rotation * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  const cx = canvas.w / 2 + t.x * canvas.w, cy = canvas.h / 2 + t.y * canvas.h, hw = (r.w * t.scaleX) / 2, hh = (r.h * t.scaleY) / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [cx + c * x - s * y, cy + s * x + c * y]);
}
export function aabb(points) { const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]); const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys); return { l, r, t, b, cx: (l + r) / 2, cy: (t + b) / 2, w: r - l, h: b - t }; }

/** Is canvas point (x,y) inside the layer's (rotated) box? */
export function hitLayer(canvas, layer, size, x, y) {
  const r = fitRect(canvas, croppedSize(size, layer.crop), layer.fit), t = layer.transform, th = (t.rotation * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  const dx = x - (canvas.w / 2 + t.x * canvas.w), dy = y - (canvas.h / 2 + t.y * canvas.h);
  const lx = (c * dx + s * dy) / t.scaleX, ly = (-s * dx + c * dy) / t.scaleY;
  return Math.abs(lx) <= r.w / 2 && Math.abs(ly) <= r.h / 2;
}
/** Topmost layer under the pointer (layers are bottom -> top). Skips layers listed in `skip` and any without a size. */
export function pickLayer(desc, sizes, x, y, skip = []) {
  for (let i = desc.layers.length - 1; i >= 0; i--) { const L = desc.layers[i]; if (skip.includes(L.itemId) || L.adjustment) continue; const sz = sizes[L.itemId]; if (sz && hitLayer(desc.canvas, L, sz, x, y)) return L.itemId; }
  return null;
}
