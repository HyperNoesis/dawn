/* Genesis Editor Pro: text layout and drawing (step 1.12), saved text styles and the bundled fonts.
   The same draw() paints the preview and every exported frame. Shaping of complex scripts is the browser's own. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const COMPLEX = /[֐-ࣿऀ-෿฀-໿က-႟ក-៿יִ-﷿ﹰ-﻿]/;
  const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/, STRONG = /\p{L}/u;
  const isComplex = (s) => COMPLEX.test(s);
  const isRTL = (s) => { for (const ch of String(s)) if (STRONG.test(ch)) return RTL.test(ch); return false; };
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter() : null;
  const graphemes = (s) => (seg ? Array.from(seg.segment(s), (g) => g.segment) : Array.from(s));

  const CASES = [['none', 'As typed'], ['upper', 'UPPER'], ['lower', 'lower'], ['title', 'Title Case']];
  function applyCase(s, mode) {
    s = String(s || '');
    if (mode === 'upper') return s.toLocaleUpperCase();
    if (mode === 'lower') return s.toLocaleLowerCase();
    if (mode === 'title') return s.toLocaleLowerCase().replace(/(^|[\s\-(“"])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase());
    return s;
  }
  /* -> [{ s, end }]; end marks the last line of a paragraph (never justified). Words wider than the box are broken. */
  function wrap(measure, str, maxW) {
    const out = [];
    String(str || '').split('\n').forEach((para) => {
      let line = '';
      para.split(' ').forEach((word) => {
        const test = line ? line + ' ' + word : word;
        if (measure(test) <= maxW) { line = test; return; }
        if (line) out.push({ s: line, end: false });
        line = '';
        if (measure(word) <= maxW) { line = word; return; }
        for (const g of graphemes(word)) { if (line && measure(line + g) > maxW) { out.push({ s: line, end: false }); line = g; } else line += g; }
      });
      out.push({ s: line, end: true });
    });
    return out;
  }
  const rgba = (hex, a) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); return m ? 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + a + ')' : hex; };
  /* '#abc', 'abc', '#aabbcc' -> '#aabbcc', otherwise null (F275) */
  function parseHex(s) { let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(s || '').trim()); if (!m) return null; m = m[1]; if (m.length === 3) m = m.replace(/./g, '$&$&'); return '#' + m.toLowerCase(); }
  const SHADOW = { color: '#000000', op: 0.6, blur: 8, dx: 3, dy: 4 };

  /* o: { w, h (canvas), an (animation state), px, py, rot, scale, alpha, lt, ease, back, tri } -> hit box */
  function draw(x, c, o) {
    const T = c.text, w = o.w, an = o.an, lt = o.lt, k = w / 360, fs = T.size * k;
    const cx = w / 2 + o.px * w + an.dx * w, cy = o.h / 2 + o.py * o.h + an.dy * o.h;
    x.save(); x.translate(cx, cy); x.rotate((o.rot + an.rot) * Math.PI / 180); x.scale(o.scale, o.scale); x.globalAlpha = clamp(o.alpha, 0, 1);
    x.font = (T.italic ? 'italic ' : '') + (T.bold ? '700 ' : '500 ') + fs + 'px ' + T.font; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    const str = applyCase(T.str, T.case), complex = isComplex(str);
    if (T.spacing && !complex && 'letterSpacing' in x) x.letterSpacing = (T.spacing * k) + 'px'; /* spacing would break joined scripts */
    const boxW = w * clamp(T.boxW || 0.86, 0.15, 1), lines = wrap((s) => x.measureText(s).width, str, boxW), lh = fs * clamp(T.lineH || 1.25, 0.7, 3), th = lines.length * lh;
    const widths = lines.map((l) => x.measureText(l.s).width), justify = T.align === 'justify', mw = Math.max(1, justify && lines.some((l) => !l.end) ? boxW : 0, ...widths);
    const pad = fs * (T.bgPad == null ? 0.4 : T.bgPad), bw = mw + pad * 2, bh = th + pad * 1.2;
    if (T.bg) {
      x.save(); x.globalAlpha = clamp(o.alpha, 0, 1) * (T.bgOp == null ? 1 : T.bgOp); x.fillStyle = T.bg;
      const rr = T.bgR == null ? Math.min(fs * 0.3, bh / 2) : clamp(T.bgR, 0, 1) * Math.min(bw, bh) / 2, rx = -bw / 2, ry = -th / 2 - pad * 0.6;
      x.beginPath(); x.moveTo(rx + rr, ry); x.arcTo(rx + bw, ry, rx + bw, ry + bh, rr); x.arcTo(rx + bw, ry + bh, rx, ry + bh, rr); x.arcTo(rx, ry + bh, rx, ry, rr); x.arcTo(rx, ry, rx + bw, ry, rr); x.fill(); x.restore();
    }
    const parts = lines.map((l) => (complex ? [l.s] : graphemes(l.s))), total = lines.reduce((s, l) => s + graphemes(l.s).length, 0), vis = Math.ceil(an.chars * total);
    const loop = c.aLoop, per = an.chars < 1 || loop === 'wave' || loop === 'zigzag' || loop === 'rainbow' || an.glitch || (an.stag && an.pin < 1);
    const nWords = Math.max(1, str.split(/\s+/).filter(Boolean).length), shadow = T.shadow ? Object.assign({}, SHADOW, T.shadow) : null;
    let color = T.color;
    /* one pass paints either the shadow or the letters, so a shadow never lands on a neighbouring letter */
    const put = (s, xx, yy, isShadow) => {
      if (T.stroke) { x.lineWidth = (T.strokeW || 3) * k; x.lineJoin = 'round'; x.strokeStyle = T.stroke; x.strokeText(s, xx, yy); }
      x.fillStyle = color; x.fillText(s, xx, yy);
      if (T.underline && !isShadow) { const uw = x.measureText(s).width, uy = yy + fs * 0.14, uh = Math.max(1, fs * 0.07); if (T.stroke) { x.lineWidth = (T.strokeW || 3) * k * 0.6; x.strokeRect(xx, uy, uw, uh); } x.fillRect(xx, uy, uw, uh); }
    };
    const paint = (isShadow) => {
      let gi = 0, wi = 0;
      lines.forEach((l, li) => {
        const y = -th / 2 + (li + 0.5) * lh + fs * 0.32, rtl = isRTL(l.s), spread = justify && !l.end && !per && l.s.indexOf(' ') > 0;
        const lw = spread ? mw : widths[li], sx = T.align === 'left' || (justify && !rtl) ? -mw / 2 : T.align === 'right' || justify ? mw / 2 - lw : -lw / 2;
        x.direction = rtl ? 'rtl' : 'ltr';
        if (!per) {
          if (spread) {
            const words = l.s.split(' '), gap = (mw - words.reduce((s, q) => s + x.measureText(q).width, 0)) / (words.length - 1);
            let at = rtl ? sx + mw : sx; words.forEach((q) => { const qw = x.measureText(q).width; if (rtl) at -= qw; put(q, at, y, isShadow); at += rtl ? -gap : qw + gap; });
          } else put(l.s, sx, y, isShadow);
          return;
        }
        let done = '';
        for (const part of parts[li]) {
          const n = complex ? graphemes(part).length : 1; if (gi >= vis) break;
          let dy = 0, dx = 0, qa = 1; color = T.color;
          if (an.stag && an.pin < 1) { const SP = 1.2, idx = complex ? li / Math.max(1, lines.length - 0.5) : an.stag === 'words' ? wi / Math.max(1, nWords - 0.5) : gi / Math.max(1, total - 1), q = clamp(an.pin * (1 + SP) - idx * SP, 0, 1); qa = clamp(q * 1.6, 0, 1); dy += an.stag === 'rise' ? (1 - o.ease(q)) * fs * 0.7 : an.stag === 'cascade' ? -(1 - o.back(q)) * fs * 0.35 : (1 - o.ease(q)) * fs * 0.3; }
          const ph = complex ? li : gi;
          if (loop === 'rainbow') color = 'hsl(' + Math.round((lt * 120 + ph * 28) % 360) + ',90%,62%)';
          if (loop === 'wave') dy = Math.sin(lt * 6 + ph * 0.6) * fs * 0.18; else if (loop === 'zigzag') dy = o.tri(lt * 1.6 + ph * 0.25) * fs * 0.2;
          if (an.glitch) dx = ((an.jit == null ? 0.5 : an.jit) - 0.5) * fs * 0.3;
          const ga = x.globalAlpha; x.globalAlpha = ga * qa;
          if (complex) { /* keep the line whole so letters stay joined; typing reveals a prefix from the reading edge */
            const s = graphemes(part).slice(0, vis - gi).join('');
            put(s, (rtl ? sx + lw - x.measureText(s).width : sx) + dx, y + dy, isShadow);
          } else put(part, sx + x.measureText(done).width + dx, y + dy, isShadow);
          x.globalAlpha = ga; if (part === ' ') wi++; done += part; gi += n;
        }
      });
      color = T.color;
    };
    if (shadow) {
      x.save(); x.shadowColor = rgba(shadow.color, shadow.op); x.shadowBlur = shadow.blur * k * o.scale; x.shadowOffsetX = shadow.dx * k * o.scale; x.shadowOffsetY = shadow.dy * k * o.scale; paint(true); x.restore();
    }
    if (T.glow) { x.shadowColor = T.glow; x.shadowBlur = fs * 0.6; }
    paint(false);
    x.restore();
    return { cx, cy, w: bw * o.scale, h: bh * o.scale, r: o.rot + an.rot };
  }

  /* ---------- styles (F300, F301) ---------- */
  const ANIM_KEYS = ['aIn', 'aOut', 'aLoop', 'aDur'];
  const styleOf = (c) => { const t = JSON.parse(JSON.stringify(c.text)); delete t.str; const a = {}; ANIM_KEYS.forEach((k) => { if (c[k] != null) a[k] = c[k]; }); return { text: t, anim: a }; };
  const applyStyle = (c, st) => { c.text = Object.assign(JSON.parse(JSON.stringify(st.text)), { str: c.text.str }); Object.assign(c, st.anim); };
  function applyToAll(p, src) { const st = styleOf(src); let n = 0; p.tracks.forEach((tr) => { if (tr.locked) return; tr.clips.forEach((c) => { if (c.type === 'text' && c !== src) { applyStyle(c, st); n++; } }); }); return n; }
  const KEY = 'genesis.textStyles';
  const saved = () => { try { const v = JSON.parse(root.localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((s) => s && s.name && s.text) : []; } catch (_) { return []; } };
  function store(list) { try { root.localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (_) { return false; } }
  const saveStyle = (c, name) => store(saved().filter((s) => s.name !== name).concat(Object.assign({ name }, styleOf(c))));
  const removeStyle = (name) => store(saved().filter((s) => s.name !== name));

  /* ---------- bundled fonts (F270), loaded only when used ---------- */
  const DIR = 'assets/textfonts/', jobs = new Map();
  const list = () => root.EdFontList || [];
  const family = (name) => 'GF ' + name;
  const cssFor = (name) => '"' + family(name) + '", sans-serif';
  const bundledName = (css) => { const m = /^"GF ([^"]+)"/.exec(css || ''); return m ? m[1] : null; };
  function load(name) {
    if (jobs.has(name)) return jobs.get(name).p;
    const f = list().find((q) => q[0] === name), job = { done: false, p: null }; jobs.set(name, job);
    if (!f || !root.FontFace || !root.document) { job.done = true; return (job.p = Promise.resolve(false)); }
    job.p = Promise.all(f[2].map((r) => { const face = new root.FontFace(family(name), 'url(' + DIR + r[1] + ')', Object.assign({ weight: String(r[0]) }, r[2] ? { unicodeRange: r[2] } : {})); root.document.fonts.add(face); return face.load(); }))
      .then(() => true).catch(() => false).then((ok) => { job.done = true; if (!ok) jobs.delete(name); return ok; }); /* a failed download is retried next time */
    return job.p;
  }
  const isLoaded = (css) => { const n = bundledName(css); return !n || !!(jobs.get(n) && jobs.get(n).done); };
  function ready(p) { const names = new Set(); p.tracks.forEach((tr) => tr.clips.forEach((c) => { if (c.type === 'text') { const n = bundledName(c.text.font); if (n) names.add(n); } })); return Promise.all(Array.from(names, load)); }

  root.EdText = { CASES, SHADOW, applyCase, wrap, graphemes, isRTL, isComplex, parseHex, draw, styleOf, applyStyle, applyToAll, saved, saveStyle, removeStyle, list, cssFor, bundledName, load, isLoaded, ready };
})(typeof window !== 'undefined' ? window : globalThis);
