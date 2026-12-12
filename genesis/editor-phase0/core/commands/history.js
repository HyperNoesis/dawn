// @ts-check
/* Undo/redo as patches, not snapshots. Drags coalesce into one entry. Pure. */
export function createHistory(limit = 500) {
  /** @type {any[]} */ let undo = [], redo = [];
  return {
    /** entry: {label, patches, inverse, key?, ts, before} */
    push(entry, windowMs = 800) {
      const last = undo[undo.length - 1];
      if (last && entry.key && last.key === entry.key && entry.ts - last.ts <= windowMs && !last.sealed) {
        last.patches = entry.merged ? entry.merged.patches : last.patches.concat(entry.patches);
        last.inverse = entry.merged ? entry.merged.inverse : entry.inverse.concat(last.inverse);
        last.ts = entry.ts; last.count = (last.count || 1) + 1;
      } else { undo.push({ ...entry, count: 1 }); if (undo.length > limit) undo.shift(); }
      redo = [];
    },
    /** Close the current coalescing group (e.g. on pointer-up). */
    seal() { const l = undo[undo.length - 1]; if (l) l.sealed = true; },
    popUndo() { const e = undo.pop(); if (e) redo.push(e); return e || null; },
    popRedo() { const e = redo.pop(); if (e) { e.sealed = true; undo.push(e); } return e || null; },
    peekUndo: () => undo[undo.length - 1] || null,
    canUndo: () => undo.length > 0, canRedo: () => redo.length > 0,
    list: () => undo.map((e) => ({ label: e.label, count: e.count })),
    clear() { undo = []; redo = []; }
  };
}
