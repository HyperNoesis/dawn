/* Batch 4. Free: marker list with jump and delete (F124), save frame as PNG, zebra overexposure warning, clipped shadows and highlights readout.
   Pro-only tools: Dehaze and Clarity in the Adjust panel. A clip that uses one is flagged Pro on its own (the badge on the timeline, the count in the toolbar and the
   line in the export check all read that flag) and the flag is removed again when the slider goes back to zero. Everything else stays free.
   Dehaze is part of the colour filter chain and Clarity is a high-pass overlay in the engine, so preview and export draw them the same way. The maths is pure and unit-tested. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const PRO = { dh: 'Dehaze', cl: 'Clarity' };

  /* ---------- pure ---------- */
  /* Share of pixels crushed to black and blown to white (RGBA bytes in, fractions out). */
  function clipStats(d, lo, hi) {
    lo = lo == null ? 4 : lo; hi = hi == null ? 251 : hi; let n = 0, s = 0, h = 0;
    for (let i = 0; i + 3 < d.length; i += 4) { if (d[i + 3] < 8) continue; n++; const m = Math.max(d[i], d[i + 1], d[i + 2]), l = Math.min(d[i], d[i + 1], d[i + 2]); if (m <= lo) s++; else if (l >= hi) h++; }
    return n ? { shadows: s / n, highlights: h / n } : { shadows: 0, highlights: 0 };
  }
  /* Diagonal stripes where any channel is nearly white. RGBA bytes w x h; transparent elsewhere. */
  function zebraMask(d, w, h, thr) {
    thr = thr == null ? 250 : thr; const out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; if (d[i + 3] < 8 || Math.min(d[i], d[i + 1], d[i + 2]) < thr) continue;
      if (((x + y) >> 1) % 4 < 2) { out[i] = 255; out[i + 1] = 40; out[i + 2] = 120; out[i + 3] = 235; }
    }
    return out;
  }
  /* The CSS filter pieces Dehaze adds: more contrast and colour with a touch less light; below zero it adds haze. */
  function dehazeFilter(v) { if (!v) return ''; const k = clamp(v, -100, 100) / 100; return 'contrast(' + Math.max(0, 1 + 0.35 * k).toFixed(3) + ') saturate(' + Math.max(0, 1 + 0.25 * k).toFixed(3) + ') brightness(' + Math.max(0, 1 - 0.1 * k).toFixed(3) + ')'; }
  /* Flag clips that use a Pro-only tool, unflag the ones that stopped. Returns how many clips are Pro because of these tools. */
  function proSync(p) {
    let n = 0; ((p && p.tracks) || []).forEach((t) => (t.clips || []).forEach((c) => {
      const names = Object.keys(PRO).filter((k) => c.adj && c.adj[k]).map((k) => PRO[k]);
      if (names.length) { if (!c.pro || c.proAuto) { c.pro = true; c.proAuto = true; c.proName = names.join(' + '); } n++; }
      else if (c.proAuto) { delete c.pro; delete c.proAuto; delete c.proName; }
    })); return n;
  }
  const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  const API = { PRO, clipStats, zebraMask, dehazeFilter, proSync, fmt };
  root.EdBatch4 = API; if (typeof module !== 'undefined') module.exports = API;
  if (typeof document === 'undefined' || !root.EdUI || !root.EdModel) return;

  /* ---------- Pro tools wired into the model and engine ---------- */
  const U = root.EdUI, M = root.EdModel, S = U.S, h = U.h, toast = U.toast;
  if (!M.ADJ.some((a) => a.k === 'dh')) { M.ADJ.push({ k: 'dh', n: 'Dehaze' }, { k: 'cl', n: 'Clarity' }); M.ADJ_KEYS.push('dh', 'cl'); }
  const baseCss = M.cssFilter; M.cssFilter = function (a) { const b = baseCss.call(this, a), x = dehazeFilter(a && a.dh); return x ? (b === 'none' ? x : b + ' ' + x) : b; };
  const baseTidy = M.tidy; M.tidy = function (p) { const r = baseTidy.apply(this, arguments); try { proSync(p); } catch (e) { /* flags are best effort */ } return r; };
  const tmp = document.createElement('canvas');
  /* Clarity: a high-pass of the frame laid over it with the overlay blend. Cut to the frame's own alpha so cutout edges get no halo. */
  function clarity(x, k) {
    const cv = x.canvas, w = cv.width, hh = cv.height; if (!w || !hh) return;
    tmp.width = w; tmp.height = hh; const t = tmp.getContext('2d'); t.clearRect(0, 0, w, hh); t.drawImage(cv, 0, 0);
    t.globalAlpha = 0.5; t.filter = 'blur(' + Math.max(2, Math.round(w / 70)) + 'px) invert(1)'; t.drawImage(cv, 0, 0); t.filter = 'none'; t.globalAlpha = 1;
    t.globalCompositeOperation = 'destination-in'; t.drawImage(cv, 0, 0); t.globalCompositeOperation = 'source-over';
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'overlay'; x.globalAlpha = clamp(k / 100 * 0.9, 0, 1); x.drawImage(tmp, 0, 0); x.restore();
  }
  if (root.EdEngine) { const P = root.EdEngine.prototype, baseTone = P._tone; P._tone = function (x, a) { baseTone.call(this, x, a); if (a && a.cl > 0) { try { clarity(x, a.cl); } catch (e) { /* keep the frame as it is */ } } }; }

  /* ---------- page parts ---------- */
  const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage can be off */ } };
  const sect = (t) => h('div', { class: 'sect' }, t);
  const samp = document.createElement('canvas');
  function sample(wd) {
    const cv = S.eng && S.eng.cv; if (!cv || !cv.width) return null; const w = wd || 160, hh = Math.max(1, Math.round(w * cv.height / cv.width)); samp.width = w; samp.height = hh;
    const x = samp.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, w, hh); try { return { d: x.getImageData(0, 0, w, hh).data, w, h: hh }; } catch (e) { return null; }
  }
  /* zebra overlay on the preview */
  const wrap = document.getElementById('cvWrap'); let zebraOn = lsGet('genesis.zebra', '0') === '1', zebra = null, zTimer = 0;
  function drawZebra() {
    if (!zebra) return; const s = sample(200); const x = zebra.getContext('2d'); if (!s) { x.clearRect(0, 0, zebra.width, zebra.height); return; }
    zebra.width = s.w; zebra.height = s.h; x.putImageData(new ImageData(zebraMask(s.d, s.w, s.h), s.w, s.h), 0, 0);
  }
  function setZebra(on) {
    zebraOn = on; lsSet('genesis.zebra', on ? '1' : '0'); clearInterval(zTimer);
    if (on && wrap) { if (!zebra) { zebra = h('canvas', { class: 'zebra', 'aria-hidden': 'true' }); wrap.append(zebra); } zebra.hidden = false; drawZebra(); zTimer = setInterval(drawZebra, 400); }
    else if (zebra) zebra.hidden = true;
  }
  setZebra(zebraOn);

  const picClip = (f) => f && f.c && (f.c.type === 'video' || f.c.type === 'image');
  const baseAdj = U.PANELS.adjust && U.PANELS.adjust.build;
  if (baseAdj) U.PANELS.adjust.build = function (body) {
    baseAdj.call(this, body); const f = U.selClip(); if (!picClip(f)) return;
    /* Pro tag on the two Pro sliders */
    Array.from(body.querySelectorAll('*')).forEach((el) => { if (!el.children.length && (el.textContent === 'Dehaze' || el.textContent === 'Clarity')) el.append(' ', root.GenesisPro ? root.GenesisPro.badge('tag') : h('span', { class: 'pro-badge', title: 'Pro' }, 'PRO')); });
    const stats = h('p', { class: 'mut small clipstat', 'data-act': 'clip-stats' }, 'Move the playhead onto the clip to measure it.');
    const zb = h('button', { class: 'chip' + (zebraOn ? ' on' : ''), 'data-act': 'zebra', 'aria-pressed': String(zebraOn), onclick: () => { setZebra(!zebraOn); zb.classList.toggle('on', zebraOn); zb.setAttribute('aria-pressed', String(zebraOn)); } }, 'Zebra: blown highlights');
    const tick = () => { if (!stats.isConnected) return; const s = sample(); if (s) { const c = clipStats(s.d), pc = (v) => (v * 100 < 0.1 ? '0' : (v * 100).toFixed(v * 100 < 10 ? 1 : 0)) + '%'; stats.textContent = 'Crushed shadows ' + pc(c.shadows) + ' · blown highlights ' + pc(c.highlights); } setTimeout(tick, 500); };
    body.append(sect('Exposure check'), h('div', { class: 'chips' }, zb), stats); tick();
  };

  /* markers, save frame */
  function openMarkers() {
    if (document.querySelector('.modal')) return; const list = (S.p.markers || []).slice().sort((a, b) => a - b); let m = null;
    const rows = list.length ? list.map((t) => h('div', { class: 'mrow', 'data-t': String(t) }, h('b', null, fmt(t)),
      h('button', { class: 'chip', 'data-act': 'marker-go', onclick: () => { m.close(); U.seekTo(t); } }, 'Go'),
      h('button', { class: 'chip', 'data-act': 'marker-del', onclick: () => { U.edit(() => { S.p.markers = S.p.markers.filter((x) => x !== t); }); m.close(); openMarkers(); } }, 'Delete'))) : [h('p', { class: 'mut' }, 'No markers yet. Tap the flag button in the timeline bar to drop one at the playhead.')];
    m = U.modal([h('h3', null, 'Markers' + (list.length ? ' (' + list.length + ')' : '')), h('div', { class: 'mlist' }, rows),
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', 'data-act': 'marker-add', onclick: () => { U.edit(() => { M.toggleMarker(S.p, S.eng.t, 0.05); }); m.close(); openMarkers(); } }, 'Add at playhead'),
        list.length ? h('button', { class: 'btn', 'data-act': 'marker-clear', onclick: () => { U.edit(() => { S.p.markers = []; }); m.close(); toast('Markers cleared'); } }, 'Clear all') : null,
        h('button', { class: 'btn key', onclick: () => m.close() }, 'Done'))]);
  }
  function saveFrame() {
    const cv = S.eng && S.eng.cv; if (!cv) return;
    cv.toBlob((b) => { if (!b) { toast('Could not save this frame'); return; } const a = document.createElement('a'), name = ((S.p && S.p.name) || 'frame').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'frame';
      a.href = URL.createObjectURL(b); a.download = name + ' ' + fmt(S.eng.t).replace(':', '-') + '.png'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Frame saved'); }, 'image/png');
  }
  const baseCanvas = U.PANELS.canvas && U.PANELS.canvas.build;
  if (baseCanvas) U.PANELS.canvas.build = function (body) {
    baseCanvas.call(this, body); const n = (S.p.markers || []).length;
    body.append(sect('Tools'), h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'open-markers', onclick: openMarkers }, 'Markers' + (n ? ' (' + n + ')' : '')), h('button', { class: 'chip', 'data-act': 'save-frame', onclick: saveFrame }, 'Save frame as PNG')));
  };
  const mk = document.getElementById('btnMark');
  if (mk) { let lp = 0, fired = false; mk.addEventListener('pointerdown', () => { fired = false; lp = setTimeout(() => { fired = true; openMarkers(); }, 600); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach((e) => mk.addEventListener(e, () => clearTimeout(lp))); mk.addEventListener('click', (e) => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true); }
  const css = document.createElement('style');
  css.textContent = '.zebra{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;image-rendering:pixelated}.mlist{max-height:46vh;overflow:auto;margin:8px 0}.mrow{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line,#2a2a2a)}.mrow b{flex:1;font-variant-numeric:tabular-nums}.clipstat{margin-top:6px}';
  document.head.append(css);
})(typeof window !== 'undefined' ? window : globalThis);
