/* Step 4.x pure logic: share a template by link (F568), photo template layouts (F574), spot and red-eye repair (F519). */
(function (root) {
  'use strict';
  /* ---- F568: a shared link is untrusted input. Keep only plain data: no media ids, no addresses, no prototype keys. ---- */
  const MAX_JSON = 60000, BAD_KEY = /^(__proto__|prototype|constructor|assetId|url|src|href|blob)$/i, ADDR = /^\s*(https?:|data:|blob:|javascript:|file:|\/\/)/i;
  function clean(v, depth) {
    if (depth > 8) return undefined;
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (typeof v === 'string') return ADDR.test(v) || /url\s*\(/i.test(v) ? '' : v.slice(0, 500);
    if (Array.isArray(v)) return v.slice(0, 100).map((x) => clean(x, depth + 1)).filter((x) => x !== undefined);
    if (typeof v !== 'object') return undefined;
    const o = {}; Object.keys(v).slice(0, 60).forEach((k) => { if (BAD_KEY.test(k)) return; const c = clean(v[k], depth + 1); if (c !== undefined) o[k] = c; }); return o;
  }
  const num = (n, lo, hi, d) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, +n)) : d);
  function checkTemplate(raw) {
    const t = clean(raw, 0); if (!t || typeof t !== 'object' || !Array.isArray(t.slots) || !Array.isArray(t.layers)) return null;
    if (!/^\d{1,4}:\d{1,4}$/.test(String(t.ratio || ''))) return null;
    const slots = t.slots.slice(0, 40).filter((s) => s && (s.type === 'video' || s.type === 'image')).map((s) => Object.assign(s, { dur: num(s.dur, 0.2, 600, 3) }));
    const layers = t.layers.slice(0, 60).filter((l) => l && (l.type === 'text' || l.type === 'sticker' || l.type === 'fx')).map((l) => Object.assign(l, { start: num(l.start, 0, 3600, 0), dur: num(l.dur, 0.1, 3600, 3) }));
    if (!slots.length && !layers.length) return null;
    return { name: String(t.name || 'Shared template').slice(0, 60), ratio: t.ratio, fps: num(t.fps, 1, 60, 30), bg: t.bg && typeof t.bg === 'object' ? t.bg : { type: 'color', color: '#000000' }, slots, layers, skipped: 0 };
  }
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function pipe(u8, stream, limit) {
    const rd = new Blob([u8]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0;
    for (;;) { const r = await rd.read(); if (r.done) break; n += r.value.length; if (n > limit) { await rd.cancel(); throw new Error('too big'); } parts.push(r.value); }
    const out = new Uint8Array(n); let o = 0; parts.forEach((p) => { out.set(p, o); o += p.length; }); return out;
  }
  async function encodeTemplate(t) {
    const safe = checkTemplate(t); if (!safe) return null; const u8 = new TextEncoder().encode(JSON.stringify(safe)); if (u8.length > MAX_JSON) return null;
    return b64(await pipe(u8, new CompressionStream('deflate-raw'), MAX_JSON));
  }
  async function decodeTemplate(code) {
    try { if (!code || code.length > MAX_JSON || !/^[A-Za-z0-9_-]+$/.test(code)) return null; return checkTemplate(JSON.parse(new TextDecoder().decode(await pipe(unb64(code), new DecompressionStream('deflate-raw'), MAX_JSON)))); } catch (_) { return null; }
  }

  /* ---- F574: layouts as [x, y, w, h] in fractions of the page ---- */
  const LAYOUTS = {
    two: { n: 'Two up', cells: [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] },
    side: { n: 'Side by side', cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
    three: { n: 'Big + two', cells: [[0, 0, 1, 0.62], [0, 0.62, 0.5, 0.38], [0.5, 0.62, 0.5, 0.38]] },
    grid: { n: 'Grid of four', cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
    poster: { n: 'Poster', cells: [[0, 0, 1, 1]] },
  };
  /* pixel rectangles with an even gap between cells and around the page */
  function cellRects(id, W, H, gap) {
    return (LAYOUTS[id] || LAYOUTS.two).cells.map(([x, y, w, h]) => {
      const l = x * W + (x === 0 ? gap : gap / 2), t = y * H + (y === 0 ? gap : gap / 2), r = (x + w) * W - (x + w > 0.999 ? gap : gap / 2), b = (y + h) * H - (y + h > 0.999 ? gap : gap / 2);
      return { x: l, y: t, w: r - l, h: b - t };
    });
  }

  /* ---- F519: repairs on RGBA pixels ---- */
  /* dust and blemishes: the circle is filled from its surroundings, each pixel a distance-weighted mix of the rim */
  function healSpot(d, W, H, cx, cy, r) {
    const rim = [], R = r * 1.25, N = Math.max(24, Math.round(r * 3));
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, x = Math.round(cx + Math.cos(a) * R), y = Math.round(cy + Math.sin(a) * R); if (x >= 0 && y >= 0 && x < W && y < H) { const p = (y * W + x) * 4; rim.push([x, y, d[p], d[p + 1], d[p + 2]]); } }
    if (!rim.length) return 0; let n = 0;
    for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(H, Math.ceil(cy + R) + 1); y++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(W, Math.ceil(cx + R) + 1); x++) {
      const dist = Math.hypot(x - cx, y - cy); if (dist > R) continue;
      let sr = 0, sg = 0, sb = 0, sw = 0; for (const q of rim) { const w = 1 / (Math.pow((x - q[0]) * (x - q[0]) + (y - q[1]) * (y - q[1]), 1.5) + 0.5); sr += q[2] * w; sg += q[3] * w; sb += q[4] * w; sw += w; }
      const k = dist <= r ? 1 : (R - dist) / (R - r), p = (y * W + x) * 4; d[p] += (sr / sw - d[p]) * k; d[p + 1] += (sg / sw - d[p + 1]) * k; d[p + 2] += (sb / sw - d[p + 2]) * k; n++;
    }
    return n;
  }
  /* red-eye: only strongly red pixels inside the circle lose their red */
  function fixRedEye(d, W, H, cx, cy, r) {
    let n = 0;
    for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, Math.ceil(cy + r) + 1); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, Math.ceil(cx + r) + 1); x++) {
      if (Math.hypot(x - cx, y - cy) > r) continue; const p = (y * W + x) * 4, g = (d[p + 1] + d[p + 2]) / 2;
      if (d[p] > 60 && d[p] > d[p + 1] * 1.6 && d[p] > d[p + 2] * 1.4) { d[p] = g * 0.8; d[p + 1] *= 0.9; d[p + 2] *= 0.9; n++; }
    }
    return n;
  }
  const api = { checkTemplate, encodeTemplate, decodeTemplate, LAYOUTS, cellRects, healSpot, fixRedEye };
  root.EdS61 = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
