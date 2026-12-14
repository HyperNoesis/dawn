/* Step 2.7: frame blending (F231), time remap (F237), boomerang (F238), loop N times (F239). Time maths lives in model.js. */
(function (root) {
  'use strict';
  const M = root.EdModel, Engine = root.EdEngine;

  /* Cross-fades each new source frame in from the one before it, so slow motion steps less. Runs one source frame behind.
     A jump (scrub, cut) starts afresh. Used by preview and export, because both draw frames in order. */
  function wrapEngine(E) {
    const src = E.prototype._src; if (src.__s27) return false;
    const fn = function (c, t) {
      const el = src.call(this, c, t);
      if (!el || !c.fblend || c.type !== 'video' || t == null) return el;
      const lt = Math.max(0, t - c.start); if (M.rateAt(c, lt) >= 0.99 && !c.remap) return el;
      const w = el.videoWidth || el.width, h = el.videoHeight || el.height; if (!w || !h) return el;
      const a = this.assets[c.assetId] || {}, fps = a.fps || 30, pos = M.srcAt(c, lt) * fps, i = Math.floor(pos + 1e-6);
      const all = this._fb || (this._fb = new Map()); let s = all.get(c.id);
      if (!s) { const mk = () => { const cv = root.document.createElement('canvas'); return { cv, x: cv.getContext('2d') }; }; s = { prev: mk(), cur: mk(), out: mk(), i: null }; all.set(c.id, s); }
      [s.prev, s.cur, s.out].forEach((q) => { if (q.cv.width !== w || q.cv.height !== h) { q.cv.width = w; q.cv.height = h; s.i = null; } });
      if (s.i !== i) {
        const next = s.i !== null && Math.abs(i - s.i) === 1;
        if (next) { const q = s.prev; s.prev = s.cur; s.cur = q; }
        s.cur.x.drawImage(el, 0, 0, w, h); if (!next) s.prev.x.drawImage(el, 0, 0, w, h); s.i = i;
      }
      const u = Math.max(0, Math.min(1, pos - i)), o = s.out.x;
      o.globalAlpha = 1; o.drawImage(s.prev.cv, 0, 0); o.globalAlpha = c.rev ? 1 - u : u; o.drawImage(s.cur.cv, 0, 0); o.globalAlpha = 1;
      return s.out.cv;
    };
    fn.__s27 = true; E.prototype._src = fn; return true;
  }

  root.EdS27 = { wrapEngine };
  if (Engine && M) wrapEngine(Engine);

  const U = root.EdUI; if (!U || !U.PANELS.speed) return;
  const S = U.S, h = U.h, edit = U.edit, toast = U.toast;
  const build = U.PANELS.speed.build;
  U.PANELS.speed.build = function (body) {
    build.call(this, body);
    const f = U.selClip(); if (!f || (f.c.type !== 'video' && f.c.type !== 'image')) return; const c = f.c;
    const chip = (label, on, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: fn }, label);
    body.append(U.ui.sect('Repeat'), h('div', { class: 'chips' },
      chip('Boomerang', false, () => { edit(() => M.boomerang(S.p, c.id)); toast('Added a backwards copy'); }),
      [2, 3, 5, 10].map((n) => chip('Play ' + n + ' times', false, () => edit(() => M.loopClip(S.p, c.id, n))))));
    if (c.type !== 'video') return;
    const lt = () => Math.max(0, Math.min(c.dur, S.eng.t - c.start)), asset = S.eng.assets[c.assetId] || {};
    body.append(h('div', { class: 'chips' }, chip('Frame blending', c.fblend, () => { edit(() => { c.fblend = !c.fblend; }); U.renderSheet(); })),
      U.ui.sect('Time remap'), h('p', { class: 'mut' }, 'Move the playhead, then pick which moment of the video shows there. Remapped clips have no sound.'),
      U.ui.slider('Video moment (s)', 0, asset.dur || c.in + c.dur * c.speed, 0.05, () => M.srcAt(c, lt()), (v) => { M.setRemap(c, lt(), v); }, (v) => v.toFixed(2)));
    if (c.remap) body.append(h('p', { class: 'mut' }, c.remap.length + ' remap points. Clear them before changing speed.'),
      h('div', { class: 'chips' }, chip('Clear time remap', false, () => { edit(() => { delete c.remap; }); U.renderSheet(); })));
  };
})(typeof window !== 'undefined' ? window : globalThis);
