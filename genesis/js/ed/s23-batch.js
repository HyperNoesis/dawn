/* Batch 3 (editor, ten small tools that sit on the existing engine):
   F429 histogram, F427 waveform, F428 vectorscope (Adjust panel), F431 auto colour correct, reset adjustments,
   F152 compare with the original colour (hold), F147 late-frame indicator, F119 loop playback, project info (Canvas panel).
   The maths is pure and unit-tested (tools/unit/s23-batch.test.js). The page parts only read the preview canvas and never change the picture or the export. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  /* ---------- pure maths ---------- */
  /* RGBA bytes in, per-channel histograms (256 bins), means (0..1), 1st and 99th luma percentile and mean saturation out. */
  function analyse(d) {
    const hist = { r: new Uint32Array(256), g: new Uint32Array(256), b: new Uint32Array(256), l: new Uint32Array(256) };
    let n = 0, sr = 0, sg = 0, sb = 0, sl = 0, ss = 0;
    for (let i = 0; i + 3 < d.length; i += 4) {
      if (d[i + 3] < 8) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2], l = Math.round(luma(r, g, b)), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      hist.r[r]++; hist.g[g]++; hist.b[b]++; hist.l[l]++; n++; sr += r; sg += g; sb += b; sl += l; ss += mx ? (mx - mn) / mx : 0;
    }
    if (!n) return { n: 0, hist, mean: { r: 0, g: 0, b: 0, l: 0 }, sat: 0, p1: 0, p99: 1 };
    const pct = (p) => { let acc = 0; const want = n * p; for (let i = 0; i < 256; i++) { acc += hist.l[i]; if (acc >= want) return i / 255; } return 1; };
    return { n, hist, mean: { r: sr / n / 255, g: sg / n / 255, b: sb / n / 255, l: sl / n / 255 }, sat: ss / n, p1: pct(0.01), p99: pct(0.99) };
  }
  /* Suggested changes to add to the clip's Adjust values (br, co, sa, te). Stretches the tones to fill the range, aims the average at about mid grey,
     lifts dull colour, calms very strong colour and nudges the white balance towards neutral. A well-exposed frame gets about zero. */
  function autoFix(st) {
    if (!st || !st.n) return { br: 0, co: 0, sa: 0, te: 0 };
    const span = Math.max(0.1, st.p99 - st.p1);
    const co = clamp(Math.round((0.94 / span - 1) * 60), -30, 40);
    /* the engine applies brightness (a multiplier) and then contrast (a pivot on mid grey), so pick the multiplier that leaves the average a little under mid grey after the contrast step */
    const k = 1 + co / 100, m = (0.5 - 0.02 / k) / Math.max(0.02, st.mean.l);
    const br = clamp(Math.round((m - 1) * 100), -50, 50);
    const sa = st.sat < 0.22 ? clamp(Math.round((0.22 - st.sat) * 150), 0, 25) : st.sat > 0.62 ? -clamp(Math.round((st.sat - 0.62) * 150), 0, 25) : 0;
    let te = clamp(Math.round((st.mean.b - st.mean.r) * 80), -20, 20); if (Math.abs(te) < 3) te = 0;
    return { br: Math.abs(br) < 3 ? 0 : br, co: Math.abs(co) < 3 ? 0 : co, sa, te };
  }
  /* Luma waveform: one column of the output per slice of the picture, bright where many pixels share that brightness. Returns RGBA bytes ow x oh. */
  function waveform(d, w, h, ow, oh) {
    const acc = new Uint32Array(ow * oh);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; if (d[i + 3] < 8) continue;
      const cx = Math.min(ow - 1, Math.floor(x / w * ow)), row = oh - 1 - Math.round(luma(d[i], d[i + 1], d[i + 2]) / 255 * (oh - 1));
      acc[row * ow + cx]++;
    }
    const ref = Math.max(2, h * (w / ow) * 0.05), out = new Uint8ClampedArray(ow * oh * 4);
    for (let k = 0; k < acc.length; k++) { const v = Math.min(1, acc[k] / ref), o = k * 4; out[o] = 40 * v; out[o + 1] = 255 * v; out[o + 2] = 110 * v; out[o + 3] = 255; }
    return out;
  }
  /* Vectorscope: where the picture's colours sit (Cb across, Cr up). Grey lands in the middle. Returns RGBA bytes size x size. */
  function vectorscope(d, size) {
    const acc = new Uint32Array(size * size); let n = 0;
    for (let i = 0; i + 3 < d.length; i += 4) {
      if (d[i + 3] < 8) continue; const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
      const cb = -0.1687 * r - 0.3313 * g + 0.5 * b, cr = 0.5 * r - 0.4187 * g - 0.0813 * b;
      const x = clamp(Math.round((cb + 0.5) * (size - 1)), 0, size - 1), y = clamp(Math.round((0.5 - cr) * (size - 1)), 0, size - 1);
      acc[y * size + x]++; n++;
    }
    const ref = Math.max(2, n * 0.004), out = new Uint8ClampedArray(size * size * 4);
    for (let k = 0; k < acc.length; k++) { const v = Math.min(1, Math.pow(acc[k] / ref, 0.6)), o = k * 4; out[o] = 255 * v; out[o + 1] = 210 * v; out[o + 2] = 120 * v; out[o + 3] = 255; }
    return out;
  }
  /* Late frames: how many screen refreshes were missed. base is the shortest gap seen (the screen's rhythm). */
  function lateFrames(gap, base) { if (!(gap > 0) || gap > 1000) return 0; const b = clamp(base || 16.7, 6.9, 33.4); return gap > b * 1.5 ? Math.max(0, Math.round(gap / b) - 1) : 0; }
  /* Numbers for the Canvas panel's Project info block. */
  function projectInfo(p, M) {
    const types = {}; let clips = 0; (p.tracks || []).forEach((t) => (t.clips || []).forEach((c) => { clips++; types[c.type] = (types[c.type] || 0) + 1; }));
    const r = M.ratioOf(p.ratio), dur = M.duration(p), s = Math.round(dur), mm = Math.floor(s / 60);
    return { length: mm + ':' + String(s % 60).padStart(2, '0'), seconds: dur, canvas: r.custom ? r.w + '×' + r.h : (p.ratio || '9:16'), fps: p.fps || 30, tracks: (p.tracks || []).length, clips, types, markers: (p.markers || []).length, media: Object.keys(p.assets || {}).length };
  }
  const API = { analyse, autoFix, waveform, vectorscope, lateFrames, projectInfo };
  root.EdBatch3 = API; if (typeof module !== 'undefined') module.exports = API;
  if (typeof document === 'undefined' || !root.EdUI || !root.EdUI.PANELS) return;

  /* ---------- page parts ---------- */
  const U = root.EdUI, S = U.S, M = U.M, h = U.h, PANELS = U.PANELS, edit = U.edit, toast = U.toast;
  const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage can be off */ } };
  const sect = (t) => h('div', { class: 'sect' }, t);
  const samp = document.createElement('canvas');
  function sample() {
    const cv = S.eng && S.eng.cv; if (!cv || !cv.width) return null;
    const w = 160, hh = Math.max(1, Math.round(160 * cv.height / cv.width)); samp.width = w; samp.height = hh;
    const x = samp.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, w, hh);
    try { return { d: x.getImageData(0, 0, w, hh).data, w, h: hh }; } catch (e) { return null; }
  }
  const isPic = (f) => f && f.c && (f.c.type === 'video' || f.c.type === 'image');

  /* scopes */
  const KINDS = [['hist', 'Histogram'], ['wave', 'Waveform'], ['parade', 'Parade'], ['vec', 'Vectorscope']];
  function scopeBox() {
    const W = 296, H = 100; let kind = lsGet('genesis.scope', 'hist'); if (!KINDS.some((k) => k[0] === kind)) kind = 'hist';
    const cv = h('canvas', { class: 'scope', width: W, height: H, 'data-scope': kind, 'aria-label': 'Colour scope of the preview' }), x = cv.getContext('2d');
    const seg = h('div', { class: 'seg scope-tabs' }, KINDS.map((k) => h('button', { class: kind === k[0] ? 'on' : '', 'data-kind': k[0], onclick: () => { kind = k[0]; lsSet('genesis.scope', kind); cv.dataset.scope = kind; Array.from(seg.children).forEach((b) => b.classList.toggle('on', b.dataset.kind === kind)); draw(); } }, k[1])));
    function draw() {
      x.fillStyle = '#0e0e10'; x.fillRect(0, 0, W, H); const s = sample(); if (!s) return;
      if (kind === 'hist') {
        const st = analyse(s.d); let mx = 1; ['r', 'g', 'b', 'l'].forEach((c) => { for (let i = 1; i < 255; i++) mx = Math.max(mx, st.hist[c][i]); });
        x.globalCompositeOperation = 'lighter';
        [['r', 'rgba(255,70,70,.6)'], ['g', 'rgba(70,255,110,.6)'], ['b', 'rgba(80,130,255,.6)']].forEach(([c, col]) => { x.fillStyle = col; for (let i = 0; i < 256; i++) { const bh = Math.min(H, st.hist[c][i] / mx * H * 0.95); x.fillRect(i / 256 * W, H - bh, W / 256 + 0.6, bh); } });
        x.globalCompositeOperation = 'source-over'; x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1; x.beginPath();
        for (let i = 0; i < 256; i++) { const yy = H - Math.min(H, st.hist.l[i] / mx * H * 0.95); i ? x.lineTo(i / 255 * W, yy) : x.moveTo(0, yy); } x.stroke();
      } else if (kind === 'wave') {
        const px = waveform(s.d, s.w, s.h, W, H); x.putImageData(new ImageData(px, W, H), 0, 0);
        x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 1; [0, 0.25, 0.5, 0.75, 1].forEach((f) => { const yy = Math.round(f * (H - 1)) + 0.5; x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); });
      } else if (kind === 'parade' && root.EdColourPro) {
        x.putImageData(new ImageData(root.EdColourPro.parade(s.d, s.w, s.h, W, H), W, H), 0, 0); x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 1;
        [0, 0.25, 0.5, 0.75, 1].forEach((f) => { const yy = Math.round(f * (H - 1)) + 0.5; x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); });
      } else {
        const sz = H, px = vectorscope(s.d, sz), ox = Math.round((W - sz) / 2); x.putImageData(new ImageData(px, sz, sz), ox, 0);
        const cx = ox + sz / 2, cy = sz / 2, rr = sz / 2 - 2; x.strokeStyle = 'rgba(255,255,255,.2)'; x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.moveTo(cx - rr, cy); x.lineTo(cx + rr, cy); x.moveTo(cx, cy - rr); x.lineTo(cx, cy + rr); x.stroke();
        const a = 123 * Math.PI / 180; x.strokeStyle = 'rgba(214,173,112,.7)'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * rr, cy - Math.sin(a) * rr); x.stroke(); /* skin-tone line */
      }
    }
    const timer = setInterval(() => { if (!cv.isConnected) { clearInterval(timer); return; } draw(); }, 400); draw();
    return h('div', { class: 'scopebox' }, seg, cv);
  }
  function autoColour() {
    const f = U.selClip(); if (!isPic(f)) { toast('Select a video or photo clip first'); return; }
    const s = sample(); if (!s) { toast('Move the playhead onto the clip first'); return; }
    const st = analyse(s.d), fix = autoFix(st); if (!st.n) { toast('Nothing to measure here'); return; }
    if (!fix.br && !fix.co && !fix.sa && !fix.te) { toast('Colour already looks balanced'); return; }
    edit(() => { Object.keys(fix).forEach((k) => { if (fix[k]) f.c.adj[k] = clamp((f.c.adj[k] || 0) + fix[k], -100, 100); }); });
    toast('Auto colour applied. Tap again to refine, or Reset.'); U.renderSheet && U.renderSheet();
  }
  const baseAdj = PANELS.adjust && PANELS.adjust.build;
  if (baseAdj) PANELS.adjust.build = function (body) {
    baseAdj.call(this, body); const f = U.selClip(); if (!isPic(f)) return;
    const c = f.c;
    body.prepend(sect('Scopes'), scopeBox());
    body.append(sect('Quick fixes'), h('div', { class: 'chips' },
      h('button', { class: 'chip', 'data-act': 'auto-colour', onclick: autoColour }, 'Auto colour'),
      h('button', { class: 'chip', 'data-act': 'reset-adjust', onclick: () => { if (!Object.keys(c.adj || {}).length) { toast('Nothing to reset'); return; } edit(() => { c.adj = {}; }); toast('Adjustments reset'); U.renderSheet && U.renderSheet(); } }, 'Reset adjustments')),
    h('p', { class: 'mut small' }, 'Auto colour measures the picture in the preview and adds a small correction. It is a starting point, not a verdict.'));
  };

  /* project info */
  const baseCanvas = PANELS.canvas && PANELS.canvas.build;
  if (baseCanvas) PANELS.canvas.build = function (body) {
    baseCanvas.call(this, body); const i = projectInfo(S.p, M), rows = [['Length', i.length], ['Canvas', i.canvas + ' · ' + i.fps + ' fps'], ['Tracks', String(i.tracks)], ['Clips', i.clips + (i.clips ? ' (' + Object.keys(i.types).map((k) => i.types[k] + ' ' + k).join(', ') + ')' : '')], ['Markers', String(i.markers)], ['Media files', String(i.media)]];
    body.append(sect('Project info'), h('dl', { class: 'pinfo', 'data-act': 'project-info' }, rows.map((r) => [h('dt', null, r[0]), h('dd', null, r[1])]).flat()));
  };

  /* stage chips: compare (hold), loop */
  const stage = document.getElementById('stage');
  if (stage) {
    let saved = null; const redraw = () => (S.eng && !S.eng.playing ? S.eng.renderAt(S.eng.t) : null);
    const cmp = h('button', { class: 'cmp-btn', 'data-act': 'compare', 'aria-label': 'Hold to see the original colour' }, 'Original');
    const down = (e) => {
      e.preventDefault(); if (saved || !S.p) return; saved = [];
      S.p.tracks.forEach((t) => t.clips.forEach((c) => { if ((c.adj && Object.keys(c.adj).length) || (c.filter && c.filter.id && c.filter.id !== 'none')) { saved.push([c, c.adj, c.filter]); c.adj = {}; c.filter = { id: 'none', k: 100 }; } }));
      if (!saved.length) { saved = null; toast('No colour changes to compare'); return; } cmp.classList.add('on'); redraw();
    };
    const up = () => { if (!saved) return; saved.forEach(([c, a, fl]) => { c.adj = a; c.filter = fl; }); saved = null; cmp.classList.remove('on'); redraw(); };
    cmp.addEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => cmp.addEventListener(ev, up));
    let loop = lsGet('genesis.loop', '0') === '1';
    const lp = h('button', { class: 'loop-pill' + (loop ? ' on' : ''), 'data-act': 'loop', 'aria-pressed': String(loop), 'aria-label': 'Loop playback', onclick: () => { loop = !loop; lsSet('genesis.loop', loop ? '1' : '0'); lp.classList.toggle('on', loop); lp.setAttribute('aria-pressed', String(loop)); toast(loop ? 'Loop on' : 'Loop off'); } }, 'Loop');
    stage.append(cmp, lp);
    const tc = document.querySelector('.trans .tc'), pill = h('span', { class: 'late-pill', hidden: true, role: 'status', title: 'Frames the preview showed late during the last playback. Export is not affected.' }); if (tc) tc.append(pill);
    let last = 0, base = 33.4, late = 0, was = false;
    const watch = (ts) => {
      const e = S.eng, on = !!(e && e.playing);
      if (on) {
        if (!was) { late = 0; last = 0; base = 33.4; pill.hidden = true; }
        if (last) { const gap = ts - last; if (gap > 4 && gap < base) base = gap; late += lateFrames(gap, base); if (late) { pill.hidden = false; pill.textContent = late + ' late'; } }
        last = ts;
      } else if (was && loop && e && e.dur > 0 && e.t >= e.dur - 0.02) { e.t = 0; e.play(); U.updPlay && U.updPlay(); }
      was = on; requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }
  const css = document.createElement('style');
  css.textContent = '.scopebox{margin:4px 0 10px}.scope{display:block;width:100%;height:auto;border-radius:10px;background:#0e0e10}.scope-tabs{margin-bottom:6px}' +
    '.cmp-btn,.loop-pill{position:absolute;z-index:4;min-height:44px;min-width:44px;padding:0 12px;border:0;border-radius:22px;background:rgba(0,0,0,.6);color:#fff;font-size:.75rem;left:8px}.cmp-btn{top:8px;touch-action:none;user-select:none}.cmp-btn.on,.loop-pill.on{background:var(--gold,#D6AD70);color:#111}.loop-pill{bottom:8px}' +
    '.late-pill{margin-left:8px;padding:2px 8px;border-radius:10px;background:rgba(255,140,60,.2);color:#ffb070;font-size:.7rem}.pinfo{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:6px 0}.pinfo dt{color:var(--mut,#9a9a9a)}.pinfo dd{margin:0}';
  document.head.append(css);
})(typeof window !== 'undefined' ? window : globalThis);
