// @ts-check
/* One render path (Part 5 rule 1): a PURE function turns (project, tick) into an ordered layer list. The compositor only draws that list;
 * preview, thumbnails and export all call this. No DOM, no GPU. */
import { evaluate } from '../../core/anim/evaluate.js';
import { sourceAt, tracksOf } from '../../core/timeline/ops.js';

const ORDER = { main: 0, overlay: 1, fx: 2, text: 3 }; // bottom -> top (audio tracks draw nothing)

/** @returns {{tick:number, canvas:{w:number,h:number}, background:any, layers:any[]}} */
export function describeFrame(project, tick) {
  const layers = [], tracks = tracksOf(project).map((t, i) => ({ t, i })).filter(({ t }) => ORDER[t.kind] !== undefined && !t.flags.hide)
    .sort((a, b) => ORDER[a.t.kind] - ORDER[b.t.kind] || a.i - b.i);
  for (const { t, i } of tracks) for (const it of t.items) {
    if (it.disabled || tick < it.start || tick >= it.start + it.duration) continue;
    const lt = tick - it.start, tr = it.transform, ev = (a) => evaluate(a, lt);
    layers.push({
      itemId: it.id, trackId: t.id, z: layers.length, type: it.type, blend: it.blend || 'source-over',
      source: it.source ? { assetId: it.source.assetId, tick: Math.max(0, Math.round(sourceAt(it, lt))) } : null,
      transform: { x: ev(tr.x), y: ev(tr.y), scaleX: ev(tr.scaleX), scaleY: ev(tr.scaleY), rotation: ev(tr.rotation), anchorX: ev(tr.anchorX), anchorY: ev(tr.anchorY) },
      opacity: Math.max(0, Math.min(1, ev(tr.opacity))),
      effects: (it.effects || []).filter((e) => e.enabled !== false).map((e) => ({ pluginId: e.pluginId, version: e.version, params: Object.fromEntries(Object.entries(e.params || {}).map(([k, v]) => [k, evaluate(v, lt)])) })),
      masks: it.masks || [], adjustment: it.type === 'adjustment', fit: it.legacy && it.legacy.fit === 'fill' ? 'cover' : 'contain',
      crop: cropAt(it.crop, ev), style: styleAt(it.style, ev)
    });
  }
  const bg = backgroundFor(project.background, layers);
  const all = bg.layers.concat(layers).map((l, z) => ({ ...l, z }));
  return { tick, canvas: { w: project.canvas.w, h: project.canvas.h }, background: bg.fill, layers: all };
}

const num = (v, d) => (Number.isFinite(v) ? v : d);
const cropAt = (c, ev) => (c ? { l: num(ev(c.l), 0), t: num(ev(c.t), 0), r: num(ev(c.r), 0), b: num(ev(c.b), 0) } : { l: 0, t: 0, r: 0, b: 0 });
const styleAt = (s, ev) => ({ radius: s ? Math.min(1, Math.max(0, num(ev(s.radius), 0))) : 0, borderWidth: s ? Math.max(0, num(ev(s.borderWidth), 0)) : 0, borderColor: hexRgb(s && s.borderColor || '#ffffff') });
const IDENT = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, anchorX: 0.5, anchorY: 0.5 };
export const BLUR_MAX = 0.1; // background blur 1.0 = disc radius of 10% of the layer width
function hexRgb(h) { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255) : [0, 0, 0]; }
/** F159 / F160: what sits behind every clip. type: 'color' | 'blur' (the bottom picture, blown up to fill and blurred) | 'image' (an asset, cover-fitted). */
export function backgroundFor(bg, layers) {
  const none = { fill: { rgb: [0, 0, 0] }, layers: [] };
  if (!bg || !bg.type || bg.type === 'color') return { fill: { rgb: hexRgb(bg && bg.color) }, layers: [] };
  const mk = (source, effects) => ({ itemId: 'bg:' + bg.type, trackId: null, type: 'background', blend: 'source-over', source, transform: { ...IDENT }, opacity: 1, effects, masks: [], adjustment: false, fit: 'cover', crop: { l: 0, t: 0, r: 0, b: 0 }, style: { radius: 0, borderWidth: 0, borderColor: [1, 1, 1] } });
  if (bg.type === 'image') return bg.assetId ? { fill: { rgb: hexRgb(bg.color) }, layers: [mk({ assetId: bg.assetId, tick: 0 }, [])] } : none;
  if (bg.type === 'blur') {
    const base = layers.find((l) => (l.type === 'video' || l.type === 'image') && l.source); if (!base) return none;
    const amount = Math.min(1, Math.max(0, Number(bg.blur ?? 0.5)));
    return { fill: { rgb: [0, 0, 0] }, layers: [mk({ ...base.source }, amount > 0 ? [{ pluginId: 'fx.blur', version: 1, params: { radius: amount * BLUR_MAX } }] : [])] };
  }
  return none;
}
