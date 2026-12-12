// @ts-check
/* Pure: (project v4, time) -> ordered layer list. The compositor only draws this list (Part 5 §7). */
import { valueAt as evalAnimatable } from '../../core/anim/evaluate.js';
const KIND_ORDER = { main: 0, overlay: 1, text: 2, fx: 3 };
export function buildLayers(p, tick) {
  const out = [];
  const tracks = p.sequences.main.tracks;
  const anySolo = tracks.some((t) => t.flags.solo);
  tracks.forEach((tr, ti) => {
    if (tr.flags.hide || tr.kind === 'audio' || (anySolo && !tr.flags.solo)) return;
    for (const it of tr.items) {
      if (it.disabled) continue;
      if (tick < it.start || tick >= it.start + it.duration) continue;
      const local = tick - it.start, tf = it.transform, ev = (a) => evalAnimatable(a, local);
      let srcTick = null;
      if (it.source) { const tm = it.source.timeMap; srcTick = Math.round(tm.reverse ? it.source.in + (it.duration - local) * tm.speed : it.source.in + local * tm.speed); }
      out.push({
        itemId: it.id, type: it.type, order: (KIND_ORDER[tr.kind] ?? 1) * 1000 + ti, assetId: it.source ? it.source.assetId : null, srcTick,
        transform: { x: ev(tf.x), y: ev(tf.y), scaleX: ev(tf.scaleX), scaleY: ev(tf.scaleY), rotation: ev(tf.rotation), anchorX: tf.anchorX, anchorY: tf.anchorY, flipX: !!tf.flipX, flipY: !!tf.flipY },
        opacity: ev(tf.opacity) * fade(it, local), blend: it.blend, effects: (it.effects || []).filter((e) => e.enabled !== false).map((e) => ({ ...e, local })), masks: it.masks || []
      });
    }
  });
  return out.sort((a, b) => a.order - b.order);
}
function fade(it, local) {
  const f = it.audio && it.audio.fades || { in: 0, out: 0 }; let g = 1;
  if (f.in > 0 && local < f.in) g *= local / f.in;
  const rem = it.duration - local; if (f.out > 0 && rem < f.out) g *= rem / f.out;
  return g;
}
