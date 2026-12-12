// @ts-check
/* Ring cache of decoded frames around the playhead, bounded by a memory budget. Every frame is closed on eviction. Pure. */
export function createFrameCache(budgetBytes = 96 * 1024 * 1024) {
  const m = new Map(); let bytes = 0, closed = 0;
  const drop = (k) => { const e = m.get(k); if (!e) return; try { e.frame.close(); } catch (_) {} closed++; bytes -= e.bytes; m.delete(k); };
  return {
    get(k) { const e = m.get(k); return e ? e.frame : null; },
    has: (k) => m.has(k),
    put(k, frame, size, center) {
      if (m.has(k)) drop(k); m.set(k, { frame, bytes: size }); bytes += size;
      const c = center ?? k; while (bytes > budgetBytes && m.size > 1) { let far = null, fd = -1; for (const key of m.keys()) { const d = Math.abs(key - c); if (key !== k && d > fd) { fd = d; far = key; } } if (far === null) break; drop(far); }
    },
    /** Free everything farther than `radius` frames from `center` (call after a seek). */
    trim(center, radius) { for (const k of [...m.keys()]) if (Math.abs(k - center) > radius) drop(k); },
    clear() { for (const k of [...m.keys()]) drop(k); },
    stats: () => ({ frames: m.size, bytes, closed })
  };
}
