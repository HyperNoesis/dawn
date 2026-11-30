/* Genesis Segmentation Trace — local, bounded diagnostics for Milestone 0.
 * Records timings and frame identity only. Never stores camera pixels or uploads data.
 * Enable optional alpha-distribution sampling with localStorage.vs_seg_trace_alpha = "1".
 */
(function (root) {
  'use strict';
  const VS = root.VS = root.VS || {};
  const LIMIT = 600;
  const events = [];
  const totals = Object.create(null);
  let sequence = 0;
  let enabled = true;

  function now() { return root.performance && performance.now ? performance.now() : Date.now(); }
  function record(stage, data) {
    if (!enabled) return null;
    const event = Object.assign({ id: ++sequence, at: now(), stage: String(stage || 'unknown') }, data || {});
    events.push(event);
    if (events.length > LIMIT) events.shift();
    const t = totals[event.stage] || (totals[event.stage] = { n: 0, sum: 0, max: 0 });
    if (typeof event.ms === 'number' && Number.isFinite(event.ms)) {
      t.n++; t.sum += event.ms; if (event.ms > t.max) t.max = event.ms;
    }
    return event;
  }
  function snapshot() {
    const stages = {};
    Object.keys(totals).forEach((k) => {
      const t = totals[k];
      stages[k] = { n: t.n, meanMs: t.n ? +(t.sum / t.n).toFixed(2) : null, maxMs: t.n ? +t.max.toFixed(2) : null };
    });
    return { enabled, retained: events.length, limit: LIMIT, stages, events: events.slice() };
  }
  function clear() { events.length = 0; Object.keys(totals).forEach((k) => delete totals[k]); sequence = 0; }
  function setEnabled(value) { enabled = !!value; }
  function alphaStats(mask) {
    if (!mask || !mask.width || !mask.height) return null;
    let canvas;
    try {
      canvas = root.document ? document.createElement('canvas') : new OffscreenCanvas(1, 1);
      const scale = Math.min(1, 256 / Math.max(mask.width, mask.height));
      canvas.width = Math.max(1, Math.round(mask.width * scale));
      canvas.height = Math.max(1, Math.round(mask.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(mask, 0, 0, canvas.width, canvas.height);
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let zero = 0, soft = 0, solid = 0, sum = 0, min = 255, max = 0;
      for (let i = 3; i < px.length; i += 4) {
        const a = px[i]; sum += a; if (a < min) min = a; if (a > max) max = a;
        if (a <= 8) zero++; else if (a >= 247) solid++; else soft++;
      }
      const n = px.length / 4;
      return { sampleWidth: canvas.width, sampleHeight: canvas.height, meanAlpha: +(sum / n).toFixed(1),
        zeroPct: +(100 * zero / n).toFixed(2), softPct: +(100 * soft / n).toFixed(2),
        solidPct: +(100 * solid / n).toFixed(2), minAlpha: min, maxAlpha: max };
    } catch (e) { return { error: String(e && e.message || e) }; }
  }
  const api = { record, snapshot, clear, setEnabled, alphaStats, get enabled() { return enabled; } };
  VS.SegTrace = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
