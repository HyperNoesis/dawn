/* Pure logic for s62-repair.js: area removal (F217/F218), block-matching flow for morph cut (F491), link checks (F044). */
(function (root) {
  'use strict';
  /* fills a rectangle from the four pixels just outside it, nearer edges weigh more */
  function fillRect(d, W, H, x0, y0, x1, y1) {
    x0 = Math.max(1, Math.floor(x0)); y0 = Math.max(1, Math.floor(y0)); x1 = Math.min(W - 1, Math.ceil(x1)); y1 = Math.min(H - 1, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) return 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const e = [[x0 - 1, y, x - x0 + 1], [x1, y, x1 - x], [x, y0 - 1, y - y0 + 1], [x, y1, y1 - y]], p = (y * W + x) * 4; let r = 0, g = 0, b = 0, s = 0;
      for (const [ex, ey, dist] of e) { const q = (ey * W + ex) * 4, w = 1 / (dist * dist); r += d[q] * w; g += d[q + 1] * w; b += d[q + 2] * w; s += w; }
      d[p] = r / s; d[p + 1] = g / s; d[p + 2] = b / s;
    }
    return (x1 - x0) * (y1 - y0);
  }
  /* A, B: grey frames of size w x h. Returns [dx, dy] per grid cell (pixels, A -> B), smoothed. */
  function flow(A, B, w, h, gw, gh, range) {
    const raw = new Float32Array(gw * gh * 2), bw = Math.ceil(w / gw), bh = Math.ceil(h / gh), pad = 2;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const ox = Math.floor(i * w / gw), oy = Math.floor(j * h / gh); let best = Infinity, bx = 0, by = 0;
      for (let dy = -range; dy <= range; dy++) for (let dx = -range; dx <= range; dx++) {
        let e = (Math.abs(dx) + Math.abs(dy)) * (bw * bh) * 0.4;
        for (let y = oy - pad; y < oy + bh + pad && e < best; y++) for (let x = ox - pad; x < ox + bw + pad; x++) {
          const a = Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x)), b = Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx)); e += Math.abs(A[a] - B[b]);
        }
        if (e < best) { best = e; bx = dx; by = dy; }
      }
      raw[(j * gw + i) * 2] = bx; raw[(j * gw + i) * 2 + 1] = by;
    }
    const out = new Float32Array(raw.length);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) for (let k = 0; k < 2; k++) {
      let s = 0, n = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const a = i + x, b = j + y; if (a >= 0 && b >= 0 && a < gw && b < gh) { s += raw[(b * gw + a) * 2 + k]; n++; } }
      out[(j * gw + i) * 2 + k] = s / n;
    }
    return out;
  }
  function checkLink(text) {
    let u; try { u = new URL(String(text || '').trim()); } catch (_) { return { error: 'That is not a full link' }; }
    if (u.protocol !== 'https:') return { error: 'The link must start with https://' };
    return { url: u.href, name: decodeURIComponent(u.pathname.split('/').pop() || 'linked file').slice(0, 80) };
  }
  const api = { fillRect, flow, checkLink };
  root.EdS62 = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
