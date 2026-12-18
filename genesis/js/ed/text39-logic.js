/* Step 3.9 pure logic (Node-tested): vertical text columns, tracked-offset maths, and the generated text template pack (F299). */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter() : null;
  const graphemes = (s) => (seg ? Array.from(seg.segment(String(s)), (g) => g.segment) : Array.from(String(s)));
  const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uff00-\uffef]/;

  /* F292: 'stack' puts each letter under the last (columns follow the lines you typed); 'turn' turns the whole text a quarter turn.
     Columns run right to left for Chinese, Japanese and Korean, left to right otherwise. Returns [{ str, off }] with off in column pitches from centre. */
  function columns(str, dir) {
    const lines = String(str == null ? '' : str).split('\n'), n = lines.length, rtl = dir === 'rtl' || (dir !== 'ltr' && CJK.test(str));
    return lines.map((l, i) => ({ str: graphemes(l).map((g) => (/^\s+$/.test(g) ? '\u00A0' : g)).join('\n'), off: (rtl ? (n - 1) / 2 - i : i - (n - 1) / 2) }));
  }
  const columnPitch = (size, lineH) => size * 1.05 * clamp(lineH || 1.25, 0.7, 3) * 1.05;

  /* F309: a track is [{ t, dx, dy, s }] in canvas fractions, relative to the first frame. Linear between samples, held outside. */
  function trackAt(track, t) {
    if (!track || !track.length) return { dx: 0, dy: 0, s: 1 };
    if (t <= track[0].t) return { dx: track[0].dx, dy: track[0].dy, s: track[0].s };
    const l = track[track.length - 1]; if (t >= l.t) return { dx: l.dx, dy: l.dy, s: l.s };
    let lo = 0, hi = track.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (track[m].t <= t) lo = m; else hi = m; }
    const a = track[lo], b = track[hi], u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
    return { dx: a.dx + (b.dx - a.dx) * u, dy: a.dy + (b.dy - a.dy) * u, s: a.s + (b.s - a.s) * u };
  }
  /* pixel move of the subject in the source frame -> fraction of the canvas */
  function toCanvas(r, frameW, frameH, box, crop, flipX, flipY, cw, ch) {
    const cr = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, crop), vw = Math.max(1e-6, 1 - cr.l - cr.r), vh = Math.max(1e-6, 1 - cr.t - cr.b);
    return { dx: (flipX ? -1 : 1) * r.dx / (frameW * vw) * box.w / cw, dy: (flipY ? -1 : 1) * r.dy / (frameH * vh) * box.h / ch, s: r.s == null ? 1 : r.s };
  }

  /* F299: the template pack. Every entry is a finished look (style, motion, position) from a recipe x bundled font x palette. */
  const PALETTES = [
    { n: 'Snow', fg: '#FFFFFF', ac: '#D6AD70', dk: '#111111' }, { n: 'Gold', fg: '#FFD36B', ac: '#7A4A00', dk: '#1A1205' }, { n: 'Cyan', fg: '#7DF9FF', ac: '#0A3D62', dk: '#06121A' },
    { n: 'Magenta', fg: '#FF4FD8', ac: '#4A0A3D', dk: '#14040F' }, { n: 'Lime', fg: '#B8FF3D', ac: '#1F4D00', dk: '#0B1400' }, { n: 'Sunset', fg: '#FF8A4C', ac: '#5A1D00', dk: '#1A0A04' },
    { n: 'Royal', fg: '#8FA2FF', ac: '#1B2A8A', dk: '#0A0F2A' }, { n: 'Rose', fg: '#FFB3C7', ac: '#8A1E45', dk: '#2A0A15' }, { n: 'Ink', fg: '#111111', ac: '#FFFFFF', dk: '#FFFFFF' }
  ];
  const css = (f, fall) => '"GF ' + f + '", ' + (fall || 'sans-serif');
  const RECIPES = [
    { cat: 'Titles', fonts: ['Bebas Neue', 'Anton', 'Archivo Black', 'Alfa Slab One', 'Russo One'], str: 'BIG TITLE', y: 0, aIn: 'cascade', aOut: 'fade', aLoop: 'none', aDur: 0.8, t: (p) => ({ size: 44, color: p.fg, stroke: p.dk, strokeW: 4, bold: true }) },
    { cat: 'Lower thirds', fonts: ['Montserrat', 'Poppins', 'Oswald', 'Barlow', 'Work Sans'], str: 'Name Surname', y: 0.34, aIn: 'slide', aOut: 'fade', aLoop: 'none', aDur: 0.5, t: (p) => ({ size: 22, color: p.dk, bg: p.fg, bgOp: 1, bold: true, align: 'left' }) },
    { cat: 'Captions', fonts: ['Inter', 'Roboto', 'Nunito', 'Lato', 'DM Sans'], str: 'Your caption goes here', y: 0.36, aIn: 'words', aOut: 'none', aLoop: 'none', aDur: 0.9, t: (p) => ({ size: 20, color: p.fg, bg: '#000000', bgOp: 0.6, bold: true }) },
    { cat: 'Neon', fonts: ['Orbitron', 'Audiowide', 'Monoton', 'Bungee', 'Righteous'], str: 'NEON', y: -0.1, aIn: 'fade', aOut: 'fade', aLoop: 'pulse', aDur: 0.5, t: (p) => ({ size: 40, color: '#FFFFFF', glow: p.fg, bold: true }) },
    { cat: 'Outline', fonts: ['Bangers', 'Titan One', 'Luckiest Guy', 'Passion One', 'Staatliches'], str: 'OUTLINE', y: 0, aIn: 'pop', aOut: 'pop', aLoop: 'none', aDur: 0.45, t: (p) => ({ size: 42, color: p.dk, stroke: p.fg, strokeW: 4, bold: true }) },
    { cat: 'Quotes', fonts: ['Playfair Display', 'Lora', 'Cormorant Garamond', 'EB Garamond', 'DM Serif Display'], str: '\u201CA line worth remembering\u201D', y: 0, aIn: 'words', aOut: 'fade', aLoop: 'none', aDur: 1.2, fall: 'serif', t: (p) => ({ size: 26, color: p.fg, italic: true, bold: false }) },
    { cat: 'Boxes', fonts: ['Rubik', 'Outfit', 'Space Grotesk', 'Sora', 'Manrope'], str: 'Label', y: 0, aIn: 'pop', aOut: 'fade', aLoop: 'none', aDur: 0.4, t: (p) => ({ size: 30, color: p.dk, bg: p.fg, bgOp: 1, bold: true }) },
    { cat: 'Pills', fonts: ['Fredoka', 'Baloo 2', 'Quicksand', 'Nunito', 'Poppins'], str: 'NEW', y: -0.3, aIn: 'bounce', aOut: 'pop', aLoop: 'none', aDur: 0.5, t: (p) => ({ size: 24, color: p.ac === '#FFFFFF' ? '#111111' : '#FFFFFF', bg: p.ac, bgOp: 1, bold: true }) },
    { cat: 'Social', fonts: ['Anton', 'Bebas Neue', 'Teko', 'Archivo Black', 'Bangers'], str: 'WAIT FOR IT', y: 0, aIn: 'bounce', aOut: 'fade', aLoop: 'none', aDur: 0.6, t: (p) => ({ size: 38, color: p.fg, stroke: p.ac, strokeW: 5, bold: true }) },
    { cat: 'Retro', fonts: ['Press Start 2P', 'Special Elite', 'Black Ops One', 'Rubik Mono One', 'Chewy'], str: 'RETRO', y: 0, aIn: 'glitch', aOut: 'fade', aLoop: 'none', aDur: 0.6, t: (p) => ({ size: 32, color: p.fg, stroke: p.ac, strokeW: 2, glow: p.ac, spacing: 4, case: 'upper', bold: true }) },
    { cat: 'Handwritten', fonts: ['Caveat', 'Pacifico', 'Dancing Script', 'Satisfy', 'Shadows Into Light'], str: 'Dear you,', y: 0, aIn: 'type', aOut: 'fade', aLoop: 'none', aDur: 1, fall: 'cursive', t: (p) => ({ size: 34, color: p.fg, bold: false }) },
    { cat: 'Vertical', fonts: ['Cinzel', 'Oswald', 'Josefin Sans', 'Montserrat', 'Raleway'], str: 'VERTICAL', y: 0, aIn: 'fade', aOut: 'fade', aLoop: 'none', aDur: 0.6, t: (p) => ({ size: 30, color: p.fg, stroke: p.dk, strokeW: 3, bold: true, vert: 'stack', spacing: 2 }) }
  ];
  function templates() {
    const out = [];
    RECIPES.forEach((r) => r.fonts.forEach((f) => PALETTES.forEach((p) => {
      out.push({ id: (r.cat + '-' + f + '-' + p.n).toLowerCase().replace(/[^a-z0-9]+/g, '-'), n: r.cat + ' \u00B7 ' + f + ' \u00B7 ' + p.n, cat: r.cat, str: r.str, t: Object.assign({ font: css(f, r.fall) }, r.t(p)), aIn: r.aIn, aOut: r.aOut, aLoop: r.aLoop, aDur: r.aDur, y: r.y });
    })));
    return out;
  }
  const api = { columns, columnPitch, trackAt, toCanvas, templates, PALETTES, RECIPES, graphemes, CJK };
  root.EdText39 = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
