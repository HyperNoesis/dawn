/* Extra original content: filters, text styles, text templates and project templates. Pure data pushed into the existing lists. */
(function (root) {
  'use strict';
  const M = root.EdModel; if (!M) return;
  const K = ['br', 'co', 'sa', 'te', 'ti', 'fa', 'vi', 'gr', 'sh', 'hl', 'vb', 'sep'];
  /* id|name|br co sa te ti fa vi gr sh hl vb */
  [  'matte|Matte|4 -12 -8 0 0 35 0 0 12 -8 0',
    'crisp|Crisp|3 22 8 0 0 0 0 0 -8 8 20', 'moody|Moody|-10 20 -18 -10 0 8 35 0 -15 -10 0', 'sunkissed|Sunkissed|8 6 18 55 8 8 0 0 10 6 12',
    'arctic|Arctic|6 8 -10 -55 0 6 0 0 0 10 0', 'forest|Forest|-3 10 10 -8 -30 5 20 0 -8 0 12', 'rose|Rose|5 0 6 8 35 12 0 0 8 0 8',
    'noirhard|Hard Noir|-4 45 -100 0 0 0 40 25 -20 10 0', 'silver|Silver|6 8 -100 0 0 18 0 0 12 0 0', 'vhs|Tape 90s|4 -6 -12 10 10 28 18 45 10 -12 0',
    'film400|Film 400|2 10 -6 12 -4 16 12 30 6 -10 0', 'foodie|Foodie|7 14 24 22 0 0 10 0 6 -5 20', 'night|Night Lift|16 -6 6 -12 0 6 0 0 35 -18 10',
 'urban|Urban|-2 24 -22 -18 0 10 22 8 -10 0 0', 'pastel|Pastel|12 -18 -10 6 10 30 0 0 20 -10 14',
    'lagos|Lagos Gold|5 12 16 38 4 4 16 0 4 -6 18', 'sunset|Sunset|0 12 22 48 24 6 22 0 -6 -4 10', 'bleach|Bleach|6 34 -55 0 0 0 12 12 -14 14 0',
    'emerald|Emerald|0 14 14 -20 -40 4 18 0 -6 0 10', 'berry|Berry|0 14 16 -14 42 4 18 0 -6 0 10', 'clearsky|Clear Sky|6 10 14 -24 0 0 0 0 6 -16 24'
  ].forEach((row) => { const [id, n, v] = row.split('|'), a = {}; v.split(' ').forEach((x, i) => { if (+x) a[K[i]] = +x; }); if (!M.FILTERS.some((f) => f.id === id)) M.FILTERS.push({ id, n, a }); });

  const F = { i: 'Impact, Haettenschweiler, sans-serif', s: 'Georgia, serif', m: 'ui-monospace, Menlo, monospace' };
  const st = (color, o) => Object.assign({ color, stroke: '', bg: '', bold: true }, o);
  const box = (color, bg, o) => st(color, Object.assign({ bg, bgOp: 1 }, o));
  const line = (color, stroke, w, o) => st(color, Object.assign({ stroke, strokeW: w }, o));
  const glow = (color, g) => st(color, { glow: g });
  [['Outline', line('#ffffff', '#000000', 5)], ['Yellow pop', line('#FFD60A', '#000000', 5, { font: F.i })], ['Red alert', box('#ffffff', '#E5202E')], ['Blue tag', box('#ffffff', '#0A66FF')],
    ['Green tag', box('#06210F', '#3DF58A')], ['Black box', box('#ffffff', '#000000')], ['Highlighter', box('#111111', '#FFF45C')], ['Glass', st('#ffffff', { bg: '#000000', bgOp: 0.35 })],
    ['Pink glow', glow('#ffffff', '#FF2D95')], ['Lime glow', glow('#F4FFE0', '#A6FF00')], ['Fire', line('#FFB000', '#B3200C', 4, { font: F.i })], ['Ice', line('#E8FBFF', '#1B78B8', 4)],
    ['Luxury', st('#E9D3A1', { font: F.s, bold: false })], ['Editorial', line('#111111', '#ffffff', 4, { font: F.s, italic: true })], ['Terminal', st('#4CFF6A', { font: F.m })],
    ['Candy', line('#FF5FA2', '#ffffff', 5)], ['Royal', line('#ffffff', '#5B2BE0', 5)], ['Shadow gold', line('#FFD27A', '#2B1A00', 6, { font: F.i })]
  ].forEach(([n, t]) => { if (!M.TEXT_PRESETS.some((p) => p.n === n)) M.TEXT_PRESETS.push({ n, t }); });

  const tp = (n, str, size, t, aIn, aOut, aLoop, y) => ({ n, str, t: Object.assign({ size }, t), aIn, aOut, aLoop, aDur: 0.7, y });
  [tp('Hook', 'WAIT FOR IT', 40, line('#FFD60A', '#000000', 5, { font: F.i }), 'pop', 'fade', 'pulse', -0.28), tp('POV', 'POV: you finally did it', 24, box('#111111', '#ffffff'), 'rise', 'fade', 'none', -0.3),
    tp('Part 2', 'PART 2', 34, box('#ffffff', '#E5202E', { font: F.i }), 'slide', 'slide', 'none', -0.36), tp('Follow', 'Follow for more', 24, box('#ffffff', '#0A66FF'), 'bounce', 'fade', 'pulse', 0.3),
    tp('Price', '₦25,000', 40, line('#3DF58A', '#06210F', 5, { font: F.i }), 'pop', 'pop', 'none', 0.1), tp('Sale', 'BIG SALE', 46, box('#ffffff', '#E5202E', { font: F.i }), 'glitch', 'fade', 'shake', -0.1),
    tp('New in', 'NEW IN', 36, st('#E9D3A1', { font: F.s, bold: false }), 'cascade', 'fade', 'none', -0.25), tp('Before', 'BEFORE', 30, box('#ffffff', '#000000'), 'fade', 'fade', 'none', -0.34),
    tp('After', 'AFTER', 30, box('#06210F', '#3DF58A'), 'fade', 'fade', 'none', -0.34), tp('Step', 'Step 1', 30, box('#111111', '#FFF45C'), 'slide', 'fade', 'none', -0.3),
    tp('Did you know', 'Did you know?', 30, line('#ffffff', '#5B2BE0', 5), 'type', 'fade', 'none', -0.22), tp('Question', 'What would you do?', 28, line('#ffffff', '#000000', 5), 'words', 'fade', 'wave', 0.2),
    tp('Location', '📍 Lagos, Nigeria', 22, st('#ffffff', { bg: '#000000', bgOp: 0.55 }), 'slide', 'slide', 'none', 0.34), tp('Date', 'DECEMBER 2026', 22, st('#4CFF6A', { font: F.m }), 'type', 'fade', 'none', 0.34),
    tp('Chapter', 'Chapter One', 36, st('#ffffff', { font: F.s, italic: true, bold: false }), 'fade', 'fade', 'none', 0), tp('The end', 'THE END', 44, line('#ffffff', '#000000', 4, { font: F.i }), 'rise', 'fade', 'none', 0),
    tp('Wow', 'WOW!', 56, line('#FF5FA2', '#ffffff', 6, { font: F.i }), 'bounce', 'pop', 'zigzag', -0.1), tp('Tip', '💡 Pro tip', 28, box('#111111', '#FFF45C'), 'pop', 'fade', 'blink', -0.3),
    tp('Order', 'DM to order', 28, box('#ffffff', '#1FA855'), 'bounce', 'fade', 'pulse', 0.32), tp('Link', 'Link in bio ⬇️', 26, box('#111111', '#ffffff'), 'rise', 'fade', 'pulse', 0.3)
  ].forEach((t) => { if (!M.TEXT_TEMPLATES.some((x) => x.n === t.n)) M.TEXT_TEMPLATES.push(t); });

  const V = root.EdVersions; if (!V || !V.BUILTIN) return;
  const byName = (n) => M.TEXT_TEMPLATES.find((t) => t.n === n);
  const layer = (name, start, dur, str) => { const c = M.templateClip(0, byName(name)); c.start = start; c.dur = dur; if (str) c.text.str = str; const o = M.clone(c); delete o.id; return o; };
  /* id, name, ratio, shot count, seconds each, filter, transition, text layers */
  [['b-hooktalk', 'Hook + talking', '9:16', 3, 4, 'crisp', 'zoom', [['Hook', 0.2, 2.2], ['Follow', 9.5, 2.3]]], ['b-product', 'Product ad', '9:16', 4, 2.5, 'foodie', 'slideL', [['New in', 0.2, 2], ['Price', 5, 2.4], ['Order', 7.6, 2.2]]],
    ['b-beforeafter', 'Before and after', '9:16', 2, 3, 'clearsky', 'white', [['Before', 0.2, 2.6], ['After', 3.2, 2.6]]], ['b-steps', 'Three steps', '9:16', 3, 3.5, 'sunkissed', 'slideL', [['Step', 0.2, 2.4, 'Step 1'], ['Step', 3.7, 2.4, 'Step 2'], ['Step', 7.2, 2.4, 'Step 3']]],
    ['b-travel', 'Travel dump', '9:16', 6, 1.5, 'tealorange', 'black', [['Location', 0.2, 3]]], ['b-sale', 'Flash sale', '1:1', 3, 2, 'crisp', 'zoom', [['Sale', 0.1, 2], ['Link', 3.8, 2]]],
    ['b-story', 'Story time', '9:16', 4, 4, 'film400', 'black', [['POV', 0.2, 3], ['The end', 13, 2.8]]], ['b-food', 'Food reel', '9:16', 5, 2, 'foodie', 'zoom', [['Wow', 0.2, 1.6], ['Order', 7.5, 2.3]]],
    ['b-youtube', 'Video intro 16:9', '16:9', 3, 3, 'tealorange', 'black', [['Chapter', 0.4, 2.4], ['Follow', 6.2, 2.4]]]
  ].forEach(([id, name, ratio, n, dur, filter, tr, layers]) => {
    if (V.BUILTIN.some((t) => t.id === id)) return;
    V.BUILTIN.push({ id, name, ratio, fps: 30, bg: { type: 'blur', color: '#000000' }, skipped: 0, created: 0,
      slots: Array.from({ length: n }, (_, i) => Object.assign({ type: 'video', dur, fit: 'fill', filter: { id: filter, k: 70 } }, i ? { tr: { type: tr, dur: 0.4 } } : {})),
      layers: layers.map((l) => layer(...l)) });
  });
})(typeof window !== 'undefined' ? window : globalThis);
