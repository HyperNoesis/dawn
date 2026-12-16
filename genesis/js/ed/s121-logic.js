/* Step 1.21 (beat-CapCut items): the pure logic. No DOM, unit-tested in Node (tools/unit/s121.test.js).
   seeded randomness (B21), filler and retake finding (B10), shortcut keymap (B12), safe areas (B16), saver policy (B32), model list (B30). */
(function (g) {
  'use strict';

  /* ---------- B21: the same project time must always draw the same pixels ---------- */
  /* Deterministic generator for (timeline time, key). Preview and export pass the same t, so "random" shake and glitch match. */
  function rng(t, key) {
    let h = 2166136261 ^ Math.floor(t * 60 + 1e-6);
    const s = String(key || '');
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    let a = h >>> 0;
    return function () { /* mulberry32 */
      a = (a + 0x6d2b79f5) >>> 0;
      let v = Math.imul(a ^ (a >>> 15), 1 | a);
      v ^= v + Math.imul(v ^ (v >>> 7), 61 | v);
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- B10: fillers and retakes. Words are [{ i, text, start, end }] as EdTranscript.forClip returns them. ---------- */
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}']+/gu, '');
  const FILLERS = new Set(['um', 'umm', 'ummm', 'uh', 'uhh', 'uhm', 'erm', 'er', 'ehm', 'hmm', 'hmmm', 'mmm', 'mm']);
  /* Only counted when the speaker pauses or a comma follows, so "do you know him" is left alone. */
  const PHRASES = [['you', 'know'], ['i', 'mean']];
  const STUTTER = new Set(['the', 'a', 'an', 'i', 'and', 'to', 'we', 'it', 'so', 'of', 'my', 'is', 'but', 'in', 'he', 'she', 'they', 'you']);
  const gapAfter = (w, i) => (w[i + 1] ? w[i + 1].start - w[i].end : Infinity);

  function findFillers(words) {
    const out = new Set(), t = words.map((w) => norm(w.text));
    t.forEach((x, k) => { if (FILLERS.has(x)) out.add(words[k].i); });
    PHRASES.forEach((ph) => {
      for (let k = 0; k + ph.length <= t.length; k++) {
        if (!ph.every((p, j) => t[k + j] === p)) continue;
        const last = k + ph.length - 1;
        const paused = /[,…]$/.test(words[last].text.trim()) || (words[last + 1] && gapAfter(words, last) >= 0.25);
        if (paused) for (let j = k; j <= last; j++) out.add(words[j].i);
      }
    });
    return out;
  }

  /* A retake is a sentence started again: the same opening words (3 or more) come back shortly after. The earlier try is picked,
     up to where the new one starts. A doubled small word ("the the") is a stutter; the first one is picked. */
  function findRetakes(words) {
    const out = new Set(), t = words.map((w) => norm(w.text));
    for (let k = 0; k < t.length; k++) {
      if (out.has(words[k].i)) continue;
      if (t[k] && t[k] === t[k + 1] && STUTTER.has(t[k])) { out.add(words[k].i); continue; }
      for (let j = k + 1; j < t.length && j - k <= 24; j++) {
        if (j - k > 10 && gapAfter(words, j - 1) < 0.6) continue; /* further off, it only counts as a restart after a pause */
        let n = 0; while (k + n < j && j + n < t.length && t[k + n] && t[k + n] === t[j + n]) n++;
        if (n >= 3) { for (let x = k; x < j; x++) out.add(words[x].i); k = j - 1; break; }
      }
    }
    return out;
  }

  /* ---------- B12: shortcuts ---------- */
  const DEFAULT_KEYS = {
    play: ['space'], split: ['s'], del: ['delete', 'backspace'], marker: ['m'], fit: ['f'], back1: ['j'], pause: ['k'], playf: ['l'],
    prevframe: ['arrowleft'], nextframe: ['arrowright'], zoomin: ['+', '='], zoomout: ['-', '_'],
    undo: ['mod+z'], redo: ['mod+shift+z', 'mod+y'], copy: ['mod+c'], paste: ['mod+v'], export: ['mod+e'], palette: ['mod+k'], help: ['?'],
    splitall: ['shift+s'], cut: ['mod+x'], ripple: ['shift+delete', 'shift+backspace'], disable: ['shift+d'], group: ['mod+g'], ungroup: ['mod+shift+g'], link: ['mod+l'],
    rangein: ['i'], rangeout: ['o'], rangeclear: ['alt+x'], prevcut: ['arrowup'], nextcut: ['arrowdown'], magnet: ['n'], blade: ['b'], loop: ['mod+shift+l'], history: ['mod+h']
  };
  const RESERVED = new Set(['escape', 'tab', 'enter', 'shift', 'control', 'alt', 'meta']);
  /* One spelling per key press. Shift is only recorded for letters and named keys: "?" and "+" already include it. */
  function comboOf(e) {
    let k = String(e.key || '').toLowerCase(); if (!k) return '';
    if (k === ' ' || k === 'spacebar') k = 'space';
    if (RESERVED.has(k)) return '';
    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('mod');
    if (e.altKey) parts.push('alt');
    if (e.shiftKey && (k.length > 1 || /\p{L}/u.test(k))) parts.push('shift');
    parts.push(k);
    return parts.join('+');
  }
  /* overrides: { commandId: [combos] }. An empty array means "no shortcut". */
  function keymap(overrides) {
    const m = {}; Object.keys(DEFAULT_KEYS).forEach((id) => { m[id] = DEFAULT_KEYS[id].slice(); });
    Object.keys(overrides || {}).forEach((id) => { if (Array.isArray(overrides[id])) m[id] = overrides[id].filter((c) => typeof c === 'string'); });
    return m;
  }
  function commandFor(map, combo) { if (!combo) return null; for (const id of Object.keys(map)) if (map[id].includes(combo)) return id; return null; }
  /* Give `combo` to `id`, taking it away from whoever had it. Returns { overrides, taken }. */
  function assign(overrides, id, combo) {
    const map = keymap(overrides), next = Object.assign({}, overrides); let taken = null;
    Object.keys(map).forEach((o) => { if (o !== id && map[o].includes(combo)) { taken = o; next[o] = map[o].filter((c) => c !== combo); } });
    next[id] = combo ? [combo] : [];
    return { overrides: next, taken };
  }
  const NAMES = { mod: 'Ctrl', shift: 'Shift', alt: 'Alt', space: 'Space', arrowleft: 'Left', arrowright: 'Right', arrowup: 'Up', arrowdown: 'Down', delete: 'Delete', backspace: 'Backspace' };
  const label = (combo) => combo.split(/\+(?!$)/).map((p) => NAMES[p] || p.toUpperCase()).join(' + ');
  const filterCommands = (list, q) => { const w = String(q || '').toLowerCase().split(/\s+/).filter(Boolean); return list.filter((c) => { const s = (c.label + ' ' + (c.keywords || '')).toLowerCase(); return w.every((x) => s.includes(x)); }); };

  /* ---------- B16: where each app draws its own buttons and text, as fractions of the frame. Approximate: apps change their layout. ---------- */
  const PLATFORMS = [
    { id: 'tiktok', name: 'TikTok', ratio: '9:16', zones: [[0, 0, 1, 0.08, 'Tabs'], [0.84, 0.42, 0.16, 0.37, 'Buttons'], [0, 0.79, 1, 0.21, 'Caption and menu']] },
    { id: 'reels', name: 'Reels', ratio: '9:16', zones: [[0, 0, 1, 0.11, 'Header'], [0.86, 0.45, 0.14, 0.33, 'Buttons'], [0, 0.78, 1, 0.22, 'Caption and menu']] },
    { id: 'shorts', name: 'Shorts', ratio: '9:16', zones: [[0, 0, 1, 0.1, 'Header'], [0.85, 0.4, 0.15, 0.4, 'Buttons'], [0, 0.8, 1, 0.2, 'Title and menu']] },
    { id: 'youtube', name: 'YouTube', ratio: '16:9', zones: [[0, 0, 1, 0.1, 'Title bar'], [0, 0.86, 1, 0.14, 'Player controls']] }
  ];
  const platform = (id) => PLATFORMS.find((p) => p.id === id) || null;
  /* box = { cx, cy, w, h, r(deg) } in canvas pixels. Returns the names of zones hiding more than 4% of it. */
  function covered(box, p, W, H) {
    if (!box || !p || !(box.w > 0) || !(box.h > 0)) return [];
    const a = (box.r || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const bw = box.w * c + box.h * s, bh = box.w * s + box.h * c, x0 = box.cx - bw / 2, y0 = box.cy - bh / 2;
    return p.zones.filter(([zx, zy, zw, zh]) => {
      const ox = Math.min(x0 + bw, (zx + zw) * W) - Math.max(x0, zx * W), oy = Math.min(y0 + bh, (zy + zh) * H) - Math.max(y0, zy * H);
      return ox > 0 && oy > 0 && ox * oy > bw * bh * 0.04;
    }).map((z) => z[4]);
  }

  /* ---------- B32: saver ---------- */
  const SAVER_LONG = 640, FULL_LONG = 1280, SAVER_FPS = 24;
  /* mode 'on' | 'off' | 'auto'. In auto: a low battery that is not charging, or a phone that cannot keep up. */
  function saverActive(mode, s) {
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    const st = s || {};
    return !!(st.slow || st.hot || (st.level != null && st.level <= 0.2 && !st.charging));
  }
  /* Frame gaps in ms while playing. Slow when the typical gap is worse than about 20 fps. */
  function isSlow(gaps) { if (!gaps || gaps.length < 40) return false; const s = gaps.slice().sort((a, b) => a - b); return s[s.length >> 1] > 50; }

  /* ---------- B30: every model the editor can download, with the size shown before it starts ---------- */
  const MODELS = {
    'captions-tiny': { name: 'Speech model (fast) and its engine', mb: 60 },
    'captions-base': { name: 'Speech model (better) and its engine', mb: 95 },
    'cutout-preview': { name: 'Cutout model and engine', mb: 8 },
    'cutout-export': { name: 'Export-quality cutout model', mb: 8 }
  };

  const api = { rng, norm, findFillers, findRetakes, DEFAULT_KEYS, comboOf, keymap, commandFor, assign, label, filterCommands, PLATFORMS, platform, covered, SAVER_LONG, FULL_LONG, SAVER_FPS, saverActive, isSlow, MODELS };
  g.Ed121 = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
