// @ts-check
/* F152: compare before and after. "Before" = the original footage at the same moment: no effects, no transform, no blend,
 * no overlays. Both sides are produced by the same describeFrame path, so they cannot drift apart. Pure. */
import { describeFrame } from '../render/describe.js';
const IDENT = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, anchorX: 0.5, anchorY: 0.5 };

export function describeOriginal(project, tick) {
  const d = describeFrame({ ...project, background: null }, tick);
  const base = d.layers.filter((l) => (l.type === 'video' || l.type === 'image') && l.source);
  // original footage = the bottom-most picture layer only
  return { ...d, background: null, layers: base.slice(0, 1).map((l, z) => ({ ...l, z, transform: { ...IDENT }, opacity: 1, blend: 'source-over', effects: [], masks: [], fit: 'contain' })) };
}
export function createCompare() {
  let mode = 'off', pos = 0.5;
  return { get mode() { return mode; }, get pos() { return pos; },
    set(m) { if (!['off', 'hold', 'split'].includes(m)) throw new RangeError('compare mode'); mode = m; },
    toggleHold(down) { mode = down ? 'hold' : 'off'; },
    setPos(p) { pos = Math.min(0.98, Math.max(0.02, p)); },
    /** which description to draw: 'after' | 'before' | 'split' */
    view() { return mode === 'hold' ? 'before' : mode === 'split' ? 'split' : 'after'; } };
}
/** Combine two same-size RGBA frames: `before` on the left of the divider, `after` on the right (or top/bottom). Returns a new array. */
export function composeSplit(before, after, w, h, pos, { vertical = false, divider = true } = {}) {
  const out = new Uint8ClampedArray(after), cut = Math.round((vertical ? h : w) * pos);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, side = (vertical ? y : x) < cut;
    if (side) { out[o] = before[o]; out[o + 1] = before[o + 1]; out[o + 2] = before[o + 2]; out[o + 3] = before[o + 3]; }
    if (divider && Math.abs((vertical ? y : x) - cut) < 1) { out[o] = out[o + 1] = out[o + 2] = 255; }
  }
  return out;
}
