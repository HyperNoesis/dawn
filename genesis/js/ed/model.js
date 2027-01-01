/* Genesis Editor Pro: model. Pure logic, no DOM, unit-testable in Node. */
(function (root) {
  'use strict';
  const uid = (p) => (p || 'id') + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const Duck = root.GenesisDuck || (typeof require !== 'undefined' ? require('../audio/duck.js') : null); /* W5: the one ducking implementation (js/audio/duck.js) */

  const RATIOS = [
    { id: '9:16', w: 9, h: 16, n: 'TikTok, Reels, Shorts' },
    { id: '16:9', w: 16, h: 9, n: 'YouTube' },
    { id: '1:1', w: 1, h: 1, n: 'Square post' },
    { id: '4:5', w: 4, h: 5, n: 'Instagram feed' },
    { id: '3:4', w: 3, h: 4, n: 'Portrait' },
    { id: '4:3', w: 4, h: 3, n: 'Classic TV' },
    { id: '21:9', w: 21, h: 9, n: 'Ultrawide cinema' },
    { id: '2:1', w: 2, h: 1, n: 'Univisium' },
    { id: '9:19.5', w: 9, h: 19.5, n: 'Tall phone' },
    { id: '19.5:9', w: 19.5, h: 9, n: 'Wide phone' },
    { id: '9:21', w: 9, h: 21, n: 'Extra tall' },
    { id: '2:3', w: 2, h: 3, n: 'Pinterest' },
    { id: '5:7', w: 5, h: 7, n: '5x7 print' },
    { id: '5:4', w: 5, h: 4, n: '8x10 print' },
    { id: '3:2', w: 3, h: 2, n: 'Camera photo' },
    { id: '1.91:1', w: 1.91, h: 1, n: 'Link post' },
    { id: '3:1', w: 3, h: 1, n: 'X header' },
    { id: '32:9', w: 32, h: 9, n: 'Super wide' },
    { id: '1.85:1', w: 1.85, h: 1, n: 'Movie flat' },
    { id: '2.39:1', w: 2.39, h: 1, n: 'Movie scope' },
    { id: '9:20', w: 9, h: 20, n: 'Tall Android' },
    { id: '10:16', w: 10, h: 16, n: 'Tablet upright' },
    { id: '3:5', w: 3, h: 5, n: 'Small tablet' },
    { id: '1:2', w: 1, h: 2, n: 'Double tall' },
    { id: '11:14', w: 11, h: 14, n: '11x14 print' },
    { id: '17:22', w: 17, h: 22, n: 'US letter' },
    { id: '210:297', w: 210, h: 297, n: 'A4 page' },
    { id: '16:10', w: 16, h: 10, n: 'Laptop' },
    { id: '5:3', w: 5, h: 3, n: 'Wide tablet' },
    { id: '1.75:1', w: 1.75, h: 1, n: 'Old widescreen' },
    { id: '20:9', w: 20, h: 9, n: 'Android wide' },
    { id: '4:1', w: 4, h: 1, n: 'LinkedIn banner' },
    { id: '1.37:1', w: 1.37, h: 1, n: 'Academy' },
    { id: '1.43:1', w: 1.43, h: 1, n: 'IMAX 70mm' },
    { id: '1.66:1', w: 1.66, h: 1, n: 'European film' },
    { id: '1.9:1', w: 1.9, h: 1, n: 'IMAX digital' },
    { id: '2.2:1', w: 2.2, h: 1, n: '70mm' },
    { id: '2.35:1', w: 2.35, h: 1, n: 'Anamorphic' },
    { id: '2.4:1', w: 2.4, h: 1, n: 'Blu-ray scope' },
    { id: '2.55:1', w: 2.55, h: 1, n: 'Early CinemaScope' },
    { id: '2.76:1', w: 2.76, h: 1, n: 'Ultra Panavision' },
  ];
  /* A custom canvas is the id 'c:WIDTHxHEIGHT' (whole numbers, 16 to 8192), so undo, templates and export need no new field. */
  const CUSTOM = /^c:(\d{2,4})x(\d{2,4})$/;
  const customId = (w, h) => { w = Math.round(+w); h = Math.round(+h); return w >= 16 && h >= 16 && w <= 8192 && h <= 8192 ? 'c:' + w + 'x' + h : null; };
  const ratioOf = (id) => { const m = CUSTOM.exec(id || ''); if (m && customId(m[1], m[2])) return { id, w: +m[1], h: +m[2], n: m[1] + ' x ' + m[2], custom: true }; return RATIOS.find((r) => r.id === id) || RATIOS[0]; };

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
    { k: 'ex', n: 'Exposure' }, { k: 'hl', n: 'Highlights' }, { k: 'sh', n: 'Shadows' }, { k: 'wh', n: 'Whites' }, { k: 'bk', n: 'Blacks' }, { k: 'vb', n: 'Vibrance' }, { k: 'shp', n: 'Sharpen' }, { k: 'te', n: 'Temperature' }, { k: 'ti', n: 'Tint' }, { k: 'fa', n: 'Fade' }, { k: 'vi', n: 'Vignette' }, { k: 'gr', n: 'Grain' }, { k: 'bl', n: 'Blur' }
  ];
  const ADJ_KEYS = ['br', 'co', 'sa', 'hu', 'te', 'ex', 'ti', 'bl', 'vi', 'gr', 'fa', 'sep', 'gray', 'hl', 'sh', 'wh', 'bk', 'vb', 'shp'];
  const FX = [
    { id: 'zigzag', n: 'Zigzag' }, { id: 'wave', n: 'Wave' }, { id: 'glitch', n: 'Glitch' }, { id: 'rgb', n: 'RGB Split' },
    { id: 'shake', n: 'Shake' }, { id: 'pulse', n: 'Beat Pulse' }, { id: 'vhs', n: 'VHS' }, { id: 'glow', n: 'Glow' },
    { id: 'ghost', n: 'Ghost Trail' }, { id: 'mirror', n: 'Mirror' }, { id: 'pixel', n: 'Pixelate' }, { id: 'blur', n: 'Soft Blur' },
    { id: 'flash', n: 'Strobe' }, { id: 'bars', n: 'Cinema Bars' }
  ];

  /* ---------- Step 1.16: effect parameters, stacking, one-layer targets (F454 F455 F457) ----------
     Every effect has a list of controls. The panel is built from this table, the engine reads the values with fxVal,
     and a value equal to its default is not stored, so projects saved before this step look exactly as before. */
  const num = (id, n, min, max, step, def, unit) => ({ id, n, kind: 'num', min, max, step, def, unit: unit || 'x' });
  const FX_PARAMS = {
    zigzag: [num('speed', 'Speed', 0, 3, 0.05, 0.8), num('cycles', 'Zigzags', 1, 8, 0.25, 3, '')],
    wave: [num('speed', 'Speed', 0, 3, 0.05, 0.8), num('cycles', 'Waves', 1, 8, 0.25, 3, '')],
    glitch: [num('count', 'Amount of slices', 0.2, 3, 0.05, 1), num('slice', 'Slice height', 0.01, 0.2, 0.01, 0.06, ''), num('split', 'Colour split chance', 0, 1, 0.05, 0.6, '')],
    rgb: [num('spread', 'Spread', 0, 3, 0.05, 1), num('wobble', 'Wobble', 0, 3, 0.05, 1)],
    shake: [num('zoom', 'Zoom', 1, 1.3, 0.01, 1.07)],
    pulse: [num('rate', 'Pulses per second', 0.25, 4, 0.05, 1, ''), num('strength', 'Strength', 0, 3, 0.05, 1)],
    vhs: [num('lines', 'Scan lines', 0, 2, 0.05, 1)],
    glow: [num('radius', 'Glow size', 0.2, 3, 0.05, 1)],
    ghost: [num('trail', 'Trail strength', 0.2, 1.6, 0.05, 1)],
    mirror: [{ id: 'side', n: 'Mirror from', kind: 'enum', def: 'left', options: [['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom']] }],
    pixel: [num('size', 'Block size', 0.25, 3, 0.05, 1)],
    blur: [num('radius', 'Blur size', 0.2, 3, 0.05, 1)],
    flash: [num('rate', 'Flashes per second', 2, 30, 1, 10, '')],
    bars: [num('height', 'Bar height', 0.2, 3, 0.05, 1)]
  };
  const fxParams = (id) => FX_PARAMS[id] || [];
  const fxParam = (id, k) => fxParams(id).find((q) => q.id === k) || null;
  /* the value an effect clip uses for control k: what was set (kept inside the control's limits), else the default */
  function fxVal(f, k) {
    const q = fxParam(f && f.fx, k); if (!q) return undefined;
    const v = f.fxp ? f.fxp[k] : undefined;
    if (q.kind === 'enum') return q.options.some((o) => o[0] === v) ? v : q.def;
    return typeof v === 'number' && isFinite(v) ? clamp(v, q.min, q.max) : q.def;
  }
  /* set one control; returns false for an unknown control or a value that is not a number or a listed choice */
  function setFxParam(f, k, v) {
    const q = fxParam(f.fx, k); if (!q) return false;
    if (q.kind === 'enum') { if (!q.options.some((o) => o[0] === v)) return false; }
    else { if (typeof v !== 'number' || !isFinite(v)) return false; v = clamp(v, q.min, q.max); }
    f.fxp = f.fxp || {};
    if (v === q.def) delete f.fxp[k]; else f.fxp[k] = v;
    if (!Object.keys(f.fxp).length) delete f.fxp;
    return true;
  }
  const resetFxParams = (f) => { delete f.fxp; };
  /* switching to another effect drops the controls that effect does not have */
  function setFxKind(f, id) { f.fx = id; if (f.fxp) { Object.keys(f.fxp).forEach((k) => { if (!fxParam(id, k)) delete f.fxp[k]; }); if (!Object.keys(f.fxp).length) delete f.fxp; } }
  /* F457: the effect clips on screen at time t, in the order they are drawn (bottom of the stack first) */
  const fxStackAt = (p, t) => { const out = []; p.tracks.forEach((tr) => { if (!tr.hidden && tr.kind === 'fx') tr.clips.forEach((c) => { if (!c.disabled && t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6) out.push(c); }); }); return out; };
  /* picture clips an effect can be pinned to at time t */
  const fxTargetsAt = (p, t) => { const out = []; p.tracks.forEach((tr) => { if (!tr.hidden && (tr.kind === 'main' || tr.kind === 'overlay')) tr.clips.forEach((c) => { if (!c.disabled && (c.type === 'video' || c.type === 'image') && t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6) out.push(c); }); }); return out; };
  /* an effect pinned to a clip that has since been deleted draws nothing, and the panel offers to free it */
  const fxOrphan = (p, f) => !!f.target && !findClip(p, f.target);
  function setFxTarget(p, f, id) {
    if (id == null) { delete f.target; return true; }
    const t = findClip(p, id); if (!t || (t.c.type !== 'video' && t.c.type !== 'image')) return false;
    f.target = id; return true;
  }
  /* F455: another effect over the same stretch of time and the same target, on its own lane, drawn after (on top of) the others */
  function stackFx(p, f, fx) {
    const c = fxClip(f.start, fx); c.dur = f.dur; if (f.target) c.target = f.target; return addClip(p, c);
  }
  /* F456: move an effect one place down or up in the stack at its start. The order is the order of the effect lanes, so the two clips trade lanes
     when that is free, and the two lanes trade places when it is not. Returns false when there is nowhere to go. */
  function moveFxInStack(p, c, dir) {
    const st = fxStackAt(p, c.start + Math.min(0.05, c.dur / 2)), i = st.indexOf(c), o = st[i + dir]; if (i < 0 || !o) return false;
    const ta = p.tracks.find((t) => t.clips.includes(c)), tb = p.tracks.find((t) => t.clips.includes(o)); if (!ta || !tb || ta === tb) return false;
    const hit = (t, x, but) => t.clips.some((q) => q !== but && q !== x && q.start < x.start + x.dur - 1e-6 && x.start < q.start + q.dur - 1e-6);
    if (!hit(tb, c, o) && !hit(ta, o, c)) { ta.clips.splice(ta.clips.indexOf(c), 1); tb.clips.splice(tb.clips.indexOf(o), 1); tb.clips.push(c); ta.clips.push(o); ta.clips.sort((x, y) => x.start - y.start); tb.clips.sort((x, y) => x.start - y.start); return true; }
    const ia = p.tracks.indexOf(ta), ib = p.tracks.indexOf(tb); p.tracks[ia] = tb; p.tracks[ib] = ta; return true;
  }
  const TRANSITIONS = [
    { id: 'fade', n: 'Dissolve' }, { id: 'black', n: 'Dip Black' }, { id: 'white', n: 'Flash' }, { id: 'slideL', n: 'Slide Left' },
    { id: 'slideR', n: 'Slide Right' }, { id: 'slideU', n: 'Slide Up' }, { id: 'slideD', n: 'Slide Down' }, { id: 'zoom', n: 'Zoom In' }, { id: 'zoomout', n: 'Zoom Out' },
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
  const ANIM_IN = [['none', 'None'], ['fade', 'Fade'], ['pop', 'Pop'], ['slide', 'Slide up'], ['type', 'Typewriter'], ['bounce', 'Bounce'], ['glitch', 'Glitch'], ['rise', 'Letters rise'], ['cascade', 'Letters pop'], ['words', 'Word by word']];
  const ANIM_OUT = [['none', 'None'], ['fade', 'Fade'], ['pop', 'Shrink'], ['slide', 'Slide down']];
  const ANIM_LOOP = [['none', 'None'], ['wave', 'Wave'], ['zigzag', 'Zigzag'], ['pulse', 'Pulse'], ['shake', 'Shake'], ['blink', 'Blink'], ['rainbow', 'Rainbow']];
  const STICKERS = '😀 😂 🥹 😍 😎 🤯 🥳 😭 🔥 ✨ 💫 ⭐ 💥 ❤️ 💜 🧡 👍 👏 🙌 🙏 💯 ✅ ❌ ⚡ 🎬 🎵 🎧 🎤 📸 🎥 🚀 🌈 ☀️ 🌙 ⏰ 💡 ● ■ ▲ ◆ ★ ➜ 🎯 🏆 👑 💎 🎁 🎉 🎈 🍿 ☕ 🍕 🌸 🌴 🦋 🐶 🐱 👀 👉 👇 🔔 💬 ➡️ ⬅️ ⬆️ ⬇️'.split(' ');
  const BLENDS = [['source-over', 'Normal'], ['screen', 'Screen'], ['multiply', 'Multiply'], ['overlay', 'Overlay'], ['lighten', 'Lighten'], ['darken', 'Darken'], ['soft-light', 'Soft light'], ['difference', 'Difference'], ['color-dodge', 'Colour dodge'], ['color-burn', 'Colour burn'], ['hard-light', 'Hard light'], ['lighter', 'Linear add']];
  const MASKS = [['none', 'None'], ['rect', 'Rounded'], ['circle', 'Circle'], ['heart', 'Heart'], ['star', 'Star'], ['diamond', 'Diamond']];
  const CROP_RATIOS = [['free', 'Free'], ['1:1', '1:1'], ['4:5', '4:5'], ['9:16', '9:16'], ['16:9', '16:9'], ['3:4', '3:4']];
  /* speed curves: [u, m] points, u = 0..1 along the clip, m = relative speed. Shape only; clip length stays the same. */
  const SPEED_CURVES = {
    montage: [[0, .35], [.5, 2.6], [1, .35]], hero: [[0, 1.5], [.3, .25], [.7, .25], [1, 1.5]], bullet: [[0, 1], [.38, 1], [.5, .1], [.62, 1], [1, 1]],
    flashIn: [[0, 3], [.35, .6], [1, .6]], flashOut: [[0, .6], [.65, .6], [1, 3]], jump: [[0, .5], [.3, .5], [.36, 3], [.64, 3], [.7, .5], [1, .5]]
  };
  const DECO_COLORS = [['#ffffff', 'White'], ['#000000', 'Black'], ['#D6AD70', 'Gold'], ['#00E5FF', 'Cyan'], ['#FF2D55', 'Pink']];
  const KF_PROPS = ['x', 'y', 's', 'r', 'o', 'sx', 'sy', 'ax', 'ay'];
  const TF_DEF = { sx: 1, sy: 1, ax: 0, ay: 0, rx: 0, ry: 0, pf: 0.5, p0x: 0, p0y: 0, p1x: 0, p1y: 0, p2x: 0, p2y: 0, p3x: 0, p3y: 0 }; /* F177 tilt, F178 corner pin: absent in older projects */ /* F166, F172: absent in older projects */
  const KF_TRACKS = KF_PROPS.concat('v'); /* 'v' = volume keyframes (F244); the rest are the transform */
  /* whole-clip animations for video, photos and stickers (F253 to F255); drawn by the engine */
  const CLIP_IN = [['none', 'None'], ['fade', 'Fade'], ['pop', 'Pop'], ['zoom', 'Zoom'], ['slide', 'Slide up'], ['left', 'From left'], ['right', 'From right'], ['spin', 'Spin'], ['bounce', 'Bounce']];
  const CLIP_OUT = [['none', 'None'], ['fade', 'Fade'], ['pop', 'Shrink'], ['zoom', 'Zoom'], ['slide', 'Slide down'], ['left', 'To left'], ['right', 'To right'], ['spin', 'Spin']];
  const COMBOS = [['none', 'None'], ['breathe', 'Breathe'], ['rock', 'Rock'], ['float', 'Float'], ['fly', 'Fly through'], ['twirl', 'Twirl in and out']];
  const AUTO_MOTION = ['zoomIn', 'panL', 'zoomOut', 'panR', 'drift'];
  const KF_PRESETS = {
    zoomIn: { s: [[0, 1], [1, 1.3]] }, zoomOut: { s: [[0, 1.3], [1, 1]] },
    panL: { s: [[0, 1.2], [1, 1.2]], x: [[0, .06], [1, -.06]] }, panR: { s: [[0, 1.2], [1, 1.2]], x: [[0, -.06], [1, .06]] },
    drift: { s: [[0, 1.15], [1, 1.25]], y: [[0, .03], [1, -.03]] }, spin: { r: [[0, 0], [1, 360]] },
    pop: { s: [[0, .6], [.15, 1.08], [.3, 1]], o: [[0, 0], [.12, 1]] }, fadeIn: { o: [[0, 0], [.2, 1]] }
  };

  /* ---------- project ---------- */
  function newProject(name, ratio) {
    return { v: 2, id: uid('p'), name: name || 'Untitled', ratio: ratio || '9:16', fps: 30, bg: { type: 'color', color: '#000000' },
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
  /* Text templates: a finished look (style + motion + position) in one tap. */
  const TEXT_TEMPLATES = [
    { n: 'Big title', str: 'BIG TITLE', t: { size: 44, color: '#ffffff', stroke: '#000000', strokeW: 4, bold: true, font: 'Impact, Haettenschweiler, sans-serif' }, aIn: 'cascade', aOut: 'fade', aLoop: 'none', aDur: 0.8, y: 0 },
    { n: 'Lower third', str: 'Name Surname', t: { size: 22, color: '#111111', bg: '#D6AD70', bgOp: 1, bold: true, align: 'left' }, aIn: 'slide', aOut: 'fade', aLoop: 'none', aDur: 0.5, y: 0.34 },
    { n: 'Subtitle', str: 'Your caption goes here', t: { size: 20, color: '#ffffff', bg: '#000000', bgOp: 0.6, bold: true }, aIn: 'words', aOut: 'none', aLoop: 'none', aDur: 0.9, y: 0.36 },
    { n: 'Neon', str: 'NEON', t: { size: 40, color: '#ffffff', glow: '#00E5FF', bold: true }, aIn: 'fade', aOut: 'fade', aLoop: 'pulse', aDur: 0.5, y: -0.1 },
    { n: 'Rainbow', str: 'Party time', t: { size: 36, color: '#ffffff', stroke: '#17130D', strokeW: 3, bold: true }, aIn: 'rise', aOut: 'pop', aLoop: 'rainbow', aDur: 0.9, y: 0 },
    { n: 'Quote', str: '“A line worth remembering”', t: { size: 26, color: '#F4F0E8', font: 'Georgia, serif', italic: true, bold: false }, aIn: 'words', aOut: 'fade', aLoop: 'none', aDur: 1.2, y: 0 },
    { n: 'Glitch', str: 'SIGNAL LOST', t: { size: 34, color: '#ffffff', stroke: '#FF2D55', strokeW: 3, bold: true, font: 'ui-monospace, Menlo, monospace' }, aIn: 'glitch', aOut: 'none', aLoop: 'shake', aDur: 0.7, y: 0 },
    { n: 'Wave', str: 'Feel the wave', t: { size: 32, color: '#D6AD70', stroke: '#17130D', strokeW: 3, bold: true }, aIn: 'bounce', aOut: 'fade', aLoop: 'wave', aDur: 0.6, y: 0 }
  ];
  function templateClip(start, tp) {
    const c = textClip(start, tp.str, tp.t); c.aIn = tp.aIn; c.aOut = tp.aOut; c.aLoop = tp.aLoop; c.aDur = tp.aDur; c.tf.y = tp.y || 0; return c;
  }
  const stickerClip = (start, ch) => baseClip({ type: 'sticker', start, dur: 3, sticker: ch, tf: { x: 0, y: -.1, s: 1, r: 0, o: 1, fx: false, fy: false }, aIn: 'pop', aOut: 'none', aLoop: 'none', aDur: .4 });
  /* shapes (F499) are sticker clips that carry a `shape` block, so layers, animation, keyframes, undo and templates all work unchanged */
  const SHAPE_GLYPH = { rectangle: '▭', circle: '●', line: '—', arrow: '➜', star: '★', progress: '▰', timer: '⏱', card: '@', qr: '▦', doodle: '✎' };
  const shapeClip = (start, kind) => { const line = kind === 'line', c = stickerClip(start, SHAPE_GLYPH[kind] || '■'); c.shape = { kind, fill: '#D6AD70', stroke: '', strokeW: line ? 6 : 0, w: line ? 0.5 : 0.36, h: line ? 0.02 : kind === 'arrow' ? 0.2 : 0.36 }; if (kind === 'progress') Object.assign(c.shape, { w: 0.8, h: 0.03 }); if (kind === 'timer') Object.assign(c.shape, { w: 0.4, h: 0.16 }); if (kind === 'card') Object.assign(c.shape, { w: 0.6, h: 0.14, text: '@yourname' }); if (kind === 'qr') Object.assign(c.shape, { w: 0.4, h: 0.4, text: 'https://example.com' }); if (kind === 'doodle') Object.assign(c.shape, { w: 0.8, h: 0.8, strokeW: 6, pts: [] }); c.tf.y = 0; return c; };
  const WM_POS = ['tl', 'tr', 'bl', 'br'];
  const fxClip = (start, fx) => baseClip({ type: 'fx', start, dur: 3, fx, fxi: 65 });

  const kindOfClip = (c) => (c.type === 'audio' ? 'audio' : c.type === 'text' || c.type === 'sticker' ? 'text' : c.type === 'fx' ? 'fx' : c.type === 'adjust' ? 'adjust' : c.type === 'gap' ? 'main' : 'overlay');
  const isVisual = (c) => c.type === 'video' || c.type === 'image' || c.type === 'compound' || c.type === 'gap';
  const findClip = (p, id) => { for (const tr of p.tracks) { const c = tr.clips.find((x) => x.id === id); if (c) return { c, tr }; } return null; };
  const contentEnd = (p) => { let d = 0; p.tracks.forEach((tr) => tr.clips.forEach((c) => { d = Math.max(d, c.start + c.dur); })); return d; };
  const OUTRO_S = 2.4;   /* the Genesis end card; the editor switches it on, the person can switch it off */
  const duration = (p) => { const d = contentEnd(p); return d > 0 && p.outro && p.outro.on ? d + OUTRO_S : d; };
  const mainTrack = (p) => { let m = p.tracks.find((t) => t.kind === 'main'); if (!m) { m = { id: uid('t'), kind: 'main', clips: [] }; p.tracks.unshift(m); } return m; };
  /* free = main-track magnet off (F066): gaps stay, only overlaps are pushed right */
  const repack = (tr, free) => { tr.clips.sort((a, b) => a.start - b.start); let t = 0; tr.clips.forEach((c) => { c.start = free ? Math.max(t, c.start) : t; t = c.start + c.dur; }); };
  /* F094 / F095: a track is heard when not hidden or muted and, if any track is soloed, it is one of them */
  const trackAudible = (p, tr) => !tr.hidden && !tr.muted && (!!tr.solo || !p.tracks.some((x) => x.solo));
  const audible = (p, c) => { const f = findClip(p, c.id); return !f || trackAudible(p, f.tr); };
  const overlaps = (tr, start, dur, ignore) => tr.clips.some((c) => c.id !== ignore && c.start < start + dur - 1e-6 && c.start + c.dur > start + 1e-6);
  function laneFor(p, kind, start, dur, ignore) {
    for (const t of p.tracks) if (t.kind === kind && !overlaps(t, start, dur, ignore)) return t;
    const t = { id: uid('t'), kind, clips: [] }; p.tracks.push(t); return t;
  }
  /* A clip framed on a point of interest keeps it in view. c.aim = { x, y: 0..1 of the source, src: source width/height,
     ratio: the shape it was last framed for }. The offset lives in tf and x / y keyframes, so it is an ordinary clip;
     a manual nudge is kept when the shape changes. */
  /* how far (in canvas sizes) a picture of shape `src` filling this shape must move to centre the point `at` */
  function aimShift(src, ratio, k, s, at) {
    const r = ratioOf(ratio), R = src / (r.w / r.h), over = Math.max(1, k === 'x' ? R : 1 / R) * s;
    return over > 1 ? clamp((0.5 - at) * over, -(over - 1) / 2, (over - 1) / 2) : 0;
  }
  function aimClip(p, c) {
    const a = c.aim;
    if (!a || a.ratio === p.ratio || c.fit !== 'fill' || !(a.src > 0)) return;
    const shift = (ratio, k, s, at) => (ratio ? aimShift(a.src, ratio, k, s, at == null ? a[k] : at) : 0);
    const now = ratioOf(p.ratio), R = a.src / (now.w / now.h);
    ['x', 'y'].forEach((k) => {
      const reach = Math.max(1, k === 'x' ? R : 1 / R);
      const move = (s, v, point) => {
        const was = shift(a.ratio, k, s, point), next = shift(p.ratio, k, s, point);
        if (!was && !next) return v;
        const edge = Math.max(0, (reach * s - 1) / 2);
        return clamp(v - was + next, -edge, edge);
      };
      const at = (lt) => propAt(c, 's', lt);
      if (c.kf[k] && c.kf[k].length) c.kf[k].forEach((q) => { q.v = move(at(q.t), q.v, q.at); });
      else if (c.kf.s && c.kf.s.length) {
        const keys = c.kf.s.map((q) => ({ t: q.t, v: move(q.v, c.tf[k]) }));
        if (keys.some((q) => q.v !== c.tf[k])) c.kf[k] = keys;
      } else c.tf[k] = move(c.tf.s, c.tf[k]);
    });
    a.ratio = p.ratio;
  }
  /* Keeps a moving subject in view: one x and y keyframe per point, each remembering where the subject was (at),
     so a change of shape reframes it. path: [{ p: 0..1 of the clip, x, y: 0..1 of the source }] */
  function followClip(p, c, path, src) {
    const mid = (k) => path.map((q) => q[k]).sort((m, n) => m - n)[path.length >> 1];
    c.aim = { x: mid('x'), y: mid('y'), src, ratio: p.ratio };
    ['x', 'y'].forEach((k) => { c.kf[k] = path.map((q) => ({ t: q.p * c.dur, v: aimShift(src, p.ratio, k, 1, q[k]), at: q[k], e: 'linear' })); });
  }
  const reaim = (p) => { p.tracks.forEach((t) => t.clips.forEach((c) => aimClip(p, c))); return p; };
  function tidy(p) {
    reaim(p);
    p.tracks.forEach((t) => { if (t.kind === 'main') repack(t, p.magnet === false); else t.clips.sort((a, b) => a.start - b.start); });
    p.tracks = p.tracks.filter((t) => t.kind === 'main' || t.clips.length);
    mainTrack(p);
    const main = mainTrack(p); main.clips.forEach((c, i) => { if (i === 0) c.tr = null; });
  }
  const RANK = { text: 0, fx: 1, adjust: 2, overlay: 3, main: 4, audio: 5 };
  function displayLanes(p) {
    const idx = new Map(p.tracks.map((t, i) => [t, i]));
    return p.tracks.slice().sort((a, b) => (RANK[a.kind] - RANK[b.kind]) || (a.kind === 'audio' ? idx.get(a) - idx.get(b) : idx.get(b) - idx.get(a)));
  }
  function addClip(p, clip, opt) {
    opt = opt || {};
    if (isVisual(clip)) {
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
  /* F238 boomerang: forwards, then the same range backwards. F239: the clip played `times` times in a row. */
  function boomerang(p, id) {
    const nid = dupClip(p, id); if (!nid) return null; const c = findClip(p, nid).c;
    if (c.remap) c.remap = c.remap.map((q) => ({ t: c.dur - q.t, v: q.v })).reverse(); else c.rev = !c.rev;
    c.muted = true; return nid;
  }
  function loopClip(p, id, times) { let last = id; const ids = []; for (let i = 1; i < clamp(Math.floor(times) || 1, 1, 50) && last; i++) { last = dupClip(p, last); if (last) ids.push(last); } return ids; }
  function setRemap(c, lt, v) {
    const k = c.remap || [{ t: 0, v: srcAt(c, 0) }, { t: c.dur, v: srcAt(c, c.dur) }];
    c.remap = k.filter((q) => Math.abs(q.t - lt) >= 0.04).concat({ t: lt, v }).sort((a, b) => a.t - b.t); delete c.sc;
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
  /* F237 time remap: c.remap = [{t: clip time, v: source time}], linear between points, held outside them */
  function remapAt(k, t) {
    if (t <= k[0].t) return k[0].v;
    for (let i = 1; i < k.length; i++) if (t <= k[i].t) { const a = k[i - 1], b = k[i]; return a.v + (b.v - a.v) * (t - a.t) / (b.t - a.t); }
    return k[k.length - 1].v;
  }
  function srcAt(c, lt) { if (c.remap) return remapAt(c.remap, lt); const S = spanOf(c), f = frac(c, c.dur > 0 ? lt / c.dur : 0); return c.rev ? c.in + S * (1 - f) : c.in + S * f; }
  /* source seconds consumed per timeline second at local time lt (always positive) */
  function rateAt(c, lt) { if (!hasCurve(c)) return c.speed; const tot = cum(c.sc, 1); return tot > 1e-9 ? c.speed * mAt(c.sc, c.dur > 0 ? lt / c.dur : 0) / tot : c.speed; }
  /* inverse of srcAt: local time where source time ts is shown */
  function ltAt(c, ts) {
    if (!c.remap && !hasCurve(c) && !c.rev) return (ts - c.in) / c.speed; if (!c.remap && !hasCurve(c)) return (c.in + spanOf(c) - ts) / c.speed;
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
    if (shiftKf && a && c.words) c.words = c.words.map((q) => [q[0] - a, q[1] - a]);
    if (shiftKf && a && c.remap) c.remap = c.remap.map((q) => ({ t: q.t - a, v: q.v }));
    c.in = lo; c.dur = nd; c.speed = Math.max(0.02, nd > 0 ? S2 / nd : c.speed);
    if (shiftKf && a && c.kf) Object.keys(c.kf).forEach((k) => { c.kf[k] = c.kf[k].map((q) => Object.assign({}, q, { t: q.t - a })); });
  }
  function splitAt(p, id, t) {
    const f = findClip(p, id); if (!f) return null; const c = f.c, lt = t - c.start;
    if (lt < 0.1 || lt > c.dur - 0.1) return null;
    const b = clone(c); b.id = uid('c'); b.tr = null; b.fadeIn = 0; c.fadeOut = 0;
    if (c.type === 'video' || c.type === 'image') { b.aIn = 'none'; c.aOut = 'none'; }
    cut(b, lt, c.dur, true); b.start = t; cut(c, 0, lt, false);
    f.tr.clips.push(b); tidy(p); return b.id;
  }
  /* trim helpers return a modified copy of c0 (so a drag can re-run from the original every move) */
  function trimL(p, c0, dd) {
    const n = clone(c0), media = c0.type === 'video' || c0.type === 'audio' || c0.type === 'compound';
    if (c0.type === 'image' && p.magnet !== false && p.tracks.some((t) => t.kind === 'main' && t.clips.some((x) => x.id === c0.id))) { n.dur = clamp(c0.dur - dd, 0.1, 600); refitMotion(n); return n; } /* the start stays put; the strip closes up behind it */
    if (!media) { dd = clamp(dd, -c0.start, c0.dur - 0.1); n.start = c0.start + dd; n.dur = c0.dur - dd; if (n.words) n.words = n.words.map((q) => [q[0] - dd, q[1] - dd]); return n; }
    let ext;
    if (hasCurve(c0)) ext = 0; else if (c0.rev) { const lim = srcLimit(p, c0); ext = lim === Infinity ? Infinity : Math.max(0, (lim - (c0.in + spanOf(c0))) / c0.speed); } else ext = c0.in / c0.speed;
    dd = clamp(dd, -Math.min(c0.start, ext), c0.dur - 0.1); n.start = c0.start + dd;
    if (dd >= 0) cut(n, dd, c0.dur, false); else { if (n.remap) n.remap = n.remap.map((q) => ({ t: q.t - dd, v: q.v })); n.dur = c0.dur - dd; if (!c0.rev) n.in = c0.in + dd * c0.speed; }
    return n;
  }
  function trimR(p, c0, nd) {
    const n = clone(c0), media = c0.type === 'video' || c0.type === 'audio' || c0.type === 'compound'; nd = Math.max(0.1, nd);
    if (!media) { n.dur = Math.min(nd, 600); refitMotion(n); return n; }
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
    if (isVisual(b)) { if (kind === 'overlay') addClip(p, b, { overlay: true }); else { b.start = Math.max(0, at - 0.001); addClip(p, b, { at: b.start }); } }
    else addClip(p, b);
    return b.id;
  }
  /* chroma key (c.ck) and AI cutout (c.cutout) */
  const CK_COLORS = [['#1fd04a', 'Green'], ['#1b4bff', 'Blue'], ['#ffffff', 'White'], ['#000000', 'Black']];
  const ckOf = (c) => Object.assign({ on: false, color: '#1fd04a', tol: 0.35, soft: 0.2, spill: 0.5 }, c.ck || {});
  const cutoutOn = (c) => !!(c.cutout && c.cutout.on);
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
  const maskOf = (c) => Object.assign({ shape: 'none', feather: 0, size: 1, inv: false }, c.mask || {});
  /* centered source crop with the given w:h ratio, for a source of sw x sh */
  function cropToRatio(sw, sh, rw, rh) {
    const tr = rw / rh, sr = sw / sh; if (Math.abs(tr - sr) < 1e-3) return { l: 0, t: 0, r: 0, b: 0 };
    if (tr < sr) { const k = (1 - tr / sr) / 2; return { l: k, t: 0, r: k, b: 0 }; } const k = (1 - sr / tr) / 2; return { l: 0, t: k, r: 0, b: k };
  }
  function moveClip(p, id, trackId, start) {
    const f = findClip(p, id); if (!f) return false; const c = f.c;
    let dest = p.tracks.find((t) => t.id === trackId) || f.tr;
    const ok = (k) => isVisual(c) ? (k === 'main' || k === 'overlay') : k === kindOfClip(c);
    if (!ok(dest.kind)) dest = f.tr;
    f.tr.clips = f.tr.clips.filter((x) => x.id !== id);
    c.start = Math.max(0, start); c.tr = null;
    if (dest.kind === 'main') { c.start = Math.max(0, start) - 0.001; dest.clips.push(c); }
    else { if (overlaps(dest, c.start, c.dur, id)) dest = laneFor(p, dest.kind, c.start, c.dur, id); dest.clips.push(c); }
    tidy(p); return true;
  }
  /* source-bound check for media clips */
  const srcLimit = (p, c) => { if (c.type === 'compound') return c.seqDur || Infinity; if (c.type === 'image' || !(c.assetId && p.assets[c.assetId])) return Infinity; return p.assets[c.assetId].dur || Infinity; };
  const MIN_SPEED = 0.1, MAX_SPEED = 100, MAX_PLAY_RATE = 16; /* browsers refuse playbackRate above 16: faster clips are seeked and muted */
  function setSpeed(p, c, sp) {
    const span = c.dur * c.speed; sp = clamp(Math.min(sp, span / 0.1), MIN_SPEED, MAX_SPEED); /* a clip is never shorter than 0.1s, and never uses more source than it had */
    c.speed = sp; c.dur = span / sp; tidy(p);
  }
  /* F221 / F236: set a clip's length directly. Video and audio change speed to fit; stills (and freeze frames) just last longer. */
  function setLength(p, c, sec) {
    if (!isFinite(sec) || sec <= 0) return;
    if (c.type === 'video' || c.type === 'audio') { setSpeed(p, c, (c.dur * c.speed) / Math.max(0.1, sec)); return; }
    c.dur = clamp(sec, 0.1, 600); refitMotion(c);
    const f = findClip(p, c.id); if (f && f.tr.kind !== 'main' && overlaps(f.tr, c.start, c.dur, c.id)) { f.tr.clips = f.tr.clips.filter((x) => x !== f.c); laneFor(p, f.tr.kind, c.start, c.dur, c.id).clips.push(c); }
    tidy(p);
  }
  /* F222: pitch-preserving time stretch (WSOLA). chs = source channel arrays, start = first source sample, m = output samples,
     rate = number or function(outputSample) giving source samples used per output sample. */
  function stretch(chs, start, m, rate) {
    const N = 1024, Hs = 256, tol = 256, L = 256, n = chs[0].length, win = new Float32Array(N), rateOf = typeof rate === 'function' ? rate : () => rate;
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const out = chs.map(() => new Float32Array(m)), norm = new Float32Array(m), x0 = chs[0]; let prev = 0, pos = start;
    for (let k = 0; k * Hs < m; k++) {
      const op = k * Hs, tg = Math.round(pos); let best = Math.min(Math.max(0, tg), Math.max(0, n - N));
      if (k > 0) {
        const ref = prev + Hs; let bs = -Infinity;
        if (ref + L < n) for (let d = -tol; d <= tol; d += 2) {
          const cand = tg + d; if (cand < 0 || cand + L >= n) continue; let sc = 0;
          for (let i = 0; i < L; i += 2) sc += x0[ref + i] * x0[cand + i];
          if (sc > bs) { bs = sc; best = cand; }
        }
      }
      for (let i = 0; i < N && op + i < m; i++) { const si = best + i; if (si >= n) break; const w = win[i]; for (let c = 0; c < chs.length; c++) out[c][op + i] += w * chs[c][si]; norm[op + i] += w; }
      prev = best; pos += Hs * rateOf(op);
    }
    out.forEach((o) => { for (let i = 0; i < m; i++) o[i] = norm[i] > 1e-3 ? o[i] / norm[i] : 0; });
    return out;
  }
  const maxDur = (p, c) => { if (c.rev) return Math.max(0.1, c.dur + c.in / c.speed); const lim = srcLimit(p, c); return lim === Infinity ? 600 : Math.max(0.1, (lim - c.in) / c.speed); };

  /* ---------- keyframes ---------- */
  const ease = (t) => t * t * (3 - 2 * t);
  /* easing for the segment that starts at a keyframe (kf.e); default 'smooth' keeps old projects unchanged */
  const EASINGS = [['smooth', 'Smooth'], ['linear', 'Linear'], ['in', 'Ease in'], ['out', 'Ease out'], ['inout', 'Strong'], ['back', 'Overshoot'], ['bounce', 'Bounce'], ['hold', 'Hold']];
  /* custom curve: 'bz:x1,y1,x2,y2' (CSS cubic-bezier, x in 0..1, y may overshoot -0.5..1.5) */
  function parseBz(name) { if (typeof name !== 'string' || name.slice(0, 3) !== 'bz:') return null; const v = name.slice(3).split(',').map(Number); return v.length === 4 && v.every(isFinite) ? [clamp(v[0], 0, 1), clamp(v[1], -0.5, 1.5), clamp(v[2], 0, 1), clamp(v[3], -0.5, 1.5)] : null; }
  function bezier(x1, y1, x2, y2, t) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    let u = t; for (let i = 0; i < 6; i++) { const x = ((ax * u + bx) * u + cx) * u - t, d = (3 * ax * u + 2 * bx) * u + cx; if (Math.abs(x) < 1e-6) break; if (Math.abs(d) < 1e-6) break; u -= x / d; }
    if (u < 0 || u > 1) { let lo = 0, hi = 1; u = t; for (let i = 0; i < 30; i++) { const x = ((ax * u + bx) * u + cx) * u; if (x < t) lo = u; else hi = u; u = (lo + hi) / 2; } }
    return ((ay * u + by) * u + cy) * u;
  }
  function easeFn(name, t) {
    t = clamp(t, 0, 1);
    const bz = parseBz(name); if (bz) return bezier(bz[0], bz[1], bz[2], bz[3], t);
    switch (name) {
      case 'linear': return t;
      case 'in': return t * t * t;
      case 'out': return 1 - Math.pow(1 - t, 3);
      case 'inout': return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      case 'back': { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
      case 'bounce': { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) { t -= 1.5 / d; return n * t * t + 0.75; } if (t < 2.5 / d) { t -= 2.25 / d; return n * t * t + 0.9375; } t -= 2.625 / d; return n * t * t + 0.984375; }
      case 'hold': return t >= 1 ? 1 : 0;
      default: return ease(t);
    }
  }
  function propAt(c, prop, lt) {
    const k = c.kf && c.kf[prop];
    if (!k || !k.length) return prop === 'v' ? c.vol : c.tf[prop] == null ? TF_DEF[prop] : c.tf[prop];
    if (lt <= k[0].t) return k[0].v;
    const L = k[k.length - 1]; if (lt >= L.t) return L.v;
    for (let i = 1; i < k.length; i++) if (lt <= k[i].t) { const a = k[i - 1], b = k[i]; return a.v + (b.v - a.v) * easeFn(a.e, (lt - a.t) / (b.t - a.t)); }
    return L.v;
  }
  function upsertKf(c, prop, lt, v) {
    const a = c.kf[prop] = c.kf[prop] || []; const e = a.find((k) => Math.abs(k.t - lt) < 0.04);
    if (e) e.v = v; else { a.push({ t: lt, v }); a.sort((p, q) => p.t - q.t); }
  }
  /* set the easing of every keyframe at local time lt (all = every keyframe of the clip) */
  function setEase(c, lt, name, all) { Object.keys(c.kf || {}).forEach((p) => (c.kf[p] || []).forEach((k) => { if (all || Math.abs(k.t - lt) < 0.04) { if (name === 'smooth') delete k.e; else k.e = name; } })); }
  const easeAt = (c, lt) => { for (const p of Object.keys(c.kf || {})) { const k = (c.kf[p] || []).find((q) => Math.abs(q.t - lt) < 0.04); if (k) return k.e || 'smooth'; } return null; };
  const kfTimes = (c) => { const o = []; Object.keys(c.kf || {}).forEach((p) => (c.kf[p] || []).forEach((k) => { if (!o.some((t) => Math.abs(t - k.t) < 0.04)) o.push(k.t); })); return o.sort((a, b) => a - b); };
  const hasKf = (c) => Object.keys(c.kf || {}).some((p) => (c.kf[p] || []).length > 0);
  const hasKfAt = (c, lt) => KF_PROPS.some((p) => (c.kf[p] || []).some((k) => Math.abs(k.t - lt) < 0.04));
  function setProp(c, prop, v, lt) { if (prop !== 'v') delete c.motion; if (c.kf[prop] && c.kf[prop].length) upsertKf(c, prop, lt, v); else if (prop === 'v') c.vol = v; else c.tf[prop] = v; }
  function toggleVolKf(c, lt) {
    const k = c.kf.v || [];
    if (k.some((q) => Math.abs(q.t - lt) < 0.04)) { const left = k.filter((q) => Math.abs(q.t - lt) >= 0.04); if (!left.length) c.vol = propAt(c, 'v', lt); c.kf.v = left; }
    else upsertKf(c, 'v', lt, propAt(c, 'v', lt));
  }
  /* F251: move every keyframe at local time `from` to `to`; one already sitting there is replaced */
  function moveKf(c, from, to) {
    to = clamp(to, 0, c.dur); delete c.motion;
    Object.keys(c.kf || {}).forEach((p) => { const a = c.kf[p] || [], m = a.filter((k) => Math.abs(k.t - from) < 0.04); if (!m.length) return;
      c.kf[p] = a.filter((k) => !m.includes(k) && Math.abs(k.t - to) >= 0.04).concat(Object.assign({}, m[0], { t: to })).sort((x, y) => x.t - y.t); });
    return to;
  }
  /* F252: the previous (dir -1) or next (dir 1) keyframe time, or null */
  const kfNear = (c, lt, dir) => { const t = kfTimes(c).filter((x) => x >= -0.001 && x <= c.dur + 0.001 && (dir < 0 ? x < lt - 0.04 : x > lt + 0.04)); return t.length ? (dir < 0 ? t[t.length - 1] : t[0]) : null; };
  const clearMotion = (c) => { delete c.motion; const keep = Object.assign({}, c.kf); KF_PROPS.forEach((p) => delete keep[p]); c.kf = keep; }; /* volume, colour, effect and text keys stay */
  function toggleKf(c, lt) {
    delete c.motion;
    if (hasKfAt(c, lt)) KF_PROPS.forEach((p) => { if (c.kf[p]) c.kf[p] = c.kf[p].filter((k) => Math.abs(k.t - lt) >= 0.04); });
    else KF_PROPS.forEach((p) => upsertKf(c, p, lt, propAt(c, p, lt)));
  }
  function applyKfPreset(c, name) {
    const pr = KF_PRESETS[name]; if (!pr) return; clearMotion(c);
    Object.keys(pr).forEach((p) => { c.kf[p] = pr[p].map((q) => ({ t: q[0] * c.dur, v: q[1] })); });
  }
  /* F263: Ken Burns for photos. Neighbouring photos get different moves; `motion` lets the move follow a change of length. */
  function autoMotion(p, c) {
    const photos = []; p.tracks.forEach((tr) => tr.clips.forEach((x) => { if (x.type === 'image') photos.push(x); }));
    photos.sort((a, b) => a.start - b.start);
    const name = AUTO_MOTION[Math.max(0, photos.indexOf(c)) % AUTO_MOTION.length]; applyKfPreset(c, name); c.motion = name;
  }
  const autoMotionAll = (p) => { let n = 0; p.tracks.forEach((tr) => tr.clips.forEach((c) => { if (c.type === 'image' && !c.freeze && !tr.locked) { autoMotion(p, c); n++; } })); return n; };
  const refitMotion = (c) => { const m = c.motion; if (m) { applyKfPreset(c, m); c.motion = m; } };

  /* ---------- grading ---------- */
  function copyGrade(p, src) {
    let n = 0; p.tracks.forEach((tr) => { if (!tr.locked) tr.clips.forEach((c) => { if (c.id !== src.id && (c.type === 'video' || c.type === 'image')) { c.adj = clone(src.adj || {}); c.filter = clone(src.filter); if (src.lut) c.lut = clone(src.lut); else delete c.lut; if (src.grade) c.grade = clone(src.grade); else delete c.grade; n++; } }); }); return n;
  }
  function effAdj(c) {
    const f = FILTERS.find((x) => x.id === c.filter.id), k = (c.filter.k == null ? 100 : c.filter.k) / 100, o = {};
    ADJ_KEYS.forEach((key) => { o[key] = ((f && f.a[key]) || 0) * k + ((c.adj && c.adj[key]) || 0); });
    return o;
  }
  function cssFilter(a) {
    const f = [];
    if (a.ex) f.push('brightness(' + Math.pow(2, a.ex / 50).toFixed(3) + ')'); /* exposure: +-100 = +-2 stops */
    if (a.br) f.push('brightness(' + Math.max(0, 1 + a.br / 100).toFixed(3) + ')');
    if (a.co) f.push('contrast(' + Math.max(0, 1 + a.co / 100).toFixed(3) + ')');
    if (a.sa) f.push('saturate(' + Math.max(0, 1 + a.sa / 100).toFixed(3) + ')');
    if (a.hu) f.push('hue-rotate(' + (a.hu * 1.8).toFixed(1) + 'deg)');
    if (a.bl > 0) f.push('blur(' + (a.bl / 6).toFixed(2) + 'px)');
    if (a.sep) f.push('sepia(' + clamp(a.sep / 100, 0, 1).toFixed(2) + ')');
    if (a.gray) f.push('grayscale(' + clamp(a.gray / 100, 0, 1).toFixed(2) + ')');
    return f.join(' ') || 'none';
  }

  const TR_VIS = { video: 1, image: 1, compound: 1 };
  /* the clip this clip's transition would start from: the one before it on the main track, or the touching one before it on an overlay track (F493) */
  function trPrev(p, c) {
    const f = findClip(p, c.id); if (!f || (f.tr.kind !== 'main' && f.tr.kind !== 'overlay')) return null;
    const cl = f.tr.clips.slice().sort((x, y) => x.start - y.start), i = cl.indexOf(f.c); if (i < 1) return null; const a = cl[i - 1];
    if (f.tr.kind === 'overlay' && !(TR_VIS[a.type] && TR_VIS[c.type] && Math.abs(c.start - (a.start + a.dur)) < 0.02)) return null;
    return a;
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
          if (b.tr && !a.disabled && !b.disabled && Math.abs(b.start - (a.start + a.dur)) < 0.02) {
            const d = Math.min(b.tr.dur, a.dur, b.dur), a0 = b.start - d / 2;
            if (t >= a0 && t < a0 + d) { items.push({ a, b, type: b.tr.type, p: (t - a0) / d, tr: b.tr }); return; }
          }
        }
        const c = cl.find((x) => t >= x.start && t < x.start + x.dur); if (c && !c.disabled) items.push({ c, main: true });
      } else if (tr.kind === 'overlay') {
        /* F493: two touching picture clips on one overlay track can have a transition, same rules as the main track */
        const cl = tr.clips.slice().sort((x, y) => x.start - y.start), pair = new Set();
        for (let i = 0; i < cl.length - 1; i++) {
          const a = cl[i], b = cl[i + 1];
          if (b.tr && !a.disabled && !b.disabled && TR_VIS[a.type] && TR_VIS[b.type] && Math.abs(b.start - (a.start + a.dur)) < 0.02) {
            const d = Math.min(b.tr.dur, a.dur, b.dur), a0 = b.start - d / 2;
            if (t >= a0 && t < a0 + d) { items.push({ a, b, type: b.tr.type, p: (t - a0) / d, tr: b.tr, ov: true }); pair.add(a); pair.add(b); }
          }
        }
        cl.forEach((c) => { if (!pair.has(c) && !c.disabled && t >= c.start && t < c.start + c.dur) items.push({ c }); });
      }
    });
    return items;
  }
  /* Auto-ducking: a clip with c.duck (0..0.9 = how much quieter) dips while any OTHER clip with sound is playing; 0.25 s ramps either side. Returns a gain multiplier 0.1..1. */
  const soundAt = (p, c, t) => { for (const tr of p.tracks) { if (!trackAudible(p, tr)) continue; for (const o of tr.clips) { if (o === c || o.id === c.id || o.disabled || o.duck > 0 || (o.type !== 'video' && o.type !== 'audio') || o.muted || !(propAt(o, 'v', t - o.start) > 0.05)) continue; if (t >= o.start && t < o.start + o.dur) return true; } } return false; };
  function duckGain(p, c, t) {
    const amt = Math.max(0, Math.min(0.9, c && c.duck || 0)); if (!amt || !p) return 1;
    return Duck.clipGain(amt, Duck.level((x) => soundAt(p, c, x), t, { attack: 0.25, hold: 0, release: 0.25 }));
  }
  /* per-clip EQ: lc = low-cut (voice clean, removes rumble/hum below 90 Hz), lo/mid/hi in dB (-12..12). */
  /* voice changer presets: hp/lp cut (Hz), ring = ring-mod rate (Hz, 0 = off), delay (s) / fb / wet for echo */
  const VOICES = [['none', 'None', {}], ['phone', 'Telephone', { hp: 400, lp: 3200 }], ['mega', 'Megaphone', { hp: 500, lp: 4000, delay: 0.05, fb: 0.25, wet: 0.25 }], ['robot', 'Robot', { ring: 48 }], ['echo', 'Echo', { delay: 0.22, fb: 0.42, wet: 0.5 }], ['cave', 'Cave', { delay: 0.09, fb: 0.62, wet: 0.55, lp: 5000 }]];
  /* noise gate presets: thr = open threshold (linear peak), floor = gain while closed */
  const DENOISE = [['off', 'Off', {}], ['light', 'Light', { thr: 0.01, floor: 0.35 }], ['strong', 'Strong', { thr: 0.03, floor: 0.05 }]];
  const COMPS = { off: null, light: { threshold: -20, ratio: 2 }, medium: { threshold: -26, ratio: 3.5 }, strong: { threshold: -32, ratio: 6 } };
  const masterOf = (p) => clamp(p.master == null ? 1 : +p.master, 0, 2);
  const lufsOf = (p) => (p.lufs === 'off' ? null : +p.lufs || -16);
  function toggleMarker(p, t, tol) { const l = p.markers || [], i = l.findIndex((m) => Math.abs(m - t) <= (tol || 0.1)); p.markers = i < 0 ? l.concat(Math.round(t * 100) / 100).sort((a, b) => a - b) : l.filter((_, k) => k !== i); return i < 0; }
  function detachAudio(p, v) { v.muted = true; const a = baseClip({ type: 'audio', assetId: v.assetId, start: v.start, dur: v.dur, in: v.in, speed: v.speed, keepPitch: v.keepPitch }); a.from = v.id; addClip(p, a); return a; }
  function reattachAudio(p, id) {
    let v = null; const gone = (x) => x.type === 'audio' && (x.id === id || x.from === id);
    p.tracks.forEach((t) => t.clips.forEach((x) => { if (x.id === id) v = x; }));
    if (v && v.type === 'audio') { const src = v.from; v = null; p.tracks.forEach((t) => t.clips.forEach((x) => { if (x.id === src) v = x; })); }
    if (!v) return false; p.tracks.forEach((t) => { t.clips = t.clips.filter((x) => !(gone(x) && (x.id === id || x.from === v.id))); }); v.muted = false; return true;
  }
  const denoiseOf = (c) => (DENOISE.find((v) => v[0] === c.denoise) || DENOISE[0])[2];
  const voiceOf = (c) => (VOICES.find((v) => v[0] === c.voice) || VOICES[0])[2];
  const eqOf = (c) => Object.assign({ lc: false, lo: 0, mid: 0, hi: 0 }, c.eq || {});
  const EQ_BANDS = [['lowshelf', 120, 0.7, 'lo'], ['peaking', 1200, 0.9, 'mid'], ['highshelf', 6000, 0.7, 'hi']];
  const activeOf = (p, kinds, t) => { const out = []; p.tracks.forEach((tr) => { if (!tr.hidden && kinds.includes(tr.kind)) tr.clips.forEach((c) => { if (!c.disabled && t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6) out.push(c); }); }); return out; };

  /* ---------- beats from peaks (20/s) ---------- */
  /* ---- smart edits (pure) ---- */
  /* Quiet stretches of a clip's source audio. peaks: 0..1 per 1/rate s. Returns [{a,b}] in source seconds, each at least minLen long, trimmed by pad so speech isn't clipped. */
  function findSilences(peaks, o) {
    o = o || {}; const rate = o.rate || 20, minLen = o.minLen || 0.6, pad = o.pad == null ? 0.12 : o.pad, out = [];
    let sorted = Array.from(peaks).sort((x, y) => x - y), floor = sorted[Math.floor(sorted.length * 0.1)] || 0, loud = sorted[Math.floor(sorted.length * 0.9)] || 0;
    const th = o.thresh != null ? o.thresh : Math.max(0.03, floor + (loud - floor) * 0.15); let s = -1;
    for (let i = 0; i <= peaks.length; i++) {
      const q = i < peaks.length && peaks[i] < th;
      if (q && s < 0) s = i; else if (!q && s >= 0) { const a = s / rate + pad, b = i / rate - pad; if (b - a >= minLen - 2 * pad) out.push({ a, b }); s = -1; }
    }
    return out;
  }
  /* The n loudest non-overlapping windows of `len` seconds. Returns [{a,b,score}] sorted by time. */
  function findHighlights(peaks, n, len, o) {
    const rate = (o && o.rate) || 20, w = Math.max(1, Math.round(len * rate)); if (peaks.length < w) return [];
    const pre = new Float64Array(peaks.length + 1); for (let i = 0; i < peaks.length; i++) pre[i + 1] = pre[i] + peaks[i];
    const sc = []; for (let i = 0; i + w <= peaks.length; i++) sc.push([pre[i + w] - pre[i], i]); sc.sort((x, y) => y[0] - x[0]);
    const pick = []; for (const [s, i] of sc) { if (pick.length >= n) break; if (pick.every((p) => Math.abs(p.i - i) >= w)) pick.push({ i, s }); }
    return pick.map((p) => ({ a: p.i / rate, b: (p.i + w) / rate, score: p.s / w })).sort((x, y) => x.a - y.a);
  }
  /* Cut source-time ranges out of a clip (video or audio, constant speed). Main track closes the gaps. Returns the number of cuts. */
  function cutRanges(p, id, ranges) {
    const f = findClip(p, id); if (!f || hasCurve(f.c) || f.c.rev) return 0; const c0 = f.c, span = c0.start + c0.dur;
    const tl = ranges.map((r) => ({ a: c0.start + Math.max(0, ltAt(c0, r.a)), b: c0.start + Math.min(c0.dur, ltAt(c0, r.b)) })).filter((r) => r.b - r.a > 0.05).sort((x, y) => y.a - x.a); let n = 0;
    tl.forEach((r) => {
      const cur = findClip(p, id); if (!cur) return; const c = cur.c, end = c.start + c.dur;
      let mid = c.id;
      if (r.b < end - 0.1) splitAt(p, c.id, r.b);
      if (r.a > c.start + 0.1) { const m = splitAt(p, c.id, r.a); if (m) mid = m; else return; } else if (r.a > c.start + 1e-6 && r.b < end - 0.1) { return; }
      removeClip(p, mid); n++;
    });
    return n;
  }
  /* Offset (tf.x, tf.y) that centres a point of interest (cx, cy in 0..1 of the source) when a clip fills the canvas. */
  function reframeOffset(cx, cy, srcRatio, canvasRatio) {
    const R = srcRatio / canvasRatio, ow = Math.max(1, R), oh = Math.max(1, 1 / R);
    return { x: clamp((0.5 - cx) * ow, -(ow - 1) / 2, (ow - 1) / 2), y: clamp((0.5 - cy) * oh, -(oh - 1) / 2, (oh - 1) / 2) };
  }
  /* Thin a beat list to cuts at least minGap apart, inside [lo, hi]. */
  function pickCuts(beats, lo, hi, minGap) {
    const out = []; let last = lo; (beats || []).slice().sort((a, b) => a - b).forEach((t) => { if (t > lo + 0.1 && t < hi - 0.1 && t - last >= minGap) { out.push(t); last = t; } }); return out;
  }
  /* Split every main-track clip at the given timeline times. Returns the number of cuts made. */
  function cutAt(p, times) {
    let n = 0; times.slice().sort((a, b) => b - a).forEach((t) => { const tr = p.tracks.find((x) => x.kind === 'main'); if (!tr) return; const c = tr.clips.find((k) => t > k.start + 0.1 && t < k.start + k.dur - 0.1); if (c && splitAt(p, c.id, t)) n++; }); return n;
  }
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
  const snap = (p) => JSON.stringify({ tracks: p.tracks, markers: p.markers, ratio: p.ratio, bg: p.bg, name: p.name, master: p.master, lufs: p.lufs, tp: p.tp == null ? null : p.tp, lp: p.lp || null, wm: p.watermark || null, bar: p.bar || null, sequences: p.sequences || null, outro: p.outro || null, activeSequenceId: p.activeSequenceId || null });
  function History(limit) { this.u = []; this.r = []; this.l = limit || 80; }
  History.prototype.push = function (s) { if (this.u[this.u.length - 1] === s) return; this.u.push(s); if (this.u.length > this.l) this.u.shift(); this.r.length = 0; };
  History.prototype.undo = function (cur) { if (!this.u.length) return null; this.r.push(cur); return this.u.pop(); };
  History.prototype.redo = function (cur) { if (!this.r.length) return null; this.u.push(cur); return this.r.pop(); };
  function restore(p, s) { const o = JSON.parse(s); p.tracks = o.tracks; p.markers = o.markers; p.ratio = o.ratio; p.bg = o.bg; p.master = o.master; p.lufs = o.lufs; p.tp = o.tp == null ? undefined : o.tp; p.lp = o.lp || undefined; p.watermark = o.wm || undefined; p.bar = o.bar || undefined; p.outro = o.outro || undefined; p.name = o.name; if (o.sequences) p.sequences = o.sequences; else delete p.sequences; if (o.activeSequenceId) p.activeSequenceId = o.activeSequenceId; else delete p.activeSequenceId; tidy(p); }

  const fmt = (s) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };

  root.EdModel = { boomerang, loopClip, setRemap, DECO_COLORS, FX_PARAMS, fxParams, fxParam, fxVal, setFxParam, resetFxParams, setFxKind, fxStackAt, fxTargetsAt, fxOrphan, setFxTarget, stackFx, moveFxInStack, uid, clamp, clone, RATIOS, ratioOf, customId, FILTERS, ADJ, ADJ_KEYS, FX, TRANSITIONS, pickCuts, cutAt, findSilences, findHighlights, cutRanges, reframeOffset, reaim, followClip, TEXT_PRESETS, TEXT_TEMPLATES, templateClip, FONTS, ANIM_IN, ANIM_OUT, ANIM_LOOP, STICKERS, BLENDS, MASKS, CK_COLORS, ckOf, cutoutOn, CROP_RATIOS, SPEED_CURVES, KF_PROPS, KF_PRESETS, KF_TRACKS, CLIP_IN, CLIP_OUT, COMBOS, toggleVolKf, moveKf, kfNear, clearMotion, autoMotion, autoMotionAll,
    hasCurve, mAt, srcAt, rateAt, ltAt, cut, trimL, trimR, toggleReverse, setCurve, pasteClip, duckGain, copyGrade, COMPS, masterOf, lufsOf, toggleMarker, detachAudio, reattachAudio, eqOf, VOICES, voiceOf, DENOISE, denoiseOf, EQ_BANDS, cropOf, maskOf, parseSRT, toSRT, cropToRatio,
    newProject, baseClip, textClip, stickerClip, shapeClip, SHAPE_GLYPH, WM_POS, fxClip, kindOfClip, findClip, duration, contentEnd, OUTRO_S, trackAudible, audible, mainTrack, repack, overlaps, laneFor, tidy, displayLanes, addClip, removeClip, dupClip, splitAt, moveClip,
    srcLimit, setSpeed, setLength, stretch, MIN_SPEED, MAX_SPEED, MAX_PLAY_RATE, maxDur, ease, propAt, EASINGS, parseBz, bezier, easeFn, trPrev, setEase, easeAt, kfTimes, upsertKf, hasKf, hasKfAt, setProp, toggleKf, applyKfPreset, effAdj, cssFilter, plan, activeOf, detectBeats, snap, History, restore, fmt };
  if (typeof module !== 'undefined') module.exports = root.EdModel;
})(typeof window !== 'undefined' ? window : globalThis);
