// @ts-check
/* Ring cache of decoded frames around the playhead, bounded by a byte budget. Every evicted frame is closed. */
export class FrameCache {
  constructor(budgetBytes, close = (f) => f && f.close && f.close()) { this.budget = budgetBytes; this.close = close; this.map = new Map(); this.bytes = 0; this.center = 0; }
  put(idx, frame, size) { this.drop(idx); this.map.set(idx, { frame, size }); this.bytes += size; this.evict(); }
  get(idx) { const e = this.map.get(idx); return e ? e.frame : null; }
  has(idx) { return this.map.has(idx); }
  setCenter(idx) { this.center = idx; this.evict(); }
  drop(idx) { const e = this.map.get(idx); if (e) { this.close(e.frame); this.bytes -= e.size; this.map.delete(idx); } }
  evict() { while (this.bytes > this.budget && this.map.size > 1) { let far = -1, fd = -1; for (const k of this.map.keys()) { const d = Math.abs(k - this.center); if (d > fd) { fd = d; far = k; } } this.drop(far); } }
  clear() { for (const k of [...this.map.keys()]) this.drop(k); }
}
