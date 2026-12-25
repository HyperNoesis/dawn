/* Step 2.6: mask keyframes (F201), luma key (F207), text mask (F195), text behind person (F216), outline styles live in engine _deco (F215).
   Loads after masktools.js, so its _layer wrapper is the outermost one and preview and export share it. */
(function (root) {
  'use strict';
  const M = root.EdModel, Engine = root.EdEngine;
  const KEYS = { mx: 'mx', my: 'my', mr: 'rot', ms: 'size', mf: 'feather' }; /* c.kf track -> c.mask field; in c.kf so split and trim shift them */
  const hasMaskKf = (c) => !!c.kf && Object.keys(KEYS).some((k) => c.kf[k] && c.kf[k].length);
  const at = (track, t) => {
    if (t <= track[0].t) return track[0].v;
    for (let i = 1; i < track.length; i++) if (t <= track[i].t) { const a = track[i - 1], b = track[i], u = (t - a.t) / (b.t - a.t); return a.v + (b.v - a.v) * u * u * (3 - 2 * u); }
    return track[track.length - 1].v;
  };
  const maskAt = (c, lt) => { const m = Object.assign({}, M.maskOf(c)); Object.keys(KEYS).forEach((k) => { const tr = c.kf && c.kf[k]; if (tr && tr.length) m[KEYS[k]] = at(tr, lt); }); return m; };
  const upsert = (c, k, t, v) => { const tr = c.kf[k] = (c.kf[k] || []).filter((q) => Math.abs(q.t - t) >= 0.04); tr.push({ t, v }); tr.sort((a, b) => a.t - b.t); };
  const keyMask = (c, lt, change) => { const m = Object.assign(maskAt(c, lt), change); Object.keys(KEYS).forEach((k) => upsert(c, k, lt, m[KEYS[k]])); };

  /* dark / bright are 0..100 cut-off levels, soft is the width of the ramp */
  function lumaKey(d, o) {
    const lo = (o.dark || 0) * 2.55, hi = 255 - (o.bright || 0) * 2.55, s = Math.max(1, (o.soft == null ? 8 : o.soft) * 2.55);
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const y = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      let k = 1;
      if (o.dark > 0) k *= Math.max(0, Math.min(1, (y - lo) / s + 0.5));
      if (o.bright > 0) k *= Math.max(0, Math.min(1, (hi - y) / s + 0.5));
      d[i + 3] *= k;
    }
  }
  function textMask(x, str, b) {
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in';
    x.translate(b.cx, b.cy); x.rotate(b.r * Math.PI / 180); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 100px sans-serif'; const size = Math.min(100 * b.w * 0.94 / Math.max(1, x.measureText(str).width), b.h * 0.9);
    x.font = '900 ' + size + 'px sans-serif'; x.fillStyle = 'black'; x.fillText(str, 0, 0); x.restore();
  }
  const behind = (c) => !!(c.textBehind && c.cutout && c.cutout.on);

  function wrapEngine(E) {
    const layer = E.prototype._layer, text = E.prototype._text; if (layer.__s26) return false;
    const fn = function (c, t, L) {
      const lt = t - c.start, v = Object.assign({}, c, { deco: null });
      if (hasMaskKf(c)) v.mask = maskAt(c, lt);
      if (behind(c) && !this._front) v.cutout = null; /* base pass keeps the background */
      if (!layer.call(this, v, t, L)) return false;
      const b = this.boxes[c.id];
      if (c.luma && (c.luma.dark > 0 || c.luma.bright > 0)) { try { const img = L.x.getImageData(0, 0, this.w, this.h); lumaKey(img.data, c.luma); L.x.putImageData(img, 0, 0); } catch (_) { /* locked picture: draw it without the key */ } }
      if (c.tmask && b) textMask(L.x, c.tmask, b);
      this._deco(L, behind(c) && !this._front ? {} : c);
      return true;
    };
    fn.__s26 = true; E.prototype._layer = fn;
    E.prototype._text = function (c, t) {
      text.call(this, c, t); if (c.cap) return; /* captions stay in front */
      M.activeOf(this.p, ['video', 'image'], t).filter(behind).forEach((p) => { this._front = true; try { if (this._layer(p, t, this.L[0])) this._comp(this.L[0], p, t); } finally { this._front = false; } });
    };
    return true;
  }

  root.EdS26 = { maskAt, keyMask, hasMaskKf, lumaKey, wrapEngine };
  if (Engine && M) wrapEngine(Engine);

  const U = root.EdUI; if (!U || !U.PANELS.crop || !U.PANELS.key) return;
  const S = U.S, h = U.h, edit = U.edit, slider = U.ui.slider, media = () => { const f = U.selClip(); return f && (f.c.type === 'video' || f.c.type === 'image') ? f.c : null; };
  const crop = U.PANELS.crop.build;
  U.PANELS.crop.build = function (body) {
    crop.call(this, body); const c = media(); if (!c) return;
    body.append(h('p', { class: 'mut' }, 'Text mask: the clip shows only inside these letters.'),
      h('input', { type: 'text', value: c.tmask || '', maxlength: 40, placeholder: 'Type a word', 'aria-label': 'Text mask', onchange: (e) => edit(() => { c.tmask = e.target.value.trim(); }) }));
    if (M.maskOf(c).shape === 'none') return;
    const lt = () => Math.max(0, Math.min(c.dur, S.eng.t - c.start));
    const taken = ['Mask position X', 'Mask position Y', 'Mask rotation', 'Size', 'Band width', 'Feather'];
    body.querySelectorAll('.row.sl').forEach((r) => { const l = r.querySelector('label'); if (l && taken.includes(l.textContent)) r.remove(); });
    const set = (o) => { if (hasMaskKf(c)) keyMask(c, lt(), o); else c.mask = Object.assign(M.maskOf(c), o); };
    [['Mask position X', 'mx', -1, 1, 0.005], ['Mask position Y', 'my', -1, 1, 0.005], ['Mask rotation', 'rot', -180, 180, 1], ['Size', 'size', 0.2, 1.5, 0.01], ['Feather', 'feather', 0, 100, 1]]
      .forEach(([label, key, a, z, st]) => body.append(slider(label, a, z, st, () => maskAt(c, lt())[key], (v) => set({ [key]: v }), (v) => String(Math.round(v * 100) / 100))));
    body.append(h('div', { class: 'chips' }, h('button', { class: 'chip', onclick: () => edit(() => keyMask(c, lt(), {})) }, 'Keyframe mask here'),
      hasMaskKf(c) ? h('button', { class: 'chip warn', onclick: () => edit(() => { c.mask = maskAt(c, lt()); Object.keys(KEYS).forEach((k) => delete c.kf[k]); }) }, 'Clear mask keyframes') : null));
  };
  const key = U.PANELS.key.build;
  U.PANELS.key.build = function (body) {
    key.call(this, body); const c = media(); if (!c) return;
    body.append(h('p', { class: 'mut' }, 'Luma key: remove dark or bright areas.'));
    [['Remove dark', 'dark', 0], ['Remove bright', 'bright', 0], ['Softness', 'soft', 8]].forEach(([label, k, def]) => body.append(slider(label, 0, 100, 1, () => (c.luma && c.luma[k] != null ? c.luma[k] : def), (v) => { c.luma = Object.assign({}, c.luma, { [k]: v }); }, (v) => String(Math.round(v)))));
    body.append(h('div', { class: 'chips' }, h('button', { class: 'chip' + (c.textBehind ? ' on' : ''), 'aria-pressed': String(!!c.textBehind), onclick: () => { edit(() => { c.textBehind = !c.textBehind; }); if (c.textBehind && !(c.cutout && c.cutout.on)) U.toast('Run Cutout on this clip first'); U.renderSheet(); } }, 'Text behind person')));
  };
})(typeof window !== 'undefined' ? window : globalThis);
