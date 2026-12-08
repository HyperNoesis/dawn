/* Genesis Editor Pro: model. Pure logic, no DOM, unit-testable in Node. */
(function (root) {
  'use strict';
  const uid = (p) => (p || 'id') + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const RATIOS = [
    { id: '9:16', w: 9, h: 16, n: 'TikTok / Reels' }, { id: '16:9', w: 16, h: 9, n: 'YouTube' },
    { id: '1:1', w: 1, h: 1, n: 'Square' }, { id: '4:5', w: 4, h: 5, n: 'Feed' },
    { id: '3:4', w: 3, h: 4, n: 'Portrait' }, { id: '4:3', w: 4, h: 3, n: 'Classic' }, { id: '21:9', w: 21, h: 9, n: 'Cinema' }
  ];
  const ratioOf = (id) => RATIOS.find((r) => r.id === id) || RATIOS[0];

  /* ---------- catalogs ---------- */
  const FILTERS = [
    { id: 'none', n: 'Original', a: {} },
    { id: 'vivid', n: 'Vivid', a: { co: 12, sa: 35 } },
    { id: 'warm', n: 'Golden', a: { te: 45, sa: 10, br: 4 } },
    { id: 'cool', n: 'Frost', a: { te: -45, co: 6 } },
    { id: 'cine', n: 'Cinema', a: { co: 20, sa: -10, te: -15, vi: 35 } },
    { id: 'noir', n: 'Noir', a: { gray: 100, co: 25, vi: 30 } },
    { id: 'fade', n: 'Faded', a: { fa: 35, sa: -20, co: -10 } },
    { id: 'retro', n: 'Retro', a: { sep: 45, te: 25, gr: 30, vi: 25 } },
    { id: 'dream', n: 'Dream', a: { br: 8, bl: 8, sa: 15, fa: 12 } },
    { id: 'punch', n: 'Punch', a: { co: 35, sa: 25 } },
    { id: 'sunset', n: 'Sunset', a: { te: 60, hu: -8, sa: 20 } },
    { id: 'mint', n: 'Mint', a: { hu: -25, sa: 10, te: -15 } },
    { id: 'moody', n: 'Moody', a: { br: -12, co: 22, sa: -25, vi: 40 } },
    { id: 'pop', n: 'Pop', a: { sa: 60, br: 6 } }
  ];
  const ADJ = [
    { k: 'br', n: 'Brightness' }, { k: 'co', n: 'Contrast' }, { k: 'sa', n: 'Saturation' }, { k: 'hu', n: 'Hue' },
    { k: 'te', n: 'Temperature' }, { k: 'fa', n: 'Fade' }, { k: 'vi', n: 'Vignette' }, { k: 'gr', n: 'Grain' }, { k: 'bl', n: 'Blur' }
  ];
  const ADJ_KEYS = ['br', 'co', 'sa', 'hu', 'te', 'bl', 'vi', 'gr', 'fa', 'sep', 'gray'];
  const FX = [
    { id: 'zigzag', n: 'Zigzag' }, { id: 'wave', n: 'Wave' }, { id: 'glitch', n: 'Glitch' }, { id: 'rgb', n: 'RGB Split' },
    { id: 'shake', n: 'Shake' }, { id: 'pulse', n: 'Beat Pulse' }, { id: 'vhs', n: 'VHS' }, { id: 'glow', n: 'Glow' },
    { id: 'ghost', n: 'Ghost Trail' }, { id: 'mirror', n: 'Mirror' }, { id: 'pixel', n: 'Pixelate' }, { id: 'blur', n: 'Soft Blur' },
    { id: 'flash', n: 'Strobe' }, { id: 'bars', n: 'Cinema Bars' }
  ];
  const TRANSITIONS = [
    { id: 'fade', n: 'Dissolve' }, { id: 'black', n: 'Dip Black' }, { id: 'white', n: 'Flash' }, { id: 'slideL', n: 'Slide Left' },
    { id: 'slideR', n: 'Slide Right' }, { id: 'slideU', n: 'Slide Up' }, { id: 'zoom', n: 'Zoom In' }, { id: 'zoomout', n: 'Zoom Out' },
    { id: 'spin', n: 'Spin' }, { id: 'wipe', n: 'Wipe' }, { id: 'zigzag', n: 'Zigzag Wipe' }, { id: 'circle', n: 'Circle' },
    { id: 'glitch', n: 'Glitch' }, { id: 'blur', n: 'Blur' }
  ];
  const TEXT_PRESETS = [
    { n: 'Clean', t: { color: '#ffffff', stroke: '', bg: '', bold: true } },
    { n: 'Champagne', t: { color: '#D6AD70', stroke: '#17130D', strokeW: 3, bold: true } },
    { n: 'Box', t: { color: '#111111', bg: '#ffffff', bgOp: 1, bold: true } },
    { n: 'Neon', t: { color: '#7DF9FF', stroke: '#0a3d62', strokeW: 2, glow: '#7DF9FF', bold: true } },
    { n: 'Comic', t: { color: '#FFE14D', stroke: '#000000', strokeW: 5, bold: true, font: 'Impact, Haettenschweiler, sans-serif', size: 34 } },
    { n: 'Serif', t: { color: '#ffffff', font: 'Georgia, serif', italic: true, size: 30 } },
    { n: 'Mono', t: { color: '#9CFFB0', bg: '#000000', bgOp: .7, font: 'ui-monospace, Menlo, monospace', size: 22 } },
    { n: 'Blush', t: { color: '#ffffff', bg: '#FF5C8A', bgOp: 1, bold: true } }
  ];
  const FONTS = [
    ['Modern', 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif'], ['Serif', 'Georgia, serif'], ['Bold Impact', 'Impact, Haettenschweiler, sans-serif'],
    ['Mono', 'ui-monospace, Menlo, monospace'], ['Rounded', 'ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'], ['Script', '"Brush Script MT", cursive']
  ];
  const ANIM_IN = [['none', 'None'], ['fade', 'Fade'], ['pop', 'Pop'], ['slide', 'Slide up'], ['type', 'Typewriter'], ['bounce', 'Bounce'], ['glitch', 'Glitch']];
  const ANIM_OUT = [['none', 'None'], ['fade', 'Fade'], ['pop', 'Shrink'], ['slide', 'Slide down']];
  const ANIM_LOOP = [['none', 'None'], ['wave', 'Wave'], ['zigzag', 'Zigzag'], ['pulse', 'Pulse'], ['shake', 'Shake'], ['blink', 'Blink']];
  const STICKERS = '😀 😂 🥹 😍 😎 🤯 🥳 😭 🔥 ✨ 💫 ⭐ 💥 ❤️ 💜 🧡 👍 👏 🙌 🙏 💯 ✅ ❌ ⚡ 🎬 🎵 🎧 🎤 📸 🎥 🚀 🌈 ☀️ 🌙 ⏰ 💡 🎯 🏆 👑 💎 🎁 🎉 🎈 🍿 ☕ 🍕 🌸 🌴 🦋 🐶 🐱 👀 👉 👇 🔔 💬 ➡️ ⬅️ ⬆️ ⬇️'.split(' ');
  const BLENDS = [['source-over', 'Normal'], ['screen', 'Screen'], ['multiply', 'Multiply'], ['overlay', 'Overlay'], ['lighten', 'Lighten'], ['darken', 'Darken'], ['soft-light', 'Soft light'], ['difference', 'Difference']];
  const MASKS = [['none', 'None'], ['rect', 'Rounded'], ['circle', 'Circle'], ['heart', 'Heart'], ['star', 'Star'], ['diamond', 'Diamond']];
  const CROP_RATIOS = [['free', 'Free'], ['1:1', '1:1'], ['4:5', '4:5'], ['9:16', '9:16'], ['16:9', '16:9'], ['3:4', '3:4']];
  /* speed curves: [u, m] points, u = 0..1 along the clip, m = relative speed. Shape only; clip length stays the same. */
  const SPEED_CURVES = {
    montage: [[0, .35], [.5, 2.6], [1, .35]], hero: [[0, 1.5], [.3, .25], [.7, .25], [1, 1.5]], bullet: [[0, 1], [.38, 1], [.5, .1], [.62, 1], [1, 1]],
    flashIn: [[0, 3], [.35, .6], [1, .6]], flashOut: [[0, .6], [.65, .6], [1, 3]], jump: [[0, .5], [.3, .5], [.36, 3], [.64, 3], [.7, .5], [1, .5]]
  };
  const KF_PROPS = ['x', 'y', 's', 'r', 'o'];
  const KF_PRESETS = {
    zoomIn: { s: [[0, 1], [1, 1.3]] }, zoomOut: { s: [[0, 1.3], [1, 1]] },
    panL: { s: [[0, 1.2], [1, 1.2]], x: [[0, .06], [1, -.06]] }, panR: { s: [[0, 1.2], [1, 1.2]], x: [[0, -.06], [1, .06]] },
    drift: { s: [[0, 1.15], [1, 1.25]], y: [[0, .03], [1, -.03]] }, spin: { r: [[0, 0], [1, 360]] },
    pop: { s: [[0, .6], [.15, 1.08], [.3, 1]], o: [[0, 0], [.12, 1]] }, fadeIn: { o: [[0, 0], [.2, 1]] }
  };

  /* ---------- project ---------- */
  function newProject(name, ratio) {
    return { v: 2, id: uid('p'), name: name || 'Untitled', ratio: ratio || '9:16', fps: 30, bg: { type: 'blur', color: '#000000' },
      assets: {}, tracks: [{ id: uid('t'), kind: 'main', clips: [] }], markers: [], created: Date.now(), updated: Date.now() };
  }
  function baseClip(o) {
    return Object.assign({ id: uid('c'), type: 'video', start: 0, dur: 3, in: 0, speed: 1, vol: 1, fadeIn: 0, fadeOut: 0, muted: false,
      tf: { x: 0, y: 0, s: 1, r: 0, o: 1, fx: false, fy: false }, kf: {}, adj: {}, filter: { id: 'none', k: 100 }, tr: null, fit: 'fit', blend: 'source-over' }, o);
  }
  function textClip(start, str, preset) {
    const t = Object.assign({ str: str || 'Your text', font: FONTS[0][1], size: 28, color: '#ffffff', stroke: '', strokeW: 3, bg: '', bgOp: .8, align: 'center', bold: true, italic: false, glow: '', spacing: 0 }, preset || {});
    return baseClip({ type: 'text', start, dur: 3, text: t, aIn: 'pop', aOut: 'none', aLoop: 'none', aDur: .45 });
  }
  const stickerClip = (start, ch) => baseClip({ type: 'sticker', start, dur: 3, sticker: ch, tf: { x: 0, y: -.1, s: 1, r: 0, o: 1, fx: false, fy: false }, aIn: 'pop', aOut: 'none', aLoop: 'none', aDur: .4 });
  const fxClip = (start, fx) => baseClip({ type: 'fx', start, dur: 3, fx, fxi: 65 });

  const kindOfClip = (c) => (c.type === 'audio' ? 'audio' : c.type === 'text' || c.type === 'sticker' ? 'text' : c.type === 'fx' ? 'fx' : 'overlay');
  const findClip = (p, id) => { for (const tr of p.tracks) { const c = tr.clips.find((x) => x.id === id); if (c) return { c, tr }; } return null; };
  const duration = (p) => { let d = 0; p.tracks.forEach((tr) => tr.clips.forEach((c) => { d = Math.max(d, c.start + c.dur); })); return d; };
  const mainTrack = (p) => { let m = p.tracks.find((t) => t.kind === 'main'); if (!m) { m = { id: uid('t'), kind: 'main', clips: [] }; p.tracks.unshift(m); } return m; };
  const repack = (tr) => { tr.clips.sort((a, b) => a.start - b.start); let t = 0; tr.clips.forEach((c) => { c.start = t; t += c.dur; }); };
  const overlaps = (tr, start, dur, ignore) => tr.clips.some((c) => c.id !== ignore && c.start < start + dur - 1e-6 && c.start + c.dur > start + 1e-6);
  function laneFor(p, kind, start, dur, ignore) {
    for (const t of p.tracks) if (t.kind === kind && !overlaps(t, start, dur, ignore)) return t;
    const t = { id: uid('t'), kind, clips: [] }; p.tracks.push(t); return t;
  }
  function tidy(p) {
    p.tracks.forEach((t) => { if (t.kind === 'main') repack(t); else t.clips.sort((a, b) => a.start - b.start); });
    p.tracks = p.tracks.filter((t) => t.kind === 'main' || t.clips.length);
    mainTrack(p);
    const main = mainTrack(p); main.clips.forEach((c, i) => { if (i === 0) c.tr = null; });
  }
  const RANK = { text: 0, fx: 1, overlay: 2, main: 3, audio: 4 };
  function displayLanes(p) {
    const idx = new Map(p.tracks.map((t, i) => [t, i]));
    return p.tracks.slice().sort((a, b) => (RANK[a.kind] - RANK[b.kind]) || (a.kind === 'audio' ? idx.get(a) - idx.get(b) : idx.get(b) - idx.get(a)));
  }
  function addClip(p, clip, opt) {
    opt = opt || {};
    if (clip.type === 'video' || clip.type === 'image') {
      if (opt.overlay) { const tr = laneFor(p, 'overlay', clip.start, clip.dur); tr.clips.push(clip); }
      else { const m = mainTrack(p); clip.start = opt.at != null ? opt.at : duration({ tracks: [m] }); m.clips.push(clip); }
    } else { const tr = laneFor(p, kindOfClip(clip), clip.start, clip.dur); tr.clips.push(clip); }
    tidy(p); return clip;
  }
  function removeClip(p, id) { const f = findClip(p, id); if (!f) return false; f.tr.clips = f.tr.clips.filter((c) => c.id !== id); tidy(p); return true; }
  function dupClip(p, id) {
    const f = findClip(p, id); if (!f) return null; const b = clone(f.c); b.id = uid('c'); b.tr = null;
    if (f.tr.kind === 'main') { b.start = f.c.start + f.c.dur - 0.001; f.tr.clips.push(b); }
    else { b.start = f.c.start + f.c.dur; const tr = laneFor(p, f.tr.kind, b.start, b.dur); tr.clips.push(b); }
    tidy(p); return b.id;
  }
  /* ---------- source time: speed, reverse, speed curves ---------- */
  const hasCurve = (c) => !!(c.sc && c.sc.length > 1);
  function mAt(sc, u) {
    u = clamp(u, 0, 1); if (u <= sc[0][0]) return sc[0][1];
    for (let i = 1; i < sc.length; i++) if (u <= sc[i][0]) { const a = sc[i - 1], b = sc[i], d = b[0] - a[0]; return d < 1e-9 ? b[1] : a[1] + (b[1] - a[1]) * (u - a[0]) / d; }
    return sc[sc.length - 1][1];
  }
  function cum(sc, u) {
    let s = 0, pu = 0, pv = mAt(sc, 0);
    const pts = sc.filter((q) => q[0] > 0 && q[0] < u).concat([[u, mAt(sc, u)]]);
    pts.forEach((q) => { s += (q[0] - pu) * (q[1] + pv) / 2; pu = q[0]; pv = q[1]; }); return s;
  }
  const frac = (c, u) => { u = clamp(u, 0, 1); if (!hasCurve(c)) return u; const tot = cum(c.sc, 1); return tot > 1e-9 ? cum(c.sc, u) / tot : u; };
  const spanOf = (c) => c.dur * c.speed;
  /* source time shown at local clip time lt */
  function srcAt(c, lt) { const S = spanOf(c), f = frac(c, c.dur > 0 ? lt / c.dur : 0); return c.rev ? c.in + S * (1 - f) : c.in + S * f; }
  /* source seconds consumed per timeline second at local time lt (always positive) */
  function rateAt(c, lt) { if (!hasCurve(c)) return c.speed; const tot = cum(c.sc, 1); return tot > 1e-9 ? c.speed * mAt(c.sc, c.dur > 0 ? lt / c.dur : 0) / tot : c.speed; }
  /* inverse of srcAt: local time where source time ts is shown */
  function ltAt(c, ts) {
    if (!hasCurve(c) && !c.rev) return (ts - c.in) / c.speed; if (!hasCurve(c)) return (c.in + spanOf(c) - ts) / c.speed;
    let lo = 0, hi = c.dur; const inc = srcAt(c, c.dur) >= srcAt(c, 0);
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if ((srcAt(c, mid) < ts) === inc) lo = mid; else hi = mid; } return (lo + hi) / 2;
  }
  /* keep only the local-time window [a, b] of a clip (mutates c) */
  function cut(c, a, b, shiftKf) {
    const d0 = c.dur, S = d0 * c.speed, u0 = a / d0, u1 = b / d0, f0 = frac(c, u0), f1 = frac(c, u1), nd = b - a;
    const lo = c.rev ? c.in + S * (1 - f1) : c.in + S * f0, S2 = S * (f1 - f0);
    if (hasCurve(c)) {
      const m0 = mAt(c.sc, u0), m1 = mAt(c.sc, u1), du = Math.max(1e-9, u1 - u0);
      c.sc = [[0, m0]].concat(c.sc.filter((q) => q[0] > u0 + 1e-6 && q[0] < u1 - 1e-6).map((q) => [(q[0] - u0) / du, q[1]]), [[1, m1]]);
    }
    c.in = lo; c.dur = nd; c.speed = Math.max(0.02, nd > 0 ? S2 / nd : c.speed);
    if (shiftKf && a && c.kf) Object.keys(c.kf).forEach((k) => { c.kf[k] = c.kf[k].map((q) => ({ t: q.t - a, v: q.v })); });
  }
  function splitAt(p, id, t) {
    const f = findClip(p, id); if (!f) return null; const c = f.c, lt = t - c.start;
    if (lt < 0.1 || lt > c.dur - 0.1) return null;
    const b = clone(c); b.id = uid('c'); b.tr = null; b.fadeIn = 0; c.fadeOut = 0;
    cut(b, lt, c.dur, true); b.start = t; cut(c, 0, lt, false);
    f.tr.clips.push(b); tidy(p); return b.id;
  }
  /* trim helpers return a modified copy of c0 (so a drag can re-run from the original every move) */
  function trimL(p, c0, dd) {
    const n = clone(c0), media = c0.type === 'video' || c0.type === 'audio';
    if (!media) { dd = clamp(dd, -c0.start, c0.dur - 0.1); n.start = c0.start + dd; n.dur = c0.dur - dd; return n; }
    let ext;
    if (hasCurve(c0)) ext = 0; else if (c0.rev) { const lim = srcLimit(p, c0); ext = lim === Infinity ? Infinity : Math.max(0, (lim - (c0.in + spanOf(c0))) / c0.speed); } else ext = c0.in / c0.speed;
    dd = clamp(dd, -Math.min(c0.start, ext), c0.dur - 0.1); n.start = c0.start + dd;
    if (dd >= 0) cut(n, dd, c0.dur, false); else { n.dur = c0.dur - dd; if (!c0.rev) n.in = c0.in + dd * c0.speed; }
    return n;
  }
  function trimR(p, c0, nd) {
    const n = clone(c0), media = c0.type === 'video' || c0.type === 'audio'; nd = Math.max(0.1, nd);
    if (!media) { n.dur = Math.min(nd, 600); return n; }
    if (nd <= c0.dur + 1e-9) { cut(n, 0, nd, false); return n; }
    if (hasCurve(c0)) return n;
    if (c0.rev) { const e = Math.min(nd - c0.dur, c0.in / c0.speed); n.dur = c0.dur + e; n.in = c0.in - e * c0.speed; } else n.dur = Math.min(nd, maxDur(p, c0));
    return n;
  }
  /* reverse a media clip: it now plays its source range backwards */
  const toggleReverse = (c) => { c.rev = !c.rev; };
  function setCurve(c, name) { const pr = SPEED_CURVES[name]; c.sc = pr ? pr.map((q) => [q[0], q[1]]) : null; }
  /* paste a copied clip at time `at` on the same kind of lane */
  function pasteClip(p, src, kind, at) {
    const b = clone(src); b.id = uid('c'); b.tr = null; b.start = Math.max(0, at);
    if (b.type === 'video' || b.type === 'image') { if (kind === 'overlay') addClip(p, b, { overlay: true }); else { b.start = Math.max(0, at - 0.001); addClip(p, b, { at: b.start }); } }
    else addClip(p, b);
    return b.id;
  }
  const cropOf = (c) => Object.assign({ l: 0, t: 0, r: 0, b: 0 }, c.crop || {});
  /* SRT captions: parse to [{start,end,text}] and write back from the project's text clips */
  function parseSRT(txt) {
    const out = [], blocks = String(txt || '').replace(/\r/g, '').replace(/^﻿/, '').split(/\n{2,}/);
    const tm = (a) => { const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(a); return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+('0.' + m[4])) : NaN; };
    blocks.forEach((b) => { const ln = b.split('\n').filter((x) => x.trim() !== ''), i = ln.findIndex((x) => x.includes('-->')); if (i < 0) return;
      const [a, z] = ln[i].split('-->'), s0 = tm(a), e0 = tm(z), text = ln.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim();
      if (isFinite(s0) && isFinite(e0) && e0 > s0 && text) out.push({ start: s0, end: e0, text }); });
    return out;
  }
  function toSRT(p) {
    const f = (t) => { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000), z = ms % 1000, d = (n, w) => String(n).padStart(w, '0'); return d(h, 2) + ':' + d(m, 2) + ':' + d(s, 2) + ',' + d(z, 3); };
    const cl = []; p.tracks.forEach((tr) => tr.clips.forEach((c) => { if (c.type === 'text' && c.text && String(c.text.str).trim()) cl.push(c); })); cl.sort((a, b) => a.start - b.start);
    return cl.map((c, i) => (i + 1) + '\n' + f(c.start) + ' --> ' + f(c.start + c.dur) + '\n' + String(c.text.str).trim() + '\n').join('\n');
  }
  /* chroma key: pure pixel maths on RGBA bytes (non-premultiplied ImageData). key = { on, color:'#rrggbb', tol 0..1, soft 0..1, spill 0..1 } */
  const keyOf = (c) => Object.assign({ on: false, color: '#00ff00', tol: 0.3, soft: 0.12, spill: 0.6 }, c.key || {});
  function chromaKey(d, key) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(key.color || '#00ff00'); if (!m) return d;
    const kr = parseInt(m[1], 16), kg = parseInt(m[2], 16), kb = parseInt(m[3], 16);
    const cbOf = (r, g, b) => -0.168736 * r - 0.331264 * g + 0.5 * b, crOf = (r, g, b) => 0.5 * r - 0.418688 * g - 0.081312 * b;
    const kcb = cbOf(kr, kg, kb), kcr = crOf(kr, kg, kb), t0 = key.tol, t1 = key.tol + Math.max(0.001, key.soft), ks = [kr, kg, kb];
    const dom = ks[0] >= ks[1] && ks[0] >= ks[2] ? 0 : ks[1] >= ks[2] ? 1 : 2, sp = Math.max(0, Math.min(1, key.spill));
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], dist = Math.hypot(cbOf(r, g, b) - kcb, crOf(r, g, b) - kcr) / 160;
      let a = dist <= t0 ? 0 : dist >= t1 ? 1 : (dist - t0) / (t1 - t0); a = a * a * (3 - 2 * a);
      if (sp > 0 && a > 0) {
        const px = [r, g, b], o = (px[(dom + 1) % 3] + px[(dom + 2) % 3]) / 2;
        if (px[dom] > o) { const n = o + (px[dom] - o) * (1 - sp); d[i + dom] = n; }
      }
      d[i + 3] = Math.round(d[i + 3] * a);
    }
    return d;
  }
  const maskOf = (c) => Object.assign({ shape: 'none', feather: 0, size: 1, inv: false }, c.mask || {});
  /* centered source crop with the given w:h ratio, for a source of sw x sh */
  function cropToRatio(sw, sh, rw, rh) {
    const tr = rw / rh, sr = sw / sh; if (Math.abs(tr - sr) < 1e-3) return { l: 0, t: 0, r: 0, b: 0 };
    if (tr < sr) { const k = (1 - tr / sr) / 2; return { l: k, t: 0, r: k, b: 0 }; } const k = (1 - sr / tr) / 2; return { l: 0, t: k, r: 0, b: k };
  }
  function moveClip(p, id, trackId, start) {
    const f = findClip(p, id); if (!f) return false; const c = f.c;
    let dest = p.tracks.find((t) => t.id === trackId) || f.tr;
    const ok = (k) => (c.type === 'video' || c.type === 'image') ? (k === 'main' || k === 'overlay') : k === kindOfClip(c);
    if (!ok(dest.kind)) dest = f.tr;
    f.tr.clips = f.tr.clips.filter((x) => x.id !== id);
    c.start = Math.max(0, start); c.tr = null;
    if (dest.kind === 'main') { c.start = Math.max(0, start) - 0.001; dest.clips.push(c); }
    else { if (overlaps(dest, c.start, c.dur, id)) dest = laneFor(p, dest.kind, c.start, c.dur, id); dest.clips.push(c); }
    tidy(p); return true;
  }
  /* source-bound check for media clips */
  const srcLimit = (p, c) => { if (c.type === 'image' || !(c.assetId && p.assets[c.assetId])) return Infinity; return p.assets[c.assetId].dur || Infinity; };
  function setSpeed(p, c, sp) {
    sp = clamp(sp, 0.1, 8); const span = c.dur * c.speed; c.speed = sp; c.dur = Math.max(0.1, span / sp); tidy(p);
  }
  const maxDur = (p, c) => { if (c.rev) return Math.max(0.1, c.dur + c.in / c.speed); const lim = srcLimit(p, c); return lim === Infinity ? 600 : Math.max(0.1, (lim - c.in) / c.speed); };

  /* ---------- keyframes ---------- */
  const ease = (t) => t * t * (3 - 2 * t);
  function propAt(c, prop, lt) {
    const k = c.kf && c.kf[prop];
    if (!k || !k.length) return c.tf[prop];
    if (lt <= k[0].t) return k[0].v;
    const L = k[k.length - 1]; if (lt >= L.t) return L.v;
    for (let i = 1; i < k.length; i++) if (lt <= k[i].t) { const a = k[i - 1], b = k[i]; return a.v + (b.v - a.v) * ease((lt - a.t) / (b.t - a.t)); }
    return L.v;
  }
  function upsertKf(c, prop, lt, v) {
    const a = c.kf[prop] = c.kf[prop] || []; const e = a.find((k) => Math.abs(k.t - lt) < 0.04);
    if (e) e.v = v; else { a.push({ t: lt, v }); a.sort((p, q) => p.t - q.t); }
  }
  const hasKf = (c) => KF_PROPS.some((p) => (c.kf[p] || []).length > 0);
  const hasKfAt = (c, lt) => KF_PROPS.some((p) => (c.kf[p] || []).some((k) => Math.abs(k.t - lt) < 0.04));
  function setProp(c, prop, v, lt) { if (c.kf[prop] && c.kf[prop].length) upsertKf(c, prop, lt, v); else c.tf[prop] = v; }
  function toggleKf(c, lt) {
    if (hasKfAt(c, lt)) KF_PROPS.forEach((p) => { if (c.kf[p]) c.kf[p] = c.kf[p].filter((k) => Math.abs(k.t - lt) >= 0.04); });
    else KF_PROPS.forEach((p) => upsertKf(c, p, lt, propAt(c, p, lt)));
  }
  function applyKfPreset(c, name) {
    const pr = KF_PRESETS[name]; if (!pr) return; c.kf = {};
    Object.keys(pr).forEach((p) => { c.kf[p] = pr[p].map((q) => ({ t: q[0] * c.dur, v: q[1] })); });
  }

  /* ---------- grading ---------- */
  function effAdj(c) {
    const f = FILTERS.find((x) => x.id === c.filter.id), k = (c.filter.k == null ? 100 : c.filter.k) / 100, o = {};
    ADJ_KEYS.forEach((key) => { o[key] = ((f && f.a[key]) || 0) * k + ((c.adj && c.adj[key]) || 0); });
    return o;
  }
  function cssFilter(a) {
    const f = [];
    if (a.br) f.push('brightness(' + Math.max(0, 1 + a.br / 100).toFixed(3) + ')');
    if (a.co) f.push('contrast(' + Math.max(0, 1 + a.co / 100).toFixed(3) + ')');
    if (a.sa) f.push('saturate(' + Math.max(0, 1 + a.sa / 100).toFixed(3) + ')');
    if (a.hu) f.push('hue-rotate(' + (a.hu * 1.8).toFixed(1) + 'deg)');
    if (a.bl > 0) f.push('blur(' + (a.bl / 6).toFixed(2) + 'px)');
    if (a.sep) f.push('sepia(' + clamp(a.sep / 100, 0, 1).toFixed(2) + ')');
    if (a.gray) f.push('grayscale(' + clamp(a.gray / 100, 0, 1).toFixed(2) + ')');
    return f.join(' ') || 'none';
  }

  /* ---------- plan: what is on screen at time t ---------- */
  function plan(p, t) {
    const items = [];
    p.tracks.forEach((tr) => {
      if (tr.hidden) return;
      if (tr.kind === 'main') {
        const cl = tr.clips;
        for (let i = 0; i < cl.length - 1; i++) {
          const a = cl[i], b = cl[i + 1];
          if (b.tr && Math.abs(b.start - (a.start + a.dur)) < 0.02) {
            const d = Math.min(b.tr.dur, a.dur, b.dur), a0 = b.start - d / 2;
            if (t >= a0 && t < a0 + d) { items.push({ a, b, type: b.tr.type, p: (t - a0) / d }); return; }
          }
        }
        const c = cl.find((x) => t >= x.start && t < x.start + x.dur); if (c) items.push({ c, main: true });
      } else if (tr.kind === 'overlay') {
        tr.clips.forEach((c) => { if (t >= c.start && t < c.start + c.dur) items.push({ c }); });
      }
    });
    return items;
  }
  const activeOf = (p, kinds, t) => { const out = []; p.tracks.forEach((tr) => { if (!tr.hidden && kinds.includes(tr.kind)) tr.clips.forEach((c) => { if (t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6) out.push(c); }); }); return out; };

  /* ---------- beats from peaks (20/s) ---------- */
  function detectBeats(peaks, rate) {
    rate = rate || 20; const out = []; let last = -1;
    for (let i = 2; i < peaks.length - 2; i++) {
      let s = 0, n = 0; for (let j = Math.max(0, i - 10); j < Math.min(peaks.length, i + 10); j++) { s += peaks[j]; n++; }
      const avg = s / n, v = peaks[i];
      if (v > avg * 1.35 && v >= peaks[i - 1] && v >= peaks[i + 1] && v > 0.12 && (last < 0 || (i - last) / rate >= 0.3)) { out.push(i / rate); last = i; }
    }
    return out;
  }

  /* ---------- history ---------- */
  const snap = (p) => JSON.stringify({ tracks: p.tracks, markers: p.markers, ratio: p.ratio, bg: p.bg, name: p.name });
  function History(limit) { this.u = []; this.r = []; this.l = limit || 80; }
  History.prototype.push = function (s) { if (this.u[this.u.length - 1] === s) return; this.u.push(s); if (this.u.length > this.l) this.u.shift(); this.r.length = 0; };
  History.prototype.undo = function (cur) { if (!this.u.length) return null; this.r.push(cur); return this.u.pop(); };
  History.prototype.redo = function (cur) { if (!this.r.length) return null; this.u.push(cur); return this.r.pop(); };
  function restore(p, s) { const o = JSON.parse(s); p.tracks = o.tracks; p.markers = o.markers; p.ratio = o.ratio; p.bg = o.bg; p.name = o.name; tidy(p); }

  const fmt = (s) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };

  root.EdModel = { uid, clamp, clone, RATIOS, ratioOf, FILTERS, ADJ, ADJ_KEYS, FX, TRANSITIONS, TEXT_PRESETS, FONTS, ANIM_IN, ANIM_OUT, ANIM_LOOP, STICKERS, BLENDS, MASKS, CROP_RATIOS, SPEED_CURVES, KF_PROPS, KF_PRESETS,
    hasCurve, mAt, srcAt, rateAt, ltAt, cut, trimL, trimR, toggleReverse, setCurve, pasteClip, cropOf, maskOf, parseSRT, toSRT, keyOf, chromaKey, cropToRatio,
    newProject, baseClip, textClip, stickerClip, fxClip, kindOfClip, findClip, duration, mainTrack, repack, overlaps, laneFor, tidy, displayLanes, addClip, removeClip, dupClip, splitAt, moveClip,
    srcLimit, setSpeed, maxDur, ease, propAt, upsertKf, hasKf, hasKfAt, setProp, toggleKf, applyKfPreset, effAdj, cssFilter, plan, activeOf, detectBeats, snap, History, restore, fmt };
  if (typeof module !== 'undefined') module.exports = root.EdModel;
})(typeof window !== 'undefined' ? window : globalThis);
