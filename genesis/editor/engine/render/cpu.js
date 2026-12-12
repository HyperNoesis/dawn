// @ts-check
/* Reference CPU compositor on RGBA8 buffers. It is the golden-frame oracle for the WebGL2/WebGPU backends and the last-resort renderer.
 * Layers: { kind:'solid', color:[r,g,b], x,y,w,h (px), opacity, effects:[{pluginId, params}] }  (x,y = top-left) */
export const newFrame = (w, h, fill = [0, 0, 0, 255]) => { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) data.set(fill, i * 4); return { w, h, data }; };
function rgbSplit(src, amount) {
  const s = Math.round(amount * 0.02 * src.w), out = { w: src.w, h: src.h, data: new Uint8ClampedArray(src.data) };
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const i = (y * src.w + x) * 4, cx = (v) => Math.min(src.w - 1, Math.max(0, v));
    out.data[i] = src.data[(y * src.w + cx(x + s)) * 4]; out.data[i + 2] = src.data[(y * src.w + cx(x - s)) * 4 + 2];
  }
  return out;
}
const FX = { 'fx.rgb-split': (f, p) => rgbSplit(f, p.amount) };
export function composite(w, h, layers, bg = [0, 0, 0, 255]) {
  let dst = newFrame(w, h, bg);
  for (const L of layers) {
    let lay = newFrame(w, h, [0, 0, 0, 0]);
    for (let y = Math.max(0, L.y | 0); y < Math.min(h, (L.y | 0) + L.h); y++) for (let x = Math.max(0, L.x | 0); x < Math.min(w, (L.x | 0) + L.w); x++) lay.data.set([...L.color, 255], (y * w + x) * 4);
    for (const e of L.effects || []) { const fx = FX[e.pluginId]; if (!fx) throw new Error('no CPU path for ' + e.pluginId); lay = fx(lay, e.params); }
    const op = L.opacity === undefined ? 1 : L.opacity;
    for (let i = 0; i < w * h; i++) { const a = (lay.data[i * 4 + 3] / 255) * op; if (!a) continue; for (let c = 0; c < 3; c++) dst.data[i * 4 + c] = lay.data[i * 4 + c] * a + dst.data[i * 4 + c] * (1 - a); }
  }
  return dst;
}
/** Golden-frame compare: max channel error and share of pixels beyond `tol`. */
export function diffFrames(a, b, tol = 2) {
  if (a.w !== b.w || a.h !== b.h) return { maxErr: 255, badShare: 1 };
  let max = 0, bad = 0; for (let i = 0; i < a.data.length; i += 4) { let m = 0; for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(a.data[i + c] - b.data[i + c])); max = Math.max(max, m); if (m > tol) bad++; }
  return { maxErr: max, badShare: bad / (a.w * a.h) };
}
