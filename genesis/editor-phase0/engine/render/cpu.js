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
function applyBlur(c, p, src, u, v, rect) {
  if (p.radius <= 0) return c; const acc = c.slice(), asp = rect.w / rect.h;
  for (let i = 1; i <= 24; i++) { const f = i / 24, a = i * 2.39996323, s = sample(src, u + Math.cos(a) * Math.sqrt(f) * p.radius, v + Math.sin(a) * asp * Math.sqrt(f) * p.radius); for (let k = 0; k < 4; k++) acc[k] += s[k]; }
  return acc.map((x) => x / 25);
}
const BLEND = { 'source-over': (d, s) => s, multiply: (d, s) => d * s, screen: (d, s) => 1 - (1 - d) * (1 - s) };

/** @returns {Uint8ClampedArray} RGBA, top row first */
export function renderCPU(desc, sources, fxParams = {}) {
  const { w, h } = desc.canvas, out = new Uint8ClampedArray(w * h * 4), bg = (desc.background && desc.background.rgb) || [0, 0, 0];
  const buf = new Float32Array(w * h * 3); for (let i = 0; i < w * h; i++) { buf[i * 3] = bg[0]; buf[i * 3 + 1] = bg[1]; buf[i * 3 + 2] = bg[2]; }
  for (const L of desc.layers) {
    const src = sources[L.source.assetId], rect = layerRect(desc.canvas, src, L.fit), t = L.transform, th = (t.rotation * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th);
    const cx = w / 2 + t.x * w, cy = h / 2 + t.y * h, blend = BLEND[L.blend] || BLEND['source-over'];
    const fx = (L.effects || []).filter((e) => e.pluginId === 'fx.adjust' || e.pluginId === 'fx.blur');
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const dx = i + 0.5 - cx, dy = j + 0.5 - cy, lx = (cs * dx + sn * dy) / t.scaleX, ly = (-sn * dx + cs * dy) / t.scaleY, u = lx / rect.w + 0.5, v = ly / rect.h + 0.5;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      let c = sample(src, u, v); for (const e of fx) c = e.pluginId === 'fx.blur' ? applyBlur(c, e.params, src, u, v, rect) : applyAdjust(c, fxParams[L.itemId + ':' + e.pluginId] || e.params);
      const a = c[3] * L.opacity, o = (j * w + i) * 3;
      for (let k = 0; k < 3; k++) buf[o + k] = buf[o + k] * (1 - a) + blend(buf[o + k], c[k]) * a;
    }
  }
  for (let i = 0; i < w * h; i++) { out[i * 4] = buf[i * 3] * 255 + 0.5; out[i * 4 + 1] = buf[i * 3 + 1] * 255 + 0.5; out[i * 4 + 2] = buf[i * 3 + 2] * 255 + 0.5; out[i * 4 + 3] = 255; }
  return out;
}
