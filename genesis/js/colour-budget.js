/* Genesis colour budget (Design Vision v3, 5.3): at most one gold fill, at most two signal colours at rest, 90 percent neutral chrome.
   GenesisBudget.measure(root) reads computed styles. Used by the Living Kit readout (C-09) and Gate 7 (tools/audit/browser-audit.py budget, Q-09).
   Content is exempt: video, canvas, images, clips and anything marked data-content. Only painted backgrounds count. */
(function (root) {
  'use strict';
  const SIGNALS = ['rec', 'ok', 'warn', 'err', 'info', 'pro', 'ai'];
  const rgb = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const hex = (h) => { h = (h || '').trim(); if (!/^#[0-9a-f]{6}$/i.test(h)) return null; return { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) }; };
  const near = (a, b) => a && b && Math.abs(a.r - b.r) < 8 && Math.abs(a.g - b.g) < 8 && Math.abs(a.b - b.b) < 8;
  function measure(scope) {
    const doc = root.document, cs = getComputedStyle(doc.documentElement), tok = (n) => hex(cs.getPropertyValue(n));
    const gold = [tok('--key'), tok('--a-accent'), tok('--g-key')].filter(Boolean);
    const sig = {}; SIGNALS.forEach((n) => { const c = tok('--' + n === '--pro' ? '--pro' : '--' + n) || tok('--a-' + (n === 'rec' ? 'record' : n === 'ok' ? 'success' : n === 'warn' ? 'warning' : n === 'err' ? 'error' : n)) || tok('--hub-' + n); if (c) sig[n] = c; });
    const out = { goldFills: 0, signals: [], neutralPct: 100, coloured: 0, painted: 0 };
    const seen = new Set();
    (scope || doc.body).querySelectorAll('*').forEach((e) => {
      if (/^(VIDEO|CANVAS|IMG|SVG|SOURCE|SCRIPT|STYLE)$/i.test(e.tagName) || e.closest('[data-content],[hidden],video,canvas,.clip,.gk-clip,[class*="t-"][data-id]')) return;
      const st = getComputedStyle(e); if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity < 0.05) return;
      const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
      const vw = root.innerWidth || 0, vh = root.innerHeight || 0, w = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)), h = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)), area = w * h; if (!area) return;
      const bg = rgb(st.backgroundColor); if (!bg || bg.a < 0.5) return;
      out.painted += area;
      if (gold.some((g) => near(bg, g))) { out.goldFills++; out.coloured += area; return; }
      for (const n in sig) if (near(bg, sig[n])) { if (!seen.has(n)) { seen.add(n); out.signals.push(n); } out.coloured += area; return; }
    });
    const vp = (root.innerWidth || 0) * (root.innerHeight || 0), den = scope && scope !== doc.body ? out.painted : vp;   /* a whole screen is judged against the viewport; a Kit cell against its own paint */
    out.neutralPct = den ? Math.max(0, Math.round(1000 * (1 - out.coloured / den)) / 10) : 100;
    out.pass = out.goldFills <= 1 && out.signals.length <= 2 && out.neutralPct >= 90;
    return out;
  }
  root.GenesisBudget = { measure, LIMITS: { gold: 1, signals: 2, neutralPct: 90 } };
})(typeof window !== 'undefined' ? window : globalThis);
