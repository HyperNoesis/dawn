/* Extra text templates: 16 styles x 9 layouts = 144 ready titles using the bundled fonts. */
(function (root) {
  'use strict';
  const M = root.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null); if (!M) return;
  const F = (n) => '"GF ' + n + '", sans-serif';
  const STYLES = [
    ['Gold', { font: 'Bebas Neue', color: '#D6AD70', stroke: '#17130D', strokeW: 3 }],
    ['Editorial', { font: 'Playfair Display', color: '#F4F0E8', bold: true, shadow: true }],
    ['Street', { font: 'Permanent Marker', color: '#FFE14D', stroke: '#111111', strokeW: 4 }],
    ['Tech', { font: 'Orbitron', color: '#7DF9FF', glow: '#00B8D4' }],
    ['Luxe', { font: 'Cinzel', color: '#EBD9B4' }],
    ['Comic', { font: 'Bangers', color: '#FFFFFF', stroke: '#FF2D55', strokeW: 5 }],
    ['Poster', { font: 'Anton', color: '#FFFFFF', stroke: '#000000', strokeW: 3 }],
    ['Script', { font: 'Pacifico', color: '#FF9EC4', stroke: '#3a0d22', strokeW: 3 }],
    ['Arcade', { font: 'Press Start 2P', color: '#9CFFB0', stroke: '#06210f', strokeW: 3 }],
    ['Clean', { font: 'Inter', color: '#FFFFFF' }],
    ['Ink', { font: 'Archivo Black', color: '#111111', bg: '#FFFFFF', bgOp: 1 }],
    ['Sunset', { font: 'Lobster', color: '#FFB35C', stroke: '#4a1500', strokeW: 3 }],
    ['Night', { font: 'Righteous', color: '#C7B8FF', glow: '#6E4BFF' }],
    ['Type', { font: 'Special Elite', color: '#EDE6D6', bg: '#000000', bgOp: 0.55 }],
    ['Handmade', { font: 'Caveat', color: '#FFFFFF', stroke: '#17130D', strokeW: 2 }],
    ['Alert', { font: 'Oswald', color: '#FFFFFF', bg: '#D7263D', bgOp: 1 }]
  ];
  /* [layout, sample words, size, y, aIn, aOut, aLoop, extra text settings] */
  const LAYOUTS = [
    ['title', 'YOUR TITLE', 42, 0, 'rise', 'fade', 'none', {}],
    ['name tag', 'Name Surname', 24, 0.32, 'slide', 'fade', 'none', { align: 'left' }],
    ['caption', 'Say it in one line', 20, 0.37, 'words', 'none', 'none', {}],
    ['hook', 'Wait for it…', 34, -0.28, 'pop', 'fade', 'pulse', {}],
    ['chapter', 'Part 1', 28, -0.38, 'cascade', 'fade', 'none', {}],
    ['quote', '“Start before you feel ready”', 27, 0, 'words', 'fade', 'none', {}],
    ['price', 'Only today', 38, 0.18, 'bounce', 'pop', 'shake', {}],
    ['outro', 'Follow for more', 30, 0.1, 'rise', 'fade', 'wave', {}],
    ['countdown', '3', 80, 0, 'pop', 'pop', 'pulse', {}]
  ];
  const have = new Set(M.TEXT_TEMPLATES.map((t) => t.n));
  STYLES.forEach(([style, st]) => LAYOUTS.forEach(([layout, str, size, y, aIn, aOut, aLoop, extra]) => {
    const n = style + ' ' + layout, wide = st.font === 'Press Start 2P' || st.font === 'Orbitron';
    const t = Object.assign({ size: wide ? Math.round(size * 0.62) : size, bold: true }, st, extra, { font: F(st.font) });
    if (!have.has(n)) M.TEXT_TEMPLATES.push({ n, str, t, aIn, aOut, aLoop, aDur: 0.6, y, group: style });
  }));
})(typeof window !== 'undefined' ? window : globalThis);
