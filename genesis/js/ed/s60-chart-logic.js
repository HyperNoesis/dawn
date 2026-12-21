/* Step 4.10 F507: charts and data graphics. Pure part: reading the numbers a person types or pastes, checking them,
   axis scale, bar / line / slice geometry and number formatting. Drawing is in s60-chart.js. Runs in Node. */
(function (root) {
  'use strict';
  const KINDS = ['bar', 'hbar', 'line', 'pie', 'donut'], MAXP = 12, MAXPIE = 8, CUR = /[$€£₦¥₹]/g;

  /* "Mon, 12" / "Mon: 12" / "Mon 12" / "Mon<TAB>12" / "Q1 sales; 1500". Blank lines and a "label, value" header line are skipped. */
  function parse(text) {
    const points = [], bad = [];
    String(text || '').split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim(); if (!line) return;
      const m = line.replace(CUR, '').match(/^(.*?)[\t,;:=\s]+([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*%?\s*$/i);
      if (!m || !m[1].trim()) { if (!(points.length === 0 && !bad.length && !/\d/.test(line))) bad.push(i + 1); return; }
      const v = Number(m[2]); if (!isFinite(v)) { bad.push(i + 1); return; }
      points.push({ label: m[1].trim().replace(/^["']|["']$/g, '').slice(0, 24), value: v });
    });
    return { points, bad };
  }

  /* { ok:true } or { ok:false, error } in plain words */
  function validate(spec) {
    if (!spec || KINDS.indexOf(spec.kind) < 0) return { ok: false, error: 'Choose a chart type.' };
    const p = spec.points || [];
    if (p.length < 2) return { ok: false, error: 'Add at least two rows, like "Mon, 12".' };
    const pie = spec.kind === 'pie' || spec.kind === 'donut';
    if (p.length > (pie ? MAXPIE : MAXP)) return { ok: false, error: (pie ? 'A pie or donut reads best with up to ' + MAXPIE : 'A chart reads best with up to ' + MAXP) + ' rows. You have ' + p.length + '.' };
    if (pie) {
      if (p.some((x) => x.value < 0)) return { ok: false, error: 'A pie or donut cannot show negative numbers. Try a bar chart.' };
      if (!(p.reduce((a, x) => a + x.value, 0) > 0)) return { ok: false, error: 'The numbers add up to zero.' };
    }
    return { ok: true };
  }

  /* axis from 0 (or the lowest value if negative) to a round top, about `want` steps */
  function niceScale(values, want) {
    want = want || 5;
    let lo = Math.min(0, ...values), hi = Math.max(0, ...values); if (hi === lo) hi = lo + 1;
    const raw = (hi - lo) / want, mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
    const step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
    const min = Math.floor(lo / step + 1e-9) * step, max = Math.ceil(hi / step - 1e-9) * step, ticks = [];
    for (let v = min; v <= max + step / 1000; v += step) ticks.push(Math.round(v / step * 1e6) / 1e6 * step);
    return { min, max, step, ticks };
  }

  function fmt(v) {
    const a = Math.abs(v), s = v < 0 ? '-' : '';
    const t = (n) => String(Math.round(n * 10) / 10).replace(/\.0$/, '');
    if (a >= 1e9) return s + t(a / 1e9) + 'B'; if (a >= 1e6) return s + t(a / 1e6) + 'M'; if (a >= 1e4) return s + t(a / 1e3) + 'K';
    return s + (Number.isInteger(a) ? String(a) : String(Math.round(a * 100) / 100));
  }

  /* vertical bars inside box {x,y,w,h}; the zero line is at `zero`. Each bar: {x,y,w,h,v,label} (h always positive) */
  function bars(points, box, sc) {
    const n = points.length, slot = box.w / n, bw = Math.min(slot * 0.62, 140), y = (v) => box.y + box.h - (v - sc.min) / (sc.max - sc.min) * box.h, zero = y(0);
    return { zero, bars: points.map((p, i) => { const top = y(Math.max(p.value, 0)), bot = y(Math.min(p.value, 0)); return { x: box.x + slot * i + (slot - bw) / 2, y: top, w: bw, h: Math.max(bot - top, p.value === 0 ? 0 : 1), v: p.value, label: p.label }; }) };
  }
  function line(points, box, sc) {
    const n = points.length, y = (v) => box.y + box.h - (v - sc.min) / (sc.max - sc.min) * box.h;
    return { zero: y(0), pts: points.map((p, i) => ({ x: box.x + (n === 1 ? box.w / 2 : box.w * i / (n - 1)), y: y(p.value), v: p.value, label: p.label })) };
  }
  /* slices start at 12 o'clock (angle 0 = up), clockwise; angles in radians, whole circle = 2π */
  function slices(points) {
    const sum = points.reduce((a, p) => a + p.value, 0); let a = 0;
    return points.map((p) => { const f = p.value / sum, s = { a0: a, a1: a + f * 2 * Math.PI, pct: f * 100, label: p.label, v: p.value }; a = s.a1; return s; });
  }
  /* colours: the brand colour first, then evenly turned hues so neighbours differ; hex in, hex out */
  function palette(hex, n) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''), base = m ? m[1] : 'd6ad70', r = parseInt(base.slice(0, 2), 16) / 255, g = parseInt(base.slice(2, 4), 16) / 255, b = parseInt(base.slice(4, 6), 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let hh = 0;
    if (d) hh = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh *= 60;
    const l = (mx + mn) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, out = [];
    for (let i = 0; i < n; i++) out.push(hsl((hh + i * 137.5) % 360, Math.max(0.45, Math.min(0.85, s || 0.6)), Math.max(0.45, Math.min(0.65, l || 0.55)))); return out;
  }
  function hsl(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  }
  const api = { KINDS, MAXP, MAXPIE, parse, validate, niceScale, fmt, bars, line, slices, palette };
  root.EdChartLogic = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
