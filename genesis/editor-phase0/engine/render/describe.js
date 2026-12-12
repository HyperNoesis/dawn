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
      masks: it.masks || [], adjustment: it.type === 'adjustment'
    });
  }
  return { tick, canvas: { w: project.canvas.w, h: project.canvas.h }, background: project.bg || null, layers };
}
