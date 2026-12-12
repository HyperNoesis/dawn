// @ts-check
/* F146: preview quality. The preview renders at a fraction of canvas size; export always renders at full size. Pure. */
export const LEVELS = { full: 1, half: 0.5, quarter: 0.25 };
const even = (n) => Math.max(2, Math.round(n / 2) * 2);
export function previewSize(canvas, level = 'full', opt = {}) {
  let s = LEVELS[level]; if (!s) throw new RangeError('unknown preview quality ' + level);
  if (opt.maxPixels && canvas.w * canvas.h * s * s > opt.maxPixels) s = Math.sqrt(opt.maxPixels / (canvas.w * canvas.h));
  return { w: even(canvas.w * s), h: even(canvas.h * s), scale: s };
}
const ORDER = ['full', 'half', 'quarter'];
/** Steps down after sustained dropped frames, back up after a long clean spell. Hysteresis + cooldown stop it flapping.
 *  Feed it `report(dropRate, seconds)` once a second while playing. The user's manual choice is a ceiling, never exceeded. */
export function createAutoQuality({ ceiling = 'full', stepDownAt = 0.08, stepDownAfter = 2, stepUpAt = 0.01, stepUpAfter = 10, cooldown = 4 } = {}) {
  let idx = ORDER.indexOf(ceiling), bad = 0, good = 0, since = Infinity, cap = idx;
  return {
    get level() { return ORDER[idx]; },
    setCeiling(l) { cap = ORDER.indexOf(l); if (idx < cap) idx = cap; },
    report(dropRate, seconds = 1) {
      since += seconds; let changed = null;
      if (dropRate >= stepDownAt) { bad += seconds; good = 0; } else if (dropRate <= stepUpAt) { good += seconds; bad = 0; } else { bad = 0; good = 0; }
      if (bad >= stepDownAfter && idx < ORDER.length - 1 && since >= cooldown) { idx++; bad = 0; since = 0; changed = 'down'; }
      else if (good >= stepUpAfter && idx > cap && since >= cooldown) { idx--; good = 0; since = 0; changed = 'up'; }
      return { level: ORDER[idx], changed };
    }
  };
}
