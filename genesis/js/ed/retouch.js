/* Step 3.18: face retouch. F520 skin smoothing, F521 even skin tone, F522 teeth and eye brighten, F523 under-eye softening, F530 disclosure label,
   F526 makeup (lips, blush, brows), F529 one chosen person.
   OFF by default. "Find faces" runs MediaPipe FaceMesh (already vendored) over the clip once and stores the landmarks on the clip, so the
   retouch itself is drawn by the engine (preview and export identical) and costs nothing to analyse again. Edits stay inside the face outline;
   eyes, brows and lips are protected from smoothing. Data: c.retouch = { on, skin, tone, teeth, eyes, under, label:{on,text,pos}, track:{step,faces} } */
(function (root) {
  'use strict';
  const L = root.EdRetouchLogic, M = root.EdModel, E = root.EdEngine, U = root.EdUI;
  if (!L || !M || !E) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const doc = root.document;
  const scratch = {};
  function cvs(key, w, h) { let c = scratch[key]; if (!c) c = scratch[key] = doc.createElement('canvas'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const x = c.getContext('2d', { willReadFrequently: false }); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.clearRect(0, 0, w, h); return { cv: c, x }; }
  const poly = (x, p) => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath(); };

  /* one face, all five adjustments, on the bounding box of the face only (small and fast) */
  function retouchFace(Lr, regs, map, R, fw) {
    const bb = regs.bbox, p0 = map(bb.x0, bb.y0), p1 = map(bb.x1, bb.y1), pad = fw * 0.25, W = Lr.cv.width, H = Lr.cv.height;
    const xs = [p0[0], p1[0], map(bb.x0, bb.y1)[0], map(bb.x1, bb.y0)[0]], ys = [p0[1], p1[1], map(bb.x0, bb.y1)[1], map(bb.x1, bb.y0)[1]];
    const bx = Math.floor(clamp(Math.min(...xs) - pad, 0, W)), by = Math.floor(clamp(Math.min(...ys) - pad, 0, H)), bw = Math.ceil(clamp(Math.max(...xs) + pad, 0, W)) - bx, bh = Math.ceil(clamp(Math.max(...ys) + pad, 0, H)) - by;
    if (bw < 8 || bh < 8) return;
    const S = cvs('S', bw, bh), P = cvs('P', bw, bh), K = cvs('K', bw, bh); S.x.drawImage(Lr.cv, bx, by, bw, bh, 0, 0, bw, bh);
    const loc = (pl) => pl.map((q) => { const c = map(q[0], q[1]); return [c[0] - bx, c[1] - by]; });
    const skin = loc(regs.skin), holes = regs.holes.map(loc), eyes = regs.eyes.map(loc), teeth = loc(regs.teeth), under = regs.under.map(loc);
    const mask = (fill, feather, minus) => { K.x.setTransform(1, 0, 0, 1, 0, 0); K.x.globalCompositeOperation = 'source-over'; K.x.filter = 'none'; K.x.clearRect(0, 0, bw, bh); K.x.fillStyle = '#000'; K.x.filter = feather >= 0.5 ? 'blur(' + feather.toFixed(1) + 'px)' : 'none'; fill(K.x); if (minus) { K.x.globalCompositeOperation = 'destination-out'; minus.forEach((h) => { poly(K.x, h); K.x.fill(); }); } K.x.globalCompositeOperation = 'source-over'; K.x.filter = 'none'; return K.cv; };
    const blurred = (r) => { P.x.setTransform(1, 0, 0, 1, 0, 0); P.x.globalCompositeOperation = 'source-over'; P.x.clearRect(0, 0, bw, bh); P.x.filter = 'blur(' + Math.max(0.5, r).toFixed(1) + 'px)'; P.x.drawImage(S.cv, 0, 0); P.x.filter = 'none'; return P; };
    const place = (src, m, alpha, comp) => { /* draw src through mask m onto S */
      const T = cvs('U', bw, bh); T.x.drawImage(src, 0, 0); T.x.globalCompositeOperation = 'destination-in'; T.x.drawImage(m, 0, 0); T.x.globalCompositeOperation = 'source-over';
      S.x.save(); S.x.globalAlpha = alpha; S.x.globalCompositeOperation = comp || 'source-over'; S.x.drawImage(T.cv, 0, 0); S.x.restore();
    };
    const tint = (m, color, alpha, comp) => { const T = cvs('T', bw, bh); T.x.fillStyle = color; T.x.fillRect(0, 0, bw, bh); place(T.cv, m, alpha, comp); };
    const skinMask = () => mask((x) => { poly(x, skin); x.fill(); }, fw * 0.018, holes);
    if (R.skin > 0) { const sm = skinMask(); place(blurred(fw * (0.004 + 0.009 * R.skin)).cv, sm, 0.3 + 0.55 * R.skin); }
    if (R.tone > 0) { const sm = skinMask(); place(blurred(fw * 0.1).cv, sm, 0.75 * R.tone, 'color'); }
    if (R.under > 0) {
      const um = mask((x) => under.forEach((u) => { poly(x, u); x.fill(); }), fw * 0.02); const sm = blurred(fw * 0.03); place(sm.cv, um, 0.9 * R.under);
      const um2 = mask((x) => under.forEach((u) => { poly(x, u); x.fill(); }), fw * 0.03); tint(um2, '#ffe6d6', 0.22 * R.under, 'screen');
    }
    if (R.teeth > 0) { const tm = mask((x) => { poly(x, teeth); x.fill(); }, fw * 0.004); tint(tm, '#808080', 0.55 * R.teeth, 'saturation'); tint(tm, '#ffffff', 0.3 * R.teeth, 'screen'); }
    if (R.eyes > 0) { const em = mask((x) => eyes.forEach((e) => { poly(x, e); x.fill(); }), fw * 0.004); tint(em, '#ffffff', 0.28 * R.eyes, 'screen'); }
    /* F526 makeup */
    if (R.lip > 0) { const lips = loc(regs.lips), mouth = loc(regs.mouth), lm = mask((x) => { poly(x, lips); x.fill(); }, fw * 0.006, [mouth]); tint(lm, R.lipColor || '#b3263e', 0.55 * R.lip, 'color'); tint(lm, R.lipColor || '#b3263e', 0.3 * R.lip, 'multiply'); }
    if (R.blush > 0) { const spots = loc(regs.cheeks), bm = mask((x) => spots.forEach((p) => { x.beginPath(); x.arc(p[0], p[1], fw * 0.11, 0, Math.PI * 2); x.fill(); }), fw * 0.07); tint(bm, R.blushColor || '#e0607a', 0.45 * R.blush, 'multiply'); }
    if (R.brow > 0) { const brows = regs.brows.map(loc), wm = mask((x) => brows.forEach((b) => { poly(x, b); x.fill(); }), fw * 0.01); tint(wm, '#4a372b', 0.6 * R.brow, 'multiply'); }
    Lr.x.save(); Lr.x.setTransform(1, 0, 0, 1, 0, 0); Lr.x.globalAlpha = 1; Lr.x.filter = 'none'; Lr.x.globalCompositeOperation = 'source-over'; Lr.x.clearRect(bx, by, bw, bh); Lr.x.drawImage(S.cv, bx, by); Lr.x.restore();
  }

  /* F525: eye and mouth size. A round patch is enlarged over itself with a soft edge. */
  function grow(Lr, cx, cy, r, k, ky = k) {
    const d = Math.ceil(r * 2); if (d < 6) return;
    const T = cvs('G', d, d); T.x.drawImage(Lr.cv, cx - r, cy - r, d, d, d / 2 * (1 - k), d / 2 * (1 - ky), d * k, d * ky);
    const g = T.x.createRadialGradient(d / 2, d / 2, r * 0.45, d / 2, d / 2, r); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    T.x.globalCompositeOperation = 'destination-in'; T.x.fillStyle = g; T.x.fillRect(0, 0, d, d);
    Lr.x.save(); Lr.x.setTransform(1, 0, 0, 1, 0, 0); Lr.x.globalAlpha = 1; Lr.x.filter = 'none'; Lr.x.globalCompositeOperation = 'source-over'; Lr.x.drawImage(T.cv, cx - r, cy - r); Lr.x.restore();
  }
  /* F468: simple drawn lenses that sit on the eyes and tilt with the head. */
  function faceExtras(Lr, regs, map, R, fw) {
    const mid = (pl) => { const c = pl.map((q) => map(q[0], q[1])); return [c.reduce((s, q) => s + q[0], 0) / c.length, c.reduce((s, q) => s + q[1], 0) / c.length]; };
    const e = regs.eyes.map(mid).sort((a, b) => a[0] - b[0]); if (e.length < 2) return;
    if (R.eyeSize > 0) e.forEach((p) => grow(Lr, p[0], p[1], fw * 0.15, 1 + 0.3 * R.eyeSize));
    if (R.mouthSize > 0) { const m = mid(regs.lips); grow(Lr, m[0], m[1], fw * 0.27, 1 + 0.25 * R.mouthSize); }
    if (R.nose) { const l = mid(regs.lips), n = [((e[0][0] + e[1][0]) / 2 + l[0]) / 2, ((e[0][1] + e[1][1]) / 2 + l[1]) / 2]; grow(Lr, n[0], n[1] + fw * 0.04, fw * 0.2, 1 - 0.18 * R.nose, 1); }
    if (R.slim > 0) { const l = mid(regs.lips); grow(Lr, l[0], l[1] - fw * 0.1, fw * 0.8, 1 - 0.09 * R.slim, 1); }
    if (!R.lens) return;
    const d = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]), x = Lr.x;
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.globalCompositeOperation = 'source-over';
    x.translate((e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2); x.rotate(Math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0]));
    if (R.lens === 'glasses' || R.lens === 'shades') {
      x.lineWidth = Math.max(1.5, d * 0.07); x.strokeStyle = '#151515'; x.fillStyle = R.lens === 'shades' ? 'rgba(12,12,20,0.88)' : 'rgba(180,215,255,0.14)';
      [-d / 2, d / 2].forEach((px) => { x.beginPath(); x.ellipse(px, 0, d * 0.38, d * 0.29, 0, 0, Math.PI * 2); x.fill(); x.stroke(); });
      x.beginPath(); x.moveTo(-d * 0.12, -d * 0.04); x.quadraticCurveTo(0, -d * 0.14, d * 0.12, -d * 0.04); x.stroke();
    } else if (R.lens === 'ears') {
      [-1, 1].forEach((s) => { x.fillStyle = '#2b2220'; poly(x, [[s * d * 0.35, -d * 1.15], [s * d * 1.05, -d * 1.85], [s * d * 1.05, -d * 0.85]]); x.fill(); x.fillStyle = '#e79aa6'; poly(x, [[s * d * 0.56, -d * 1.18], [s * d * 0.94, -d * 1.58], [s * d * 0.95, -d * 1.04]]); x.fill(); });
    } else if (R.lens === 'crown') {
      const y = -d * 1.25; x.fillStyle = '#f2b921';
      poly(x, [[-d * 0.8, y], [-d * 0.9, y - d * 0.75], [-d * 0.4, y - d * 0.35], [0, y - d * 0.9], [d * 0.4, y - d * 0.35], [d * 0.9, y - d * 0.75], [d * 0.8, y]]); x.fill();
    }
    x.restore();
  }

  function install(Eng) {
    const P = Eng.prototype, origLayer = P._layer, origDraw = P._draw; if (origLayer.__rt) return;
    const lay = function (c, t, Lr) {
      const ok = origLayer.call(this, c, t, Lr); const R = c.retouch; if (!ok || !R || !R.on || !R.track) return ok;
      const box = this.boxes[c.id], faces = L.pick(L.faceAt(R.track, t - c.start), R.who, L.middle(R.track)); if (!box || !faces.length) return ok;
      const a = this.assets[c.assetId], sw = (a && (a.w || (a.img && a.img.naturalWidth))) || 16, sh = (a && (a.h || (a.img && a.img.naturalHeight))) || 9, cr = M.cropOf(c), tf = c.tf || {};
      const map = (u, v) => L.sourceToCanvas(box, tf, cr, u, v);
      faces.forEach((f) => { const rg = L.regions(f, sw, sh), l = map(rg.bbox.x0, rg.bbox.y0), r = map(rg.bbox.x1, rg.bbox.y0), fw = Math.hypot(r[0] - l[0], r[1] - l[1]); if (fw > 12) { retouchFace(Lr, rg, map, R, fw); faceExtras(Lr, rg, map, R, fw); } });
      return ok;
    };
    lay.__rt = true; P._layer = lay;
    /* F530: the disclosure label is drawn last, on the finished picture, so it is in every export */
    const drw = function (pl, t) {
      origDraw.call(this, pl, t);
      const labels = []; (pl || []).forEach((it) => (it.c ? [it.c] : [it.a, it.b]).forEach((c) => { const R = c && c.retouch; if (R && R.on && R.track && R.label && R.label.on && L.coverage(R.track) > 0 && L.pick(L.faceAt(R.track, t - c.start), R.who, L.middle(R.track)).length) labels.push(R.label); }));
      if (!labels.length) return; const lb = labels[0], x = this.x, w = this.w, h = this.h, fs = Math.max(11, Math.round(w / 30)), text = String(lb.text || 'Retouched').slice(0, 40), m = fs * 0.9;
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.globalCompositeOperation = 'source-over'; x.font = '600 ' + fs + 'px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'; x.textBaseline = 'middle';
      const tw = x.measureText(text).width, bw = tw + fs * 1.2, bh = fs * 1.8, pos = lb.pos || 'br', px = pos[1] === 'l' ? m : w - m - bw, py = pos[0] === 't' ? m : h - m - bh;
      x.fillStyle = 'rgba(0,0,0,0.55)'; x.beginPath(); if (x.roundRect) x.roundRect(px, py, bw, bh, bh / 2); else x.rect(px, py, bw, bh); x.fill(); x.fillStyle = '#ffffff'; x.fillText(text, px + fs * 0.6, py + bh / 2 + 1); x.restore();
    };
    drw.__rt = true; P._draw = drw;
  }
  install(E);

  /* ---------- finding faces ---------- */
  let mesh = null, lastRes = null;
  async function faceMesh() {
    if (mesh) return mesh;
    if (!root.FaceMesh) await new Promise((ok, no) => { const s = doc.createElement('script'); s.src = 'vendor/mediapipe/face_mesh/face_mesh.js'; s.onload = ok; s.onerror = () => no(new Error('The face finder could not load')); doc.body.append(s); });
    const m = new root.FaceMesh({ locateFile: (f) => 'vendor/mediapipe/face_mesh/' + f });
    m.setOptions({ maxNumFaces: 2, refineLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    m.onResults((r) => { lastRes = r.multiFaceLandmarks || []; }); await m.initialize(); return (mesh = m);
  }
  async function findFaces(c, onProgress) {
    const eng = U.S.eng, a = eng.assets[c.assetId]; if (!a || (c.type !== 'video' && c.type !== 'image')) throw new Error('Select a video or photo clip');
    const m = await faceMesh(), cv = doc.createElement('canvas'), faces = []; let el = null, step = 1, n = 1;
    if (c.type === 'image') { const im = a.img; if (!im || !im.naturalWidth) throw new Error('The photo is not ready yet'); const k = Math.min(1, 960 / Math.max(im.naturalWidth, im.naturalHeight)); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); lastRes = null; await m.send({ image: cv }); faces.push((lastRes || []).map(L.pack)); onProgress && onProgress(1); step = Math.max(1, c.dur); }
    else {
      el = doc.createElement('video'); el.muted = true; el.preload = 'auto'; el.playsInline = true; el.src = a.url;
      await new Promise((res, rej) => { el.onloadeddata = res; el.onerror = () => rej(new Error('Could not read the video')); setTimeout(() => rej(new Error('The video took too long to open')), 15000); });
      const k = Math.min(1, 720 / Math.max(el.videoWidth, el.videoHeight)); cv.width = Math.round(el.videoWidth * k); cv.height = Math.round(el.videoHeight * k); const x = cv.getContext('2d');
      step = Math.max(0.2, c.dur / 400); n = Math.floor(c.dur / step) + 1;
      for (let i = 0; i < n; i++) {
        const lt = Math.min(c.dur - 0.001, i * step); el.currentTime = M.srcAt(c, lt);
        await new Promise((res) => { let d = false; const g = () => { if (!d) { d = true; res(); } }; el.onseeked = g; setTimeout(g, 2500); });
        x.drawImage(el, 0, 0, cv.width, cv.height); lastRes = null; await m.send({ image: cv }); faces.push((lastRes || []).map(L.pack)); onProgress && onProgress((i + 1) / n);
        if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0));
      }
      el.removeAttribute('src'); el.load();
    }
    return { step, faces };
  }
  const api = { install, findFaces, retouchFace, faceExtras };
  root.EdRetouch = api;
  if (!U || !U.hooks || !U.PANELS) return;

  /* ---------- panel ---------- */
  const S = U.S, h = U.h, edit = U.edit, toast = U.toast, st = { busy: 0 };
  const chip = (label, on, fn, extra) => h('button', Object.assign({ class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: fn }, extra || {}), label);
  const sect = (t) => h('div', { class: 'sect' }, t), note = (t) => h('p', { class: 'mut small' }, t);
  const mediaClip = () => { const f = U.selClip(); return f && (f.c.type === 'video' || f.c.type === 'image') ? f.c : null; };
  function slider(label, min, max, step, get, set, fmt, attr) {
    const out = h('output'), inp = h('input', { type: 'range', min, max, step, 'aria-label': label }), row = h('div', { class: 'row sl' }, h('label', null, label), inp, out), show = (v) => { out.textContent = fmt(v); };
    inp.value = get(); show(get()); if (attr) inp.setAttribute('data-rt', attr); inp.addEventListener('pointerdown', U.beginLive);
    inp.addEventListener('input', () => { U.beginLive(); const v = parseFloat(inp.value); U.live(() => { set(v); }); show(v); }); inp.addEventListener('change', U.endLive); return row;
  }
  U.hooks.clipActions.push((c, out) => { if (c.type === 'video' || c.type === 'image') out.push(['retouch', 'Face retouch', 'sparkles']); });
  U.PANELS.retouch = {
    title: 'Face retouch', keep: true, needsSel: true,
    build(body) {
      const c = mediaClip(); if (!c) { body.append(h('p', { class: 'empty' }, 'Select a video or photo clip first.')); return; }
      const R = c.retouch, pct = (v) => Math.round(v * 100) + '%', again = () => U.renderSheet();
      body.append(note('Off by default. Retouching changes how real people look, so a little goes a long way. Edits stay inside the face; eyes, brows and lips are kept sharp.'),
        h('div', { class: 'chips' }, chip(st.busy ? 'Finding faces… ' + Math.round(st.busy * 100) + '%' : R && R.track ? 'Find faces again' : 'Find faces', false, async () => {
          if (st.busy) return; st.busy = 0.01; again();
          try { const tr = await findFaces(c, (p) => { st.busy = Math.max(0.01, p); const b = body.querySelector('[data-act=rt-find]'); if (b) b.textContent = 'Finding faces… ' + Math.round(p * 100) + '%'; });
            const cov = L.coverage(tr); if (!cov) { toast('No face found in this clip. Retouch needs a visible face.'); return; }
            edit(() => { c.retouch = Object.assign({}, L.DEFAULT, c.retouch || {}, { track: tr, on: true, label: Object.assign({}, L.DEFAULT.label, (c.retouch || {}).label || {}) }); });
            toast('Face found in ' + Math.round(cov * 100) + '% of the clip.'); }
          catch (e) { toast(e.message || 'Could not find faces'); } finally { st.busy = 0; again(); } }, { 'data-act': 'rt-find' }),
          R && R.track ? chip(R.on ? 'Retouch on' : 'Retouch off', !!R.on, () => { edit(() => { R.on = !R.on; }); again(); }, { 'data-act': 'rt-toggle' }) : null));
      if (!R || !R.track) { body.append(note('Tap Find faces first. It reads the clip once on this device; nothing is uploaded.')); return; }
      body.append(note('Face found in ' + Math.round(L.coverage(R.track) * 100) + '% of the clip. Where it is lost, no retouch is applied.'),
        sect('Skin'), slider('Smoothing', 0, 1, 0.01, () => R.skin, (v) => { R.skin = v; }, pct, 'skin'), slider('Even skin tone', 0, 1, 0.01, () => R.tone, (v) => { R.tone = v; }, pct, 'tone'), slider('Under-eye softening', 0, 1, 0.01, () => R.under, (v) => { R.under = v; }, pct, 'under'),
        sect('Eyes and teeth'), slider('Eye brighten', 0, 1, 0.01, () => R.eyes, (v) => { R.eyes = v; }, pct, 'eyes'), slider('Teeth whitening', 0, 1, 0.01, () => R.teeth, (v) => { R.teeth = v; }, pct, 'teeth'),
        sect('Shape'), slider('Eye size', 0, 1, 0.01, () => R.eyeSize || 0, (v) => { R.eyeSize = v; }, pct, 'eyesize'), slider('Mouth size', 0, 1, 0.01, () => R.mouthSize || 0, (v) => { R.mouthSize = v; }, pct, 'mouthsize'),
        slider('Narrow nose', 0, 1, 0.01, () => R.nose || 0, (v) => { R.nose = v; }, pct, 'nose'), slider('Slim face', 0, 1, 0.01, () => R.slim || 0, (v) => { R.slim = v; }, pct, 'slim'),
        sect('Lenses'), h('div', { class: 'chips' }, [['', 'None'], ['glasses', 'Glasses'], ['shades', 'Shades'], ['crown', 'Crown'], ['ears', 'Cat ears']].map((p) => chip(p[1], (R.lens || '') === p[0], () => { edit(() => { R.lens = p[0]; }); again(); }, { 'data-lens': p[0] || 'none' }))),
        sect('Makeup'), slider('Lips', 0, 1, 0.01, () => R.lip || 0, (v) => { R.lip = v; }, pct, 'lip'),
        h('div', { class: 'chips' }, [['#b3263e', 'Red'], ['#c2506e', 'Rose'], ['#8e3b46', 'Berry'], ['#b86a50', 'Nude']].map((p) => chip(p[1], (R.lipColor || '#b3263e') === p[0], () => { edit(() => { R.lipColor = p[0]; }); again(); }, { 'data-lip': p[0] }))),
        slider('Blush', 0, 1, 0.01, () => R.blush || 0, (v) => { R.blush = v; }, pct, 'blush'), slider('Brows', 0, 1, 0.01, () => R.brow || 0, (v) => { R.brow = v; }, pct, 'brow'),
        L.middle(R.track) == null ? null : h('div', null, sect('Who to retouch'), note('Choose by where the person sits. It assumes they do not swap sides.'),
          h('div', { class: 'chips' }, [['all', 'Everyone'], ['left', 'Left person'], ['right', 'Right person']].map((p) => chip(p[1], (R.who || 'all') === p[0], () => { edit(() => { R.who = p[0]; }); again(); }, { 'data-who': p[0] })))),
        h('div', { class: 'chips' }, chip('Reset', false, () => { edit(() => { Object.assign(R, { skin: L.DEFAULT.skin, tone: L.DEFAULT.tone, under: L.DEFAULT.under, eyes: L.DEFAULT.eyes, teeth: L.DEFAULT.teeth, lip: 0, blush: 0, brow: 0, eyeSize: 0, mouthSize: 0, nose: 0, slim: 0, lens: '', who: 'all' }); }); again(); }), chip('Remove retouch', false, () => { edit(() => { delete c.retouch; }); again(); }, { 'data-act': 'rt-remove' })),
        sect('Disclosure label'), note('Optional. Adds a small label to the picture, in every export, so viewers know the face was retouched.'),
        h('div', { class: 'chips' }, chip(R.label.on ? 'Label on' : 'Add label', !!R.label.on, () => { edit(() => { R.label.on = !R.label.on; }); again(); }, { 'data-act': 'rt-label' })));
      if (R.label.on) body.append(h('div', { class: 'chips' }, L.LABELS.map((t) => chip(t, R.label.text === t, () => { edit(() => { R.label.text = t; }); again(); }))), h('div', { class: 'chips' }, [['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right']].map((p) => chip(p[1], R.label.pos === p[0], () => { edit(() => { R.label.pos = p[0]; }); again(); }, { 'data-pos': p[0] }))));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
