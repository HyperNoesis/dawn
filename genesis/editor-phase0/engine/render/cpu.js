// @ts-check
/* CPU reference compositor. It defines what a frame MUST look like; the GPU compositors are tested against it ("golden frames").
 * Sources: {kind:'solid', color:[r,g,b,a 0..1], w, h} or {kind:'rgba', w, h, data:Uint8ClampedArray}. Colour effects: fx.adjust. */
const clamp01 = (v) => Math.min(1, Math.max(0, v));
export function layerRect(canvas, src, fit = 'contain') { const k = (fit === 'cover' ? Math.max : Math.min)(canvas.w / src.w, canvas.h / src.h); return { w: src.w * k, h: src.h * k }; }

function sample(src, u, v) {
  if (src.kind === 'solid') return src.color;
  const x = u * src.w - 0.5, y = v * src.h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, out = [0, 0, 0, 0];
  const px = (ix, iy) => { ix = Math.min(src.w - 1, Math.max(0, ix)); iy = Math.min(src.h - 1, Math.max(0, iy)); const o = (iy * src.w + ix) * 4; return [src.data[o] / 255, src.data[o + 1] / 255, src.data[o + 2] / 255, src.data[o + 3] / 255]; };
  const a = px(x0, y0), b = px(x0 + 1, y0), c = px(x0, y0 + 1), d = px(x0 + 1, y0 + 1);
  for (let i = 0; i < 4; i++) out[i] = (a[i] * (1 - fx) + b[i] * fx) * (1 - fy) + (c[i] * (1 - fx) + d[i] * fx) * fy;
  return out;
}
export function applyAdjust(c, p) {
  let r = c[0] + p.brightness, g = c[1] + p.brightness, b = c[2] + p.brightness;
  r = (r - 0.5) * p.contrast + 0.5; g = (g - 0.5) * p.contrast + 0.5; b = (b - 0.5) * p.contrast + 0.5;
  const l = r * 0.2126 + g * 0.7152 + b * 0.0722; r = l + (r - l) * p.saturation; g = l + (g - l) * p.saturation; b = l + (b - l) * p.saturation;
  return [clamp01(r), clamp01(g), clamp01(b), c[3]];
}
/** fx.blur: same 24-tap golden-angle disc as plugins/effects/blur/blur.glsl */
function applyBlur(c, p, S, u, v, rect) {
  if (p.radius <= 0) return c; const acc = c.slice(), asp = rect.w / rect.h;
  for (let i = 1; i <= 24; i++) { const f = i / 24, a = i * 2.39996323, s = S(u + Math.cos(a) * Math.sqrt(f) * p.radius, v + Math.sin(a) * asp * Math.sqrt(f) * p.radius); for (let k = 0; k < 4; k++) acc[k] += s[k]; }
  return acc.map((x) => x / 25);
}
const BLEND = { 'source-over': (d, s) => s, multiply: (d, s) => d * s, screen: (d, s) => 1 - (1 - d) * (1 - s) };

/** @returns {Uint8ClampedArray} RGBA, top row first */
export function renderCPU(desc, sources, fxParams = {}) {
  const { w, h } = desc.canvas, out = new Uint8ClampedArray(w * h * 4), bg = (desc.background && desc.background.rgb) || [0, 0, 0];
  const buf = new Float32Array(w * h * 3); for (let i = 0; i < w * h; i++) { buf[i * 3] = bg[0]; buf[i * 3 + 1] = bg[1]; buf[i * 3 + 2] = bg[2]; }
  for (const L of desc.layers) {
    const src = sources[L.source.assetId], cr = L.crop || { l: 0, t: 0, r: 0, b: 0 }, kw = 1 - cr.l - cr.r, kh = 1 - cr.t - cr.b, st = L.style || { radius: 0, borderWidth: 0, borderColor: [1, 1, 1] }, shaped = st.radius > 0 || st.borderWidth > 0,
      rect = layerRect(desc.canvas, { w: src.w * kw, h: src.h * kh }, L.fit), S = (uu, vv) => sample(src, cr.l + uu * kw, cr.t + vv * kh), t = L.transform, th = (t.rotation * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th);
    const cx = w / 2 + t.x * w, cy = h / 2 + t.y * h, blend = BLEND[L.blend] || BLEND['source-over'];
    const fx = (L.effects || []).filter((e) => e.pluginId === 'fx.adjust' || e.pluginId === 'fx.blur');
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const dx = i + 0.5 - cx, dy = j + 0.5 - cy, lx = (cs * dx + sn * dy) / t.scaleX, ly = (-sn * dx + cs * dy) / t.scaleY, u = lx / rect.w + 0.5, v = ly / rect.h + 0.5;
      let cover = 1, bmix = 0;
      if (shaped) {
        const msc = (Math.abs(t.scaleX) + Math.abs(t.scaleY)) / 2, hx = rect.w / 2, hy = rect.h / 2, rad = st.radius * Math.min(hx, hy), qx = Math.abs(lx) - (hx - rad), qy = Math.abs(ly) - (hy - rad);
        const sd = (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad) * msc;
        cover = clamp01(0.5 - sd); if (cover <= 0) continue;
        const inner = clamp01(0.5 - (sd + st.borderWidth)); bmix = st.borderWidth > 0 ? (cover - inner) / Math.max(cover, 1e-4) : 0;
      } else if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const uc = shaped ? Math.min(1, Math.max(0, u)) : u, vc = shaped ? Math.min(1, Math.max(0, v)) : v;
      let c = S(uc, vc); for (const e of fx) c = e.pluginId === 'fx.blur' ? applyBlur(c, e.params, S, uc, vc, rect) : applyAdjust(c, fxParams[L.itemId + ':' + e.pluginId] || e.params);
      if (bmix > 0) c = [c[0] + (st.borderColor[0] - c[0]) * bmix, c[1] + (st.borderColor[1] - c[1]) * bmix, c[2] + (st.borderColor[2] - c[2]) * bmix, c[3]];
      const a = c[3] * L.opacity * cover, o = (j * w + i) * 3;
      for (let k = 0; k < 3; k++) buf[o + k] = buf[o + k] * (1 - a) + blend(buf[o + k], c[k]) * a;
    }
  }
  for (let i = 0; i < w * h; i++) { out[i * 4] = buf[i * 3] * 255 + 0.5; out[i * 4 + 1] = buf[i * 3 + 1] * 255 + 0.5; out[i * 4 + 2] = buf[i * 3 + 2] * 255 + 0.5; out[i * 4 + 3] = 255; }
  return out;
}
