/* Step 2.8: keyframes for colour adjustments (F242), effect settings (F243), filter strength (F246) and text style (F247),
   copy and paste of keyframes (F250), loop animations for video and stickers (F256).
   The extra tracks live in c.kf beside the transform ones, so split, trim, easing, the curve editor and the timeline diamonds work on them.
   Track names: 'adj:<key>', 'flt', 'fxi', 'fxp:<key>', 'txt:<field>'. */
(function (root) {
  'use strict';
  const M = root.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null), Engine = root.EdEngine;
  const NEAR = 0.04;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, u) => {
    if (typeof a === 'number') return a + (b - a) * u;
    const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(Math.max(0, Math.min(255, v + (q[i] - v) * u))).toString(16).padStart(2, '0')).join('');
  };
  function valueAt(track, lt) {
    if (lt <= track[0].t) return track[0].v;
    for (let i = 1; i < track.length; i++) if (lt <= track[i].t) { const a = track[i - 1], b = track[i]; return mix(a.v, b.v, M.easeFn(a.e, (lt - a.t) / (b.t - a.t))); }
    return track[track.length - 1].v;
  }
  const extra = (k) => k.indexOf(':') > 0 || k === 'flt' || k === 'fxi';
  const has = (c, p) => !!(c.kf && c.kf[p] && c.kf[p].length);
  /* the clip as it is at local time lt; the clip itself is returned when nothing extra is keyframed */
  function resolve(c, lt) {
    const keys = c.kf ? Object.keys(c.kf).filter((k) => extra(k) && c.kf[k].length) : [];
    if (!keys.length) return c;
    const v = Object.assign({}, c);
    keys.forEach((k) => {
      const val = valueAt(c.kf[k], lt), i = k.indexOf(':'), group = i < 0 ? k : k.slice(0, i), name = k.slice(i + 1);
      if (group === 'adj') { if (v.adj === c.adj) v.adj = Object.assign({}, c.adj); v.adj[name] = val; }
      else if (group === 'flt') v.filter = Object.assign({}, c.filter, { k: val });
      else if (group === 'fxi') v.fxi = val;
      else if (group === 'fxp') { if (v.fxp === c.fxp) v.fxp = Object.assign({}, c.fxp); v.fxp = v.fxp || {}; v.fxp[name] = val; }
      else if (group === 'txt') { if (v.text === c.text) v.text = Object.assign({}, c.text); v.text[name] = val; }
    });
    return v;
  }
  function upsert(c, p, lt, val) {
    c.kf = c.kf || {}; const t = (c.kf[p] || []).slice(), i = t.findIndex((k) => Math.abs(k.t - lt) < NEAR);
    if (i >= 0) t[i] = Object.assign({}, t[i], { v: val }); else t.push({ t: lt, v: val });
    c.kf[p] = t.sort((a, b) => a.t - b.t);
  }
  /* add a key at lt, or remove the one there; removing the last one leaves that value as the fixed setting */
  function toggle(c, p, lt, val, setBase) {
    if (has(c, p) && c.kf[p].some((k) => Math.abs(k.t - lt) < NEAR)) {
      const left = c.kf[p].filter((k) => Math.abs(k.t - lt) >= NEAR);
      if (left.length) c.kf[p] = left; else { delete c.kf[p]; setBase(val); }
    } else upsert(c, p, lt, val);
  }
  const copyKeys = (c) => {
    const all = Object.keys(c.kf || {}).filter((k) => c.kf[k].length); if (!all.length) return null;
    const first = Math.min(...all.map((k) => c.kf[k][0].t)), out = {};
    all.forEach((k) => { out[k] = c.kf[k].map((q) => Object.assign({}, q, { t: q.t - first })); });
    return out;
  };
  /* paste so the first key lands at lt; keys past the end of the clip are left out. Returns how many were placed. */
  function pasteKeys(c, clip, lt) {
    let n = 0; c.kf = c.kf || {}; delete c.motion;
    Object.keys(clip).forEach((k) => clip[k].forEach((q) => {
      const t = lt + q.t; if (t < -0.001 || t > c.dur + 0.001) return;
      upsert(c, k, t, q.v); const got = c.kf[k].find((x) => Math.abs(x.t - t) < NEAR); if (q.e) got.e = q.e; else delete got.e; n++;
    }));
    return n;
  }

  function wrapEngine(E) {
    const P = E.prototype; if (P.__s32) return false; P.__s32 = true;
    ['_layer', '_adjust', '_fx', '_text'].forEach((name) => {
      const orig = P[name];
      P[name] = function (c, t, ...rest) { return orig.call(this, resolve(c, t - c.start), t, ...rest); };
    });
    return true;
  }

  root.EdKeys = { valueAt, resolve, upsert, toggle, copyKeys, pasteKeys, wrapEngine, has };
  if (typeof module !== 'undefined') module.exports = root.EdKeys;
  if (Engine) wrapEngine(Engine);

  const U = root.EdUI; if (!U || !U.PANELS.adjust) return;
  const S = U.S, h = U.h, edit = U.edit, slider = U.ui.slider;
  let clipboard = null;
  const ltOf = (c) => Math.max(0, Math.min(c.dur, S.eng.t - c.start));
  const diamond = (c, path, read, setBase) => h('button', { class: 'chip', 'data-kf': path, 'aria-label': 'Keyframe at playhead', onclick: () => edit(() => toggle(c, path, ltOf(c), read(), setBase)) }, '◆');
  /* swap the panel's plain slider for one that edits the keyframe track, and add its diamond */
  function swap(body, syncs, c, o) {
    const old = Array.from(body.querySelectorAll('.row.sl')).find((r) => { const l = r.querySelector('label'); return l && l.textContent === o.label && !r.dataset.kfDone; });
    if (!old) return;
    const read = () => (has(c, o.path) ? valueAt(c.kf[o.path], ltOf(c)) : o.base());
    const row = slider(o.label, o.min, o.max, o.step, read, (v) => { if (has(c, o.path)) upsert(c, o.path, ltOf(c), v); else o.setBase(v); }, o.fmt);
    const btn = diamond(c, o.path, read, o.setBase); row.dataset.kfDone = '1'; row.append(btn); old.replaceWith(row);
    const mark = () => btn.classList.toggle('on', has(c, o.path) && c.kf[o.path].some((k) => Math.abs(k.t - ltOf(c)) < NEAR));
    mark(); syncs.push(() => { row.sync(); mark(); });
  }
  const round = (v) => String(Math.round(v * 100) / 100);
  const clipRows = (c) => h('div', { class: 'chips', 'data-box': 'kf-copy' },
    h('button', { class: 'chip', 'data-act': 'kf-copy', onclick: () => { const k = copyKeys(c); if (!k) { U.toast('This clip has no keyframes yet'); return; } clipboard = k; U.toast('Keyframes copied'); U.renderSheet(); } }, 'Copy keyframes'),
    clipboard ? h('button', { class: 'chip', 'data-act': 'kf-paste', onclick: () => { let n = 0; edit(() => { n = pasteKeys(c, clipboard, ltOf(c)); }); U.toast(n ? 'Keyframes pasted' : 'No room on this clip'); } }, 'Paste at playhead') : null);
  function extend(panel, fn) {
    const p = U.PANELS[panel]; if (!p) return; const build = p.build;
    p.build = function (body) {
      build.call(this, body); const f = U.selClip(); if (!f) return;
      const syncs = [], prev = S.refresh; fn(body, f.c, syncs);
      if (syncs.length) S.refresh = () => { if (prev) prev(); syncs.forEach((s) => s()); };
    };
  }

  extend('adjust', (body, c, syncs) => {
    if (!['video', 'image', 'compound', 'adjust'].includes(c.type)) return;
    M.ADJ.forEach((a) => swap(body, syncs, c, { label: a.n, path: 'adj:' + a.k, min: ['bl', 'vi', 'gr', 'fa', 'shp', 'cl'].includes(a.k) ? 0 : -100, max: 100, step: 1, fmt: (v) => Math.round(v), base: () => (c.adj && c.adj[a.k]) || 0, setBase: (v) => { c.adj = c.adj || {}; c.adj[a.k] = v; } }));
    body.append(clipRows(c));
  });
  extend('filters', (body, c, syncs) => {
    if (!c.filter) return;
    swap(body, syncs, c, { label: 'Strength', path: 'flt', min: 0, max: 100, step: 1, fmt: (v) => Math.round(v) + '%', base: () => (c.filter.k == null ? 100 : c.filter.k), setBase: (v) => { c.filter = Object.assign({}, c.filter, { k: v }); } });
  });
  extend('effects', (body, c, syncs) => {
    if (c.type !== 'fx') return;
    swap(body, syncs, c, { label: 'Intensity', path: 'fxi', min: 0, max: 100, step: 1, fmt: (v) => Math.round(v) + '%', base: () => (c.fxi == null ? 65 : c.fxi), setBase: (v) => { c.fxi = v; } });
    M.fxParams(c.fx).filter((q) => q.kind !== 'enum').forEach((q) => swap(body, syncs, c, { label: q.n, path: 'fxp:' + q.id, min: q.min, max: q.max, step: q.step, fmt: round, base: () => M.fxVal(c, q.id), setBase: (v) => { M.setFxParam(c, q.id, v); } }));
    body.append(clipRows(c));
  });
  extend('text', (body, c, syncs) => {
    if (c.type !== 'text' || !c.text) return; const T = c.text;
    [['Size', 'size', 10, 90, 1, () => T.size], ['Letter spacing', 'spacing', -2, 20, 0.5, () => T.spacing || 0], ['Outline width', 'strokeW', 0, 12, 0.5, () => T.strokeW || 3]]
      .forEach(([label, key, min, max, step, base]) => swap(body, syncs, c, { label, path: 'txt:' + key, min, max, step, fmt: round, base, setBase: (v) => { c.text[key] = v; } }));
    if (!body.querySelector('[data-kf^="txt:"]')) return;
    const read = () => (has(c, 'txt:color') ? valueAt(c.kf['txt:color'], ltOf(c)) : c.text.color);
    body.append(h('div', { class: 'chips', 'data-box': 'kf-colour' }, h('span', { class: 'mut' }, 'Colour keyframes: '),
      h('input', { type: 'color', value: read(), 'aria-label': 'Text colour at playhead', onchange: (e) => edit(() => { if (has(c, 'txt:color')) upsert(c, 'txt:color', ltOf(c), e.target.value); else c.text.color = e.target.value; }) }),
      diamond(c, 'txt:color', read, (v) => { c.text.color = v; })), clipRows(c));
  });
  extend('transform', (body, c) => {
    if (c.type === 'video' || c.type === 'image' || c.type === 'compound' || c.type === 'sticker') {
      body.append(h('p', { class: 'mut' }, 'Loop: repeats for the whole clip.'), h('div', { class: 'chips', 'data-box': 'kf-loop' }, [['none', 'None'], ['pulse', 'Pulse'], ['swing', 'Swing'], ['bob', 'Bob'], ['shake', 'Shake'], ['blink', 'Blink']]
        .map(([v, l]) => h('button', { class: 'chip' + ((c.aLoop || 'none') === v ? ' on' : ''), 'data-loop': v, onclick: () => edit(() => { c.aLoop = v; }) }, l))));
    }
    body.append(clipRows(c));
  });
})(typeof window !== 'undefined' ? window : globalThis);
