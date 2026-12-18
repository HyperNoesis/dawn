/* Step 3.13 logic (pure, Node-tested): qualifier secondaries (F425), skin-tone protect (F433), log input transforms (F436),
   export grade as .cube (F402), match colour between clips (F432), parade scope (F430).
   Everything here folds into the clip's existing colour grade (s34-colour.js), which is baked into one 3D LUT, so preview and export agree.
   Qualifiers, skin protect and log input are colour-only, so they fit in a LUT. Spatial "windows" (F426) are built from masks in s50-colour-pro.js. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d, a, b) => clamp(Number.isFinite(+v) && v !== '' && v != null ? +v : d, a, b);
  const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- colour helpers ---------- */
  function toHsl(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0;
    if (d > 1e-9) { s = d / (1 - Math.abs(2 * l - 1) || 1e-9); h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, clamp(s, 0, 1), l];
  }
  function fromHsl(h, s, l) {
    h = ((h % 360) + 360) % 360; const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [r + m, g + m, b + m];
  }
  const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  /* 1 inside [lo,hi], falling to 0 over `m` outside */
  const ramp = (x, lo, hi, m) => (x >= lo && x <= hi ? 1 : sm(1 - (x < lo ? lo - x : x - hi) / Math.max(1e-6, m)));

  /* ---------- F436: log input transforms (to scene linear, then a plain Rec.709 look; 18% grey stays 18%) ---------- */
  const LOGS = {
    slog3: ['Sony S-Log3', (x) => (x >= 171.2102946929 / 1023 ? (Math.pow(10, (x * 1023 - 420) / 261.5)) * 0.19 - 0.01 : (x * 1023 - 95) * 0.01125 / (171.2102946929 - 95))],
    vlog: ['Panasonic V-Log', (x) => (x < 0.181 ? (x - 0.125) / 5.6 : Math.pow(10, (x - 0.598206) / 0.241514) - 0.00873)],
    logc: ['ARRI LogC3 (EI 800)', (x) => (x > 0.149658 ? (Math.pow(10, (x - 0.385537) / 0.24719) - 0.052272) / 5.555556 : (x - 0.092809) / 5.367655)],
    log3g10: ['RED Log3G10', (x) => (x < 0 ? x / 15.1927 : (Math.pow(10, x / 0.224282) - 1) / 155.975327 - 0.01)]
  };
  const oetf = (l) => (l <= 0 ? 0 : l < 0.018 ? 4.5 * l : 1.099 * Math.pow(l, 0.45) - 0.099);
  const soft = (v) => (v > 0.8 ? 0.8 + 0.2 * Math.tanh((v - 0.8) / 0.2) : v);
  function logToDisplay(id, c) { const L = LOGS[id]; if (!L) return c; return c.map((v) => clamp(soft(oetf(L[1](v))), 0, 1)); }

  /* ---------- normalising what the panel stores on c.grade ---------- */
  const QUAL_MAX = 4;
  function defQual(o) { return Object.assign({ on: true, hue: 30, hw: 25, soft: 0.5, slo: 0.1, shi: 1, llo: 0, lhi: 1, inv: false, dh: 0, ds: 0, dl: 0 }, o || {}); }
  function normQual(q) {
    q = q || {};
    return { on: q.on !== false, hue: ((num(q.hue, 30, -3600, 3600) % 360) + 360) % 360, hw: num(q.hw, 25, 2, 180), soft: num(q.soft, 0.5, 0, 1), slo: num(q.slo, 0.1, 0, 1), shi: num(q.shi, 1, 0, 1), llo: num(q.llo, 0, 0, 1), lhi: num(q.lhi, 1, 0, 1), inv: !!q.inv, dh: num(q.dh, 0, -180, 180), ds: num(q.ds, 0, -100, 100), dl: num(q.dl, 0, -100, 100) };
  }
  const qualIdle = (q) => !q.on || (!q.dh && !q.ds && !q.dl);
  /* returns null when nothing here changes the picture */
  function norm(g) {
    if (!g) return null; const quals = (Array.isArray(g.qual) ? g.qual : []).slice(0, QUAL_MAX).map(normQual).filter((q) => !qualIdle(q));
    const log = LOGS[g.log] ? g.log : '', skin = num(g.skin, 0, 0, 1);
    return quals.length || log || skin > 0 ? { qual: quals, log, skin: quals.length || log ? skin : skin } : null;
  }
  const active = (g) => !!norm(g);

  /* how much of this colour a qualifier selects, 0..1 */
  function qualMask(q, r, g, b) {
    const [h, s, l] = toHsl(r, g, b), hw = q.hw, m = q.soft * hw + 1;
    const hm = clamp(s / 0.08, 0, 1) * ramp(hueDist(h, q.hue), -1, hw, m), sm2 = ramp(s, Math.min(q.slo, q.shi), Math.max(q.slo, q.shi), q.soft * 0.25 + 1e-3), lm = ramp(l, Math.min(q.llo, q.lhi), Math.max(q.llo, q.lhi), q.soft * 0.25 + 1e-3);
    const v = hm * sm2 * lm; return q.inv ? 1 - v : v;
  }
  function qualAdjust(q, r, g, b) {
    const [h, s, l] = toHsl(r, g, b);
    return fromHsl(h + q.dh, clamp(s * (1 + q.ds / 100), 0, 1), clamp(l + q.dl / 100 * 0.25 * (1 - Math.abs(2 * l - 1)) * Math.min(1, s * 3 + 0.3), 0, 1));
  }
  /* skin: orange-red hues, moderate saturation and brightness, soft edges. The vectorscope's skin line sits at about 123 degrees (Cb/Cr), near hue 25. */
  function skinMask(r, g, b) {
    const [h, s, l] = toHsl(r, g, b);
    return clamp(s / 0.06, 0, 1) * ramp(hueDist(h, 25), -1, 18, 16) * ramp(s, 0.15, 0.7, 0.12) * ramp(l, 0.18, 0.88, 0.12);
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* wraps the base grade function f(r,g,b) built by s34-colour.js */
  function wrap(p, f) {
    if (!p) return f;
    return (r, g, b) => {
      let c = [r, g, b]; if (p.log) c = logToDisplay(p.log, c); const src = c;
      let o = f(c[0], c[1], c[2]);
      for (const q of p.qual) { const m = qualMask(q, o[0], o[1], o[2]); if (m > 0.002) o = mix(o, qualAdjust(q, o[0], o[1], o[2]), m); }
      if (p.skin) { const m = skinMask(src[0], src[1], src[2]) * p.skin; if (m > 0.002) o = mix(o, src, m); }
      return [clamp(o[0], 0, 1), clamp(o[1], 0, 1), clamp(o[2], 0, 1)];
    };
  }

  /* ---------- F402: export the grade as a .cube file ---------- */
  function toCube(buildFn, title, size) {
    size = clamp(Math.round(size || 33), 2, 65); const rows = ['TITLE "' + String(title || 'Genesis grade').replace(/["\r\n]/g, ' ').slice(0, 60) + '"', 'LUT_3D_SIZE ' + size, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0', ''];
    for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) { const o = buildFn(r / (size - 1), g / (size - 1), b / (size - 1)); rows.push(o.map((v) => clamp(v, 0, 1).toFixed(6)).join(' ')); }
    return rows.join('\n') + '\n';
  }

  /* ---------- F432: match colour ---------- */
  function stats(d) {
    let n = 0; const s = [0, 0, 0], q = [0, 0, 0];
    for (let i = 0; i + 3 < d.length; i += 4) { if (d[i + 3] < 8) continue; n++; for (let c = 0; c < 3; c++) { const v = d[i + c] / 255; s[c] += v; q[c] += v * v; } }
    if (!n) return null; const mean = s.map((v) => v / n), std = q.map((v, c) => Math.sqrt(Math.max(0, v / n - mean[c] * mean[c])));
    return { mean, std };
  }
  /* what to add to the target's gain and offset wheels (per channel, -1..1) so its mean and spread move to the reference's */
  function matchGrade(src, ref) {
    if (!src || !ref) return null; const gain = [0, 0, 0], offset = [0, 0, 0];
    for (let c = 0; c < 3; c++) { const k = clamp(ref.std[c] / Math.max(0.02, src.std[c]), 0.5, 2); gain[c] = clamp((k - 1) / 0.5, -1, 1); offset[c] = clamp((ref.mean[c] - src.mean[c] * k) / 0.15, -1, 1); }
    return { gain, offset };
  }

  /* ---------- F430: RGB parade. d: RGBA bytes. Three side-by-side panels (red, green, blue), each W/3 wide. Returns RGBA bytes W x H. ---------- */
  function parade(d, w, h, W, H) {
    const pw = Math.floor(W / 3), acc = [new Uint32Array(pw * H), new Uint32Array(pw * H), new Uint32Array(pw * H)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; if (d[i + 3] < 8) continue; const cx = Math.min(pw - 1, Math.floor(x / w * pw));
      for (let c = 0; c < 3; c++) acc[c][(H - 1 - Math.round(d[i + c] / 255 * (H - 1))) * pw + cx]++;
    }
    const ref = Math.max(2, h * (w / pw) * 0.05), out = new Uint8ClampedArray(W * H * 4), tint = [[255, 70, 70], [70, 255, 110], [90, 140, 255]];
    for (let i = 3; i < out.length; i += 4) out[i] = 255;
    for (let c = 0; c < 3; c++) for (let y = 0; y < H; y++) for (let x = 0; x < pw; x++) { const v = Math.min(1, acc[c][y * pw + x] / ref); if (v > 0) { const o = (y * W + c * pw + x) * 4; out[o] = tint[c][0] * v; out[o + 1] = tint[c][1] * v; out[o + 2] = tint[c][2] * v; } }
    return out;
  }

  const api = { LOGS, QUAL_MAX, defQual, normQual, norm, active, qualMask, qualAdjust, skinMask, logToDisplay, wrap, toCube, stats, matchGrade, parade, toHsl, fromHsl };
  /* hooks used by s34-colour.js */
  api.attach = (g, o) => { const p = norm(g); if (p) o.pro = p; };
  root.EdColourPro = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
