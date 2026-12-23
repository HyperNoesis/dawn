/* Step 3.19: tracking tools on top of the follow-a-subject engine (s48-track.js).
   F533 Track object: one tool on the footage, pick a subject, choose what rides on it. F534 text and F535 sticker follow it; F536 a blur or
   pixelate patch follows it; F537 faces are found and blurred automatically; F540 the track can be corrected at any moment.
   Everything ends up as ordinary position keyframes on an ordinary clip, so undo, easing, split, copy and export work as usual. */
(function (root) {
  'use strict';
  const U = root.EdUI, T = root.EdTrack, L2 = root.EdTrackLogic2; if (!U || !T || !L2) return;
  const S = U.S, M = U.M, h = U.h, toast = U.toast;
  const KINDS = [['text', 'Text', 'A label that stays on the subject'], ['sticker', 'Sticker', 'A sticker that stays on the subject'], ['blur', 'Blur', 'Hide the subject behind a blur'], ['pixel', 'Pixelate', 'Hide the subject behind squares']];

  const onMain = (c) => M.mainTrack(S.p).clips.some((q) => q.id === c.id);
  const timeNo = (c) => (M.hasCurve(c) || c.remap || c.rev ? 'Turn off the speed curve and reverse first.' : c.dur > 60 ? 'Split the clip: up to 60 seconds at a time.' : '');

  /* ---------- F533 to F536: make the thing, then let the picker follow the subject with it ---------- */
  // F538: a wide, hard-edged pixel box; the person taps the plate and the tracker carries it.
  const PLATE = { kind: 'pixel', w: 0.2, ar: 0.3, amt: 85, shape: 'rect', feather: 8 };
  function make(footage, kind, plate) {
    let id = null;
    U.edit(() => {
      const start = footage.start, dur = Math.max(0.5, footage.dur); let a;
      if (kind === 'text') a = M.textClip(start, 'Label'); else if (kind === 'sticker') a = M.stickerClip(start, '📍');
      else a = M.baseClip({ type: 'adjust', start, dur, spot: plate ? Object.assign({}, PLATE) : { kind, w: 0.22, ar: 1, amt: 70, shape: 'oval', feather: 25 }, label: plate ? 'Number plate' : kind === 'pixel' ? 'Pixelate spot' : 'Blur spot' });
      a.dur = dur; a.tf = Object.assign({ x: 0, y: 0, s: 1, r: 0, o: 1, fx: false, fy: false }, a.tf || {}); a.tf.x = 0; a.tf.y = 0; M.addClip(S.p, a); S.sel = a.id; id = a.id;
    });
    return id;
  }
  function attach(footage, kind, plate) {
    const id = make(footage, kind, plate); if (!id) return;
    T.open(id, { onCancel: () => { U.edit(() => { const g = M.findClip(S.p, id); if (g) { M.removeClip(S.p, id); S.sel = footage.id; } }); },
      onDone: () => { if (kind === 'blur' || kind === 'pixel') U.openTool('spot'); else U.openTool(kind === 'text' ? 'text' : 'sticker'); } });
  }
  function chooser(footage) {
    const no = !onMain(footage) ? 'Track objects in footage on the main track.' : timeNo(footage); let m;
    const go = (fn) => () => { m.close(); fn(); };
    m = U.modal([h('h3', null, 'Track an object'), h('p', { class: 'mut' }, no || 'Pick what should follow it. Next you tap the subject in the picture.'),
      h('div', { class: 'chips' }, KINDS.map(([k, n]) => h('button', { class: 'chip', 'data-attach': k, disabled: no ? true : null, onclick: go(() => attach(footage, k)) }, n))),
      footage.type === 'video' ? h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'pin-scene', disabled: no ? true : null, onclick: go(() => pinToScene(footage)) }, 'Pin text to scene')) : null,
      footage.type === 'video' ? h('div', { class: 'sect' }, 'Privacy') : null,
      footage.type === 'video' ? h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'blur-faces', disabled: no ? true : null, onclick: go(() => blurFaces(footage)) }, 'Blur all faces'), h('button', { class: 'chip', 'data-act': 'blur-plate', disabled: no ? true : null, onclick: go(() => attach(footage, 'pixel', true)) }, 'Hide number plate')) : null,
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'))]);
  }

  /* ---------- F539: pin text to the scene. Measure how the whole picture moves and carry the text with it. ---------- */
  async function pinToScene(c) {
    const LG = root.EdEnhanceLogic; if (!LG) { toast('Pinning is not available.'); return; }
    let stop = false; const note = h('p', { class: 'mut' }, 'Reading the camera movement\u2026'), m = U.modal([h('h3', null, 'Pin to scene'), note, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => { stop = true; m.close(); } }, 'Cancel'))]);
    let url = null; const v = document.createElement('video');
    try {
      const blob = S.blobs[c.assetId] || await (await fetch(S.eng.assets[c.assetId].url)).blob(); url = URL.createObjectURL(blob); v.muted = true; v.playsInline = true; v.preload = 'auto';
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('Could not read the video')); v.src = url; });
      const sw = v.videoWidth, sh = v.videoHeight, fw = 160, fh = Math.max(32, Math.round(160 * sh / sw)), cv = document.createElement('canvas'); cv.width = fw; cv.height = fh;
      const cx = cv.getContext('2d', { willReadFrequently: true }), k = (c.fit === 'fill' ? Math.max : Math.min)(S.eng.w / sw, S.eng.h / sh), kx = [], ky = []; let prev = null, x = 0, y = 0;
      for (let t = 0; t <= c.dur - 0.02; t += 0.1) {
        if (stop) return;
        const at = Math.min(v.duration - 0.05, (c.in || 0) + t * (c.speed || 1));
        if (Math.abs(v.currentTime - at) > 0.001) await new Promise((ok) => { v.onseeked = ok; v.currentTime = at; });
        cx.drawImage(v, 0, 0, fw, fh); const d = cx.getImageData(0, 0, fw, fh).data, g = new Float32Array(fw * fh); for (let i = 0; i < g.length; i++) g[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
        if (prev) { const s = LG.shift(prev, g, fw, fh, 12), zoom = M.propAt(c, 's', t); x += s[0] * (sw / fw) * k * zoom / S.eng.w * (c.tf.fx ? -1 : 1); y += s[1] * (sh / fh) * k * zoom / S.eng.h; }
        prev = g; kx.push({ t: Math.round(t * 1000) / 1000, v: x, e: 'linear' }); ky.push({ t: Math.round(t * 1000) / 1000, v: y, e: 'linear' });
        note.textContent = 'Reading the camera movement\u2026 ' + Math.round(100 * t / c.dur) + '%';
      }
      const id = make(c, 'text'); if (!id) return;
      U.edit(() => { const g = M.findClip(S.p, id); g.c.kf = g.c.kf || {}; g.c.kf.x = kx; g.c.kf.y = ky; g.c.tracked = { from: 0, keys: kx.length }; });
      toast('Pinned. Edit the words, and use Fix the track to move it.');
    } catch (e) { toast(e.message || 'Could not pin to the scene'); }
    finally { m.close(); v.removeAttribute('src'); v.load(); if (url) URL.revokeObjectURL(url); }
  }

  /* ---------- F537: find faces on this device and put a following blur on each person ---------- */
  let mesh = null, last = null;
  async function faceModel() {
    if (mesh) return mesh;
    if (!root.FaceMesh) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/mediapipe/face_mesh/face_mesh.js'; s.onload = ok; s.onerror = () => no(new Error('The face model is missing')); document.body.append(s); });
    const m = new root.FaceMesh({ locateFile: (f) => 'vendor/mediapipe/face_mesh/' + f });
    m.setOptions({ maxNumFaces: 6, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    m.onResults((r) => { last = r.multiFaceLandmarks || []; });
    await m.initialize(); return (mesh = m);
  }
  async function findFaces(c, onStep) {
    const m = await faceModel(), blob = S.blobs[c.assetId] || await (await fetch(S.eng.assets[c.assetId].url)).blob(), url = URL.createObjectURL(blob), v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    try {
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('Could not read the video')); v.src = url; });
      const k0 = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)), cv = document.createElement('canvas'); cv.width = Math.round(v.videoWidth * k0); cv.height = Math.round(v.videoHeight * k0); const cx = cv.getContext('2d');
      const W = S.eng.w, H = S.eng.h, sw = v.videoWidth, sh = v.videoHeight, k = (c.fit === 'fill' ? Math.max : Math.min)(W / sw, H / sh), step = Math.max(0.1, c.dur / 900), out = [];
      for (let t = 0; t <= c.dur - 0.02; t += step) {
        if (onStep(t / c.dur)) return null;
        const at = Math.min(v.duration - 0.05, (c.in || 0) + t * (c.speed || 1));
        if (Math.abs(v.currentTime - at) > 0.001) await new Promise((ok) => { v.onseeked = ok; v.currentTime = at; });
        cx.drawImage(v, 0, 0, cv.width, cv.height); last = null; await m.send({ image: cv });
        const zoom = M.propAt(c, 's', t), rot = M.propAt(c, 'r', t) * Math.PI / 180, px = M.propAt(c, 'x', t), py = M.propAt(c, 'y', t);
        const P = (u, w2) => { let dx = (u - 0.5) * sw * k * zoom, dy = (w2 - 0.5) * sh * k * zoom; if (c.tf.fx) dx = -dx; return [(W / 2 + px * W + dx * Math.cos(rot) - dy * Math.sin(rot)) / W, (H / 2 + py * H + dx * Math.sin(rot) + dy * Math.cos(rot)) / H]; };
        const faces = (last || []).map((lm) => {
          let a = 1, b = 1, d = 0, e = 0; lm.forEach((q) => { a = Math.min(a, q.x); d = Math.max(d, q.x); b = Math.min(b, q.y); e = Math.max(e, q.y); });
          const cs = [P(a, b), P(d, b), P(a, e), P(d, e)], xs = cs.map((q) => q[0]), ys = cs.map((q) => q[1]);
          return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
        });
        out.push({ t, faces });
      }
      return { samples: out, step };
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  }
  async function blurFaces(c) {
    const no = timeNo(c); if (no) { toast(no); return; } if (!onMain(c)) { toast('Track objects in footage on the main track.'); return; }
    let stop = false; const bar = h('progress', { max: 1, value: 0, style: 'width:100%' });
    const m = U.modal([h('h3', null, 'Finding faces…'), bar, h('p', { class: 'mut' }, 'This happens on your phone. Nothing is uploaded. Keep this screen open.'), h('div', { class: 'mbtns' }, h('button', { class: 'btn', 'data-act': 'faces-stop', onclick: () => { stop = true; } }, 'Cancel'))], { lock: true });
    try {
      S.eng.pause(); const r = await findFaces(c, (p) => { bar.value = p; return stop; }); if (!r) return;
      const tracks = L2.linkFaces(r.samples, { gap: Math.max(0.35, r.step * 3), min: 2 }); if (!tracks.length) { toast('No faces found in this clip.'); return; }
      const aspect = S.eng.h / S.eng.w; let made = 0;
      U.edit(() => tracks.forEach((tr) => {
        const pt = L2.patch(tr, { step: r.step, pad: 1.5, aspect }), dur = Math.min(pt.dur, c.dur - pt.start); if (dur < 0.1) return;
        const a = M.baseClip({ type: 'adjust', start: c.start + pt.start, dur, label: 'Face blur', spot: { kind: 'blur', w: pt.w, ar: pt.ar, amt: 75, shape: 'oval', feather: 25 } });
        a.tf = Object.assign({ x: 0, y: 0, s: 1, r: 0, o: 1, fx: false, fy: false }, a.tf || {}); a.kf = pt.kf; a.tracked = { from: 0, keys: pt.kf.x.length, faces: true }; M.addClip(S.p, a); made++;
      }));
      toast('Blurred ' + made + (made === 1 ? ' face' : ' faces') + '. Watch it through: a face can be missed or lost for a moment. Tap a blur on the timeline to fix it.');
    } catch (e) { toast('Face blur failed: ' + (e.message || e)); } finally { m.close(); }
  }

  /* ---------- the blur patch panel ---------- */
  function slider(label, min, max, step, get, set, fmt) {
    const out = h('output'), inp = h('input', { type: 'range', min, max, step, 'aria-label': label }), row = h('div', { class: 'row sl' }, h('label', null, label), inp, out);
    const show = (v) => { out.textContent = fmt ? fmt(v) : String(Math.round(v)); }; inp.value = get(); show(get());
    inp.addEventListener('pointerdown', U.beginLive); inp.addEventListener('input', () => { U.beginLive(); const v = parseFloat(inp.value); U.live(() => set(v)); show(v); }); inp.addEventListener('change', U.endLive); return row;
  }
  U.PANELS.spot = {
    title: 'Blur patch', needsSel: true, keep: true,
    build(body) {
      const f = U.selClip(); if (!f || !f.c.spot) { body.append(h('p', { class: 'empty' }, 'Select a blur patch on the timeline.')); return; } const c = f.c, sp = c.spot;
      const chips = (items, cur, on, name) => h('div', { class: 'chips', role: 'group', 'aria-label': name }, items.map(([v, n]) => h('button', { class: 'chip' + (cur === v ? ' on' : ''), 'data-v': v, onclick: () => on(v) }, n)));
      body.append(chips([['blur', 'Blur'], ['pixel', 'Pixelate']], sp.kind, (v) => U.edit(() => { sp.kind = v; }), 'Kind'), chips([['oval', 'Oval'], ['rect', 'Box']], sp.shape || 'oval', (v) => U.edit(() => { sp.shape = v; }), 'Shape'),
        slider('Size', 4, 80, 1, () => Math.round((sp.w || 0.2) * 100), (v) => { sp.w = v / 100; }, (v) => Math.round(v) + '%'), slider('Strength', 0, 100, 1, () => (sp.amt == null ? 60 : sp.amt), (v) => { sp.amt = v; }),
        slider('Soft edge', 0, 100, 1, () => (sp.feather == null ? 25 : sp.feather), (v) => { sp.feather = v; }),
        h('button', { class: 'btn key big', 'data-act': 'track-open', onclick: () => T.open(c.id) }, c.tracked ? 'Follow a subject again' : 'Follow a subject'));
      if (c.tracked) body.append(h('button', { class: 'btn', 'data-act': 'track-fix', onclick: () => T.open(c.id, { fix: true }) }, 'Fix the track at the playhead'), h('button', { class: 'btn', 'data-act': 'track-clear', onclick: () => { T.clear(c.id); U.renderSheet(); } }, 'Remove tracking'),
        h('p', { class: 'mut small' }, 'Move the playhead to a moment where it drifted, then tap where the subject really is.'));
    }
  };

  /* ---------- buttons ---------- */
  U.hooks.clipActions.push((c, out) => {
    const at = (id) => out.findIndex((o) => o[0] === id);
    if ((c.type === 'video' || c.type === 'image') && onMain(c) && at('attach') < 0) { const i = at('transform'); out.splice(i < 0 ? out.length : i + 1, 0, ['attach', 'Track object', 'fit', () => chooser(c)]); }
    if (c.type === 'text' && at('track') < 0) { const i = at('transform'); out.splice(i < 0 ? 1 : i + 1, 0, ['track', 'Follow', 'fit']); }
    if (c.type === 'adjust' && c.spot) { for (const id of ['adjust', 'filters']) { const i = at(id); if (i >= 0) out.splice(i, 1); } out.unshift(['spot', 'Blur patch', 'sliders'], ['track', 'Follow', 'fit']); }
  });
  root.EdTracking = { chooser, attach, blurFaces, findFaces };
})(window);
