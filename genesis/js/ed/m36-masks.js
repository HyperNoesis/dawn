/* Step 3.6: multiple masks (F203), garbage matte (F208), mask tracking (F202), tap-to-cut-out (F212), paint-to-cut-out (F213), sky replacement (F214).
   Rendering is an engine wrapper around _layer, so preview and export draw the same pixels. Everything is stored on the clip:
     c.masks = [{ id, name, on, shape, mode:'add'|'sub'|'int', role:'mask'|'garbage', size, feather, inv, mx, my, rot, pts, smooth, bmp, track }]
     c.sky   = { on, preset, img, sens, feather }
   Maths lives in m36-core.js (Node-tested). Load this file BEFORE s35-perspective.js so tilt and pin also move the masks. */
(function (root) {
  'use strict';
  const C = root.EdM36Core, G = root.EdMaskGeom, M = root.EdModel, E = root.EdEngine, U = root.EdUI;
  const DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  if (!C || !G || !M || !E) return;

  const SKIES = { clear: ['Clear day', ['#2f6fe0', '#8fc3ff', '#e4f2ff']], sunset: ['Sunset', ['#1e3a8a', '#f472b6', '#fdba74']], dusk: ['Dusk', ['#2b2a6e', '#9a4f7a', '#f5a449']], storm: ['Storm', ['#2b323d', '#59636f', '#9aa3ad']], night: ['Night', ['#020617', '#0b1738', '#27345c']] };
  const BASIC = [['rect', 'Rectangle'], ['circle', 'Circle'], ['diamond', 'Diamond'], ['star', 'Star'], ['heart', 'Heart'], ['linear', 'Linear'], ['mirror', 'Mirror band']];
  const uid = () => 'mk_' + Math.random().toString(36).slice(2, 8);
  const defMask = (o) => Object.assign({ id: uid(), name: 'Mask', on: true, shape: 'circle', mode: 'add', role: 'mask', size: 0.6, feather: 12, inv: false, mx: 0, my: 0, rot: 0 }, o || {});

  /* ---------- drawing ---------- */
  const cvs = (eng, key) => { const w = eng.w, h = eng.h; let c = eng[key]; if (!c || c.width !== w || c.height !== h) { c = eng[key] = Object.assign(root.document.createElement('canvas'), { width: w, height: h }); } const x = c.getContext('2d', { willReadFrequently: key === '_m36S' }); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; return { cv: c, x }; };
  const bmpCache = new Map();
  function bmpCanvas(b) {
    let e = bmpCache.get(b.rle); if (e && e.w === b.w && e.h === b.h) return e.cv;
    const cv = root.document.createElement('canvas'); cv.width = b.w; cv.height = b.h; const x = cv.getContext('2d'), im = x.createImageData(b.w, b.h), m = C.unpackBitmap(b);
    for (let i = 0; i < m.length; i++) { im.data[i * 4 + 3] = m[i]; } x.putImageData(im, 0, 0); if (bmpCache.size > 40) bmpCache.clear(); bmpCache.set(b.rle, { cv, w: b.w, h: b.h }); return cv;
  }
  function drawShape(x, ms, box, tf, crop, tr) {
    const k = ms.shape === 'linear' ? 1 : ms.size, hw = box.w / 2 * k, hh = box.h / 2 * k, ext = (Math.hypot(x.canvas.width, x.canvas.height) + Math.hypot(box.w, box.h)) * 2.5, fe = ms.feather / 100 * Math.min(hw, hh) * 0.5;
    x.setTransform(1, 0, 0, 1, 0, 0); x.translate(box.cx, box.cy); x.rotate((box.r || 0) * DEG); x.scale(tf && tf.fx ? -1 : 1, tf && tf.fy ? -1 : 1);
    x.translate((ms.mx + tr.dx) * box.w, (ms.my + tr.dy) * box.h); x.rotate((ms.rot || 0) * DEG); x.scale(tr.s, tr.s);
    x.filter = fe >= 0.5 ? 'blur(' + fe.toFixed(1) + 'px)' : 'none'; x.fillStyle = '#000';
    if (ms.shape === 'bitmap' && ms.bmp) { const b = ms.bmp, cr = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, crop); x.drawImage(bmpCanvas(b), cr.l * b.w, cr.t * b.h, b.w * (1 - cr.l - cr.r), b.h * (1 - cr.t - cr.b), -hw, -hh, hw * 2, hh * 2); }
    else { if (ms.shape === 'pen') { if (!ms.pts || ms.pts.length < 3) return false; G.penPath(x, ms.pts, ms.smooth, hw * 2, hh * 2); } else G.path(x, ms.shape, hw, hh, ext); x.fill(); }
    return true;
  }
  /* The matte for a clip at local time lt: shapes combined in order. 'add' unions, 'sub' cuts a hole, 'int' keeps only the overlap.
     Garbage mattes always come last (they clean up after the other masks and after the key). */
  function matte(eng, c, lt, box) {
    const list = (c.masks || []).filter((m) => m.on !== false), ordered = list.filter((m) => m.role !== 'garbage').concat(list.filter((m) => m.role === 'garbage'));
    if (!ordered.length) return null;
    const A = cvs(eng, '_m36A'), B = cvs(eng, '_m36B'), w = eng.w, h = eng.h, crop = M.cropOf(c); A.x.clearRect(0, 0, w, h); let first = true, any = false;
    ordered.forEach((m) => {
      const mode = m.mode || 'add', tr = C.trackAt(m.track, lt); B.x.setTransform(1, 0, 0, 1, 0, 0); B.x.globalCompositeOperation = 'source-over'; B.x.filter = 'none'; B.x.clearRect(0, 0, w, h);
      if (m.inv) { B.x.fillStyle = '#000'; B.x.fillRect(0, 0, w, h); B.x.globalCompositeOperation = 'destination-out'; }
      if (!drawShape(B.x, m, box, c.tf, crop, tr)) return; B.x.globalCompositeOperation = 'source-over'; B.x.filter = 'none'; any = true;
      A.x.setTransform(1, 0, 0, 1, 0, 0); A.x.filter = 'none';
      if (mode === 'add') { A.x.globalCompositeOperation = 'source-over'; A.x.drawImage(B.cv, 0, 0); }
      else { if (first) { A.x.globalCompositeOperation = 'source-over'; A.x.fillStyle = '#000'; A.x.fillRect(0, 0, w, h); } A.x.globalCompositeOperation = mode === 'sub' ? 'destination-out' : 'destination-in'; A.x.drawImage(B.cv, 0, 0); A.x.globalCompositeOperation = 'source-over'; }
      first = false;
    });
    return any ? A.cv : null;
  }

  /* sky: matte from a small copy of the finished layer, then paint the replacement only where the layer is sky */
  const skyCache = { key: '', m: null };
  function sky(eng, c, lt, L) {
    const sk = c.sky; if (!sk || !sk.on) return; const w = eng.w, h = eng.h, k = Math.min(1, 192 / Math.max(w, h)), sw = Math.max(8, Math.round(w * k)), sh = Math.max(8, Math.round(h * k));
    const S = cvs(eng, '_m36S'); if (S.cv.width !== sw) { /* the small canvas is its own size */ }
    const sm = eng._m36Sm || (eng._m36Sm = root.document.createElement('canvas')); sm.width = sw; sm.height = sh; const sx = sm.getContext('2d', { willReadFrequently: true }); sx.clearRect(0, 0, sw, sh); sx.drawImage(L.cv, 0, 0, sw, sh);
    const key = c.id + ':' + Math.round(lt * 6) + ':' + (sk.sens == null ? 0.5 : sk.sens) + ':' + sw; let mk;
    if (skyCache.key === key && skyCache.m) mk = skyCache.m; else { const im = sx.getImageData(0, 0, sw, sh); mk = C.skyMask(im.data, sw, sh, sk.sens == null ? 0.5 : sk.sens); skyCache.key = key; skyCache.m = mk; }
    const mc = eng._m36Mk || (eng._m36Mk = root.document.createElement('canvas')); mc.width = sw; mc.height = sh; const mx = mc.getContext('2d'), id = mx.createImageData(sw, sh); for (let i = 0; i < mk.length; i++) id.data[i * 4 + 3] = mk[i]; mx.putImageData(id, 0, 0);
    const R = cvs(eng, '_m36B'); R.x.clearRect(0, 0, w, h);
    const box = eng.boxes[c.id] || { cx: w / 2, cy: h / 2, w, h, r: 0 }, top = box.cy - box.h / 2, bot = box.cy + box.h / 2;
    const img = sk.img && eng.assets[sk.img] && eng.assets[sk.img].img;
    if (img && img.complete && img.naturalWidth) { const s = Math.max(w / img.naturalWidth, h / img.naturalHeight); R.x.drawImage(img, (w - img.naturalWidth * s) / 2, (h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s); }
    else { const cols = (SKIES[sk.preset] || SKIES.clear)[1], g = R.x.createLinearGradient(0, top, 0, bot); g.addColorStop(0, cols[0]); g.addColorStop(0.5, cols[1]); g.addColorStop(1, cols[2]); R.x.fillStyle = g; R.x.fillRect(0, 0, w, h); }
    R.x.globalCompositeOperation = 'destination-in'; R.x.imageSmoothingEnabled = true; const fe = (sk.feather == null ? 6 : sk.feather) / 100 * Math.min(w, h) * 0.05; R.x.filter = fe >= 0.5 ? 'blur(' + fe.toFixed(1) + 'px)' : 'none'; R.x.drawImage(mc, 0, 0, w, h); R.x.filter = 'none'; R.x.globalCompositeOperation = 'source-over';
    L.x.save(); L.x.setTransform(1, 0, 0, 1, 0, 0); L.x.globalAlpha = 1; L.x.filter = 'none'; L.x.globalCompositeOperation = 'source-atop'; L.x.drawImage(R.cv, 0, 0); L.x.restore();
  }

  function install(Eng) {
    const proto = Eng.prototype, orig = proto._layer; if (orig.__m36) return;
    const fn = function (c, t, L) {
      const ok = orig.call(this, c, t, L); if (!ok) return ok; const has = c.masks && c.masks.some((m) => m.on !== false), hasSky = c.sky && c.sky.on; if (!has && !hasSky) return ok;
      const box = this.boxes[c.id]; if (!box) return ok; const lt = t - c.start;
      if (has) { const mt = matte(this, c, lt, box); if (mt) { L.x.save(); L.x.setTransform(1, 0, 0, 1, 0, 0); L.x.globalAlpha = 1; L.x.filter = 'none'; L.x.globalCompositeOperation = 'destination-in'; L.x.drawImage(mt, 0, 0); L.x.restore(); } }
      if (hasSky) sky(this, c, lt, L); return ok;
    };
    fn.__m36 = true; proto._layer = fn;
  }
  install(E);

  /* ---------- editor side: grabbing frames, tracking ---------- */
  function grab(c, maxSide) {
    const eng = U.S.eng, el = eng._src(c, eng.t); if (!el) return null; const sw = el.videoWidth || el.naturalWidth || el.width, sh = el.videoHeight || el.naturalHeight || el.height; if (!sw || !sh) return null;
    const k = Math.min(1, (maxSide || 192) / Math.max(sw, sh)), w = Math.max(8, Math.round(sw * k)), h = Math.max(8, Math.round(sh * k)), cv = root.document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(el, 0, 0, w, h); return { w, h, data: x.getImageData(0, 0, w, h).data };
  }
  /* a point on the stage -> pixel on the grabbed source frame */
  function stageToFrame(c, f, px, py) { const uv = G.canvasToSource(U.S.eng.boxes[c.id], c.tf, M.cropOf(c), px, py); return uv ? [uv.u * f.w, uv.v * f.h] : null; }

  /* source-pixel box a mask covers on a w x h frame (for the tracker) */
  function maskBox(c, m, w, h) {
    const cr = M.cropOf(c), sx = (1 - cr.l - cr.r), sy = (1 - cr.t - cr.b);
    if (m.shape === 'bitmap' && m.bmp) { const mk = C.unpackBitmap(m.bmp), b = C.bounds(mk, m.bmp.w, m.bmp.h); if (!b) return null; return { x: b.x / m.bmp.w * w, y: b.y / m.bmp.h * h, w: Math.max(10, b.w / m.bmp.w * w), h: Math.max(10, b.h / m.bmp.h * h) }; }
    const cx = (cr.l + (0.5 + (c.tf.fx ? -m.mx : m.mx)) * sx) * w, cy = (cr.t + (0.5 + (c.tf.fy ? -m.my : m.my)) * sy) * h, bw = Math.max(10, (m.shape === 'linear' || m.shape === 'mirror' ? 0.3 : m.size) * sx * w), bh = Math.max(10, (m.shape === 'linear' || m.shape === 'mirror' ? 0.3 : m.size) * sy * h);
    return { x: clamp(cx - bw / 2, 0, w - 10), y: clamp(cy - bh / 2, 0, h - 10), w: Math.min(bw, w), h: Math.min(bh, h) };
  }
  async function trackMask(c, m, onProgress) {
    const eng = U.S.eng, a = eng.assets[c.assetId]; if (c.type !== 'video' || !a || !a.url) throw new Error('Tracking needs a video clip');
    const el = root.document.createElement('video'); el.muted = true; el.preload = 'auto'; el.playsInline = true; el.src = a.url;
    await new Promise((res, rej) => { el.onloadeddata = res; el.onerror = () => rej(new Error('Could not read the video')); setTimeout(() => rej(new Error('The video took too long to open')), 15000); });
    const step = Math.max(0.1, c.dur / 240), n = Math.floor(c.dur / step) + 1, lt0 = clamp(eng.t - c.start, 0, c.dur), i0 = Math.round(lt0 / step), vw = el.videoWidth, vh = el.videoHeight, k = Math.min(1, 160 / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k);
    const cv = root.document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true }), frames = [];
    for (let i = 0; i < n; i++) {
      const lt = Math.min(c.dur - 0.001, i * step); el.currentTime = M.srcAt(c, lt);
      await new Promise((res) => { let done = false; const f = () => { if (!done) { done = true; res(); } }; el.onseeked = f; setTimeout(f, 2500); });
      x.drawImage(el, 0, 0, w, h); frames.push(C.gray(x.getImageData(0, 0, w, h).data, w, h)); if (onProgress) onProgress((i + 1) / n);
      if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0));
    }
    el.removeAttribute('src'); el.load();
    const box = maskBox(c, m, w, h); if (!box) throw new Error('Nothing to track: the mask is empty');
    const fwd = C.trackBox(frames.slice(i0), w, h, box), back = C.trackBox(frames.slice(0, i0 + 1).reverse(), w, h, box), cr = M.cropOf(c), fx = c.tf.fx ? -1 : 1, fy = c.tf.fy ? -1 : 1, out = [];
    const conv = (r, i) => ({ t: Math.min(c.dur, i * step), dx: fx * r.dx / (w * (1 - cr.l - cr.r)), dy: fy * r.dy / (h * (1 - cr.t - cr.b)), s: r.s, conf: r.conf });
    back.forEach((r, j) => out.push(conv(r, i0 - j))); fwd.forEach((r, j) => { if (j) out.push(conv(r, i0 + j)); });
    out.sort((p, q) => p.t - q.t); let hold = { dx: 0, dy: 0, s: 1 }; out.forEach((e) => { if (e.conf < 0.25) { e.dx = hold.dx; e.dy = hold.dy; e.s = hold.s; } else hold = e; });
    const lost = out.filter((e) => e.conf < 0.25).length / out.length; return { track: out.map((e) => ({ t: Math.round(e.t * 1000) / 1000, dx: Math.round(e.dx * 10000) / 10000, dy: Math.round(e.dy * 10000) / 10000, s: Math.round(e.s * 1000) / 1000 })), lost };
  }

  /* ---------- panel ---------- */
  const st = { mode: null, id: null, sel: null, fg: true, tol: 0.25, strokes: [], poly: [], busy: 0 };
  const api = { install, matte, drawShape, defMask, trackMask, SKIES, st };
  root.EdM36 = api;
  if (!U || !U.hooks || !U.PANELS) return;
  const S = U.S, h = U.h, edit = U.edit, toast = U.toast, wrap = root.document.querySelector('#cvWrap');
  const sliders = [];
  function slider(label, min, max, step, get, set, fmt) {
    const out = h('output'), inp = h('input', { type: 'range', min, max, step, 'aria-label': label }), row = h('div', { class: 'row sl' }, h('label', null, label), inp, out), show = (v) => { out.textContent = fmt ? fmt(v) : String(Math.round(v * 100) / 100); };
    inp.value = get(); show(get()); inp.addEventListener('pointerdown', U.beginLive);
    inp.addEventListener('input', () => { U.beginLive(); const v = parseFloat(inp.value); U.live(() => { set(v); }); show(v); }); inp.addEventListener('change', U.endLive); return row;
  }
  const mediaClip = () => { const f = U.selClip(); return f && (f.c.type === 'video' || f.c.type === 'image') ? f.c : null; };
  const chip = (label, on, fn, extra) => h('button', Object.assign({ class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: fn }, extra || {}), label);
  const sect = (t) => h('div', { class: 'sect' }, t);
  const note = (t) => h('p', { class: 'mut small' }, t);

  /* overlay that catches taps and strokes while a pick mode is on */
  let ov = null;
  function overlay() {
    if (ov || !wrap) return ov; ov = root.document.createElement('canvas'); ov.className = 'm36-ov'; ov.setAttribute('aria-label', 'Tap or paint on the video');
    ov.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:6;touch-action:none;cursor:crosshair;display:none'; wrap.appendChild(ov);
    let down = false; const pos = (e) => { const r = ov.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * S.eng.w, (e.clientY - r.top) / r.height * S.eng.h]; };
    ov.addEventListener('pointerdown', (e) => { e.preventDefault(); ov.setPointerCapture(e.pointerId); down = true; const c = mediaClip(); if (!c) return; const p = pos(e);
      if (st.mode === 'tap') { down = false; tapPick(c, p); } else if (st.mode === 'paint') st.strokes.push({ fg: st.fg, pts: [p] }); else if (st.mode === 'poly') { st.poly.push(p); }
      paintOv(); });
    ov.addEventListener('pointermove', (e) => { if (!down || st.mode !== 'paint') return; const s = st.strokes[st.strokes.length - 1]; if (!s) return; const p = pos(e), q = s.pts[s.pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 4) { s.pts.push(p); paintOv(); } });
    ['pointerup', 'pointercancel'].forEach((n) => ov.addEventListener(n, () => { down = false; }));
    return ov;
  }
  function paintOv() {
    if (!ov) return; const w = S.eng.w, hh = S.eng.h; ov.width = w; ov.height = hh; const x = ov.getContext('2d'); x.clearRect(0, 0, w, hh); x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = Math.max(4, w / 60);
    st.strokes.forEach((s) => { x.strokeStyle = s.fg ? 'rgba(80,220,120,.85)' : 'rgba(255,80,90,.85)'; x.beginPath(); s.pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); if (s.pts.length === 1) x.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]); x.stroke(); });
    if (st.poly.length) { x.strokeStyle = '#d6ad70'; x.fillStyle = '#d6ad70'; x.lineWidth = Math.max(2, w / 120); x.beginPath(); st.poly.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); st.poly.forEach((p) => { x.beginPath(); x.arc(p[0], p[1], Math.max(4, w / 80), 0, 7); x.fill(); }); }
  }
  function setMode(mode) { st.mode = mode; st.strokes = mode === 'paint' ? st.strokes : []; st.poly = mode === 'poly' ? st.poly : []; const o = overlay(); if (o) { o.style.display = mode ? 'block' : 'none'; paintOv(); } if (mode) S.eng.pause(); }

  function addMask(c, m) { edit(() => { c.masks = (c.masks || []).concat([m]); }); st.sel = m.id; U.renderSheet(); }
  function bitmapMask(name, maskArr, w, h, extra) { return defMask(Object.assign({ name, shape: 'bitmap', size: 1, feather: 2, bmp: C.packBitmap(maskArr, w, h) }, extra || {})); }

  function tapPick(c, p) {
    const f = grab(c, 192); if (!f) { toast('The picture is not ready yet. Try again in a second.'); return; } const q = stageToFrame(c, f, p[0], p[1]); if (!q) { toast('Tap on the clip itself.'); return; }
    const mk = C.wandSegment(f.data, f.w, f.h, q[0], q[1], st.tol), cov = C.coverage(mk);
    if (cov < 0.002) { toast('Nothing found there. Raise the tolerance or tap a plainer part of the object.'); return; }
    if (cov > 0.85) { toast('That picked almost the whole picture. Lower the tolerance or tap the object.'); return; }
    setMode(null); addMask(c, bitmapMask('Object', mk, f.w, f.h)); toast('Object cut out. Use Subtract or Invert to change it, or Track it to follow the video.');
  }
  function paintCut(c) {
    const f = grab(c, 192); if (!f) { toast('The picture is not ready yet.'); return; } const conv = (fg) => [].concat(...st.strokes.filter((s) => s.fg === fg).map((s) => s.pts.map((p) => stageToFrame(c, f, p[0], p[1])).filter(Boolean)));
    const fg = conv(true), bg = conv(false); if (!fg.length) { toast('Paint over the part you want to keep first (green).'); return; }
    const mk = C.seededSegment(f.data, f.w, f.h, fg, bg), cov = C.coverage(mk); if (cov < 0.002) { toast('Nothing was selected. Paint a little more inside the object.'); return; }
    st.strokes = []; setMode(null); addMask(c, bitmapMask('Painted cutout', mk, f.w, f.h)); toast('Cut out. Paint again with the red brush on anything that leaked, then cut out again.');
  }
  function closePoly(c, role) {
    if (st.poly.length < 3) { toast('Tap at least three points around the shape.'); return; } const box = S.eng.boxes[c.id], ms = { mx: 0, my: 0, rot: 0, size: 1 };
    const pts = st.poly.map((p) => G.canvasToMask(box, c.tf, ms, p[0], p[1])); st.poly = []; setMode(null);
    addMask(c, defMask({ name: role === 'garbage' ? 'Garbage matte' : 'Shape', shape: 'pen', size: 1, feather: 4, pts, role: role || 'mask', mode: role === 'garbage' ? 'int' : 'add' }));
  }

  U.hooks.clipActions.push((c, out) => { if (c.type === 'video' || c.type === 'image') out.push(['masks', 'Masks & cutout', 'cutout']); });
  U.PANELS.masks = {
    title: 'Masks & cutout', keep: true, needsSel: true,
    build(body) {
      const c = mediaClip(); if (!c) { body.append(h('p', { class: 'empty' }, 'Select a video or photo clip first.')); return; }
      const list = c.masks || [], sel = list.find((m) => m.id === st.sel) || list[0], pct = (v) => Math.round(v * 100) + '%'; 
      body.append(sect('Masks'), note('Combine as many masks as you like. Add makes a shape visible, Subtract cuts a hole, Intersect keeps only the overlap.'),
        h('div', { class: 'chips', 'data-box': 'm36-add' }, BASIC.map((b) => chip('+ ' + b[1], false, () => addMask(c, defMask({ name: b[1], shape: b[0], mode: list.length ? 'add' : 'add' }))))),
        h('div', { class: 'chips' }, chip(st.mode === 'poly' ? 'Close shape (' + st.poly.length + ' points)' : '+ Draw a shape', st.mode === 'poly', () => { if (st.mode === 'poly') closePoly(c); else { setMode('poly'); U.renderSheet(); } }, { 'data-act': 'm36-poly' })));
      if (st.mode === 'poly') body.append(note('Tap points around the shape on the video, then tap Close shape.'));
      list.forEach((m) => body.append(h('div', { class: 'row m36-row' + (m.id === (sel && sel.id) ? ' on' : ''), 'data-mask': m.id },
        h('button', { class: 'chip', 'aria-label': 'Show or hide ' + m.name, 'aria-pressed': String(m.on !== false), onclick: () => { edit(() => { m.on = m.on === false; }); U.renderSheet(); } }, m.on === false ? 'Off' : 'On'),
        h('button', { class: 'chip' + (m.id === (sel && sel.id) ? ' on' : ''), onclick: () => { st.sel = m.id; U.renderSheet(); } }, (m.role === 'garbage' ? '⌫ ' : '') + m.name + (m.track ? ' ⟲' : '')),
        h('button', { class: 'chip', 'aria-label': 'Delete ' + m.name, onclick: () => { edit(() => { c.masks = c.masks.filter((q) => q !== m); if (!c.masks.length) delete c.masks; }); st.sel = null; U.renderSheet(); } }, 'Delete'))));
      if (sel) {
        body.append(h('div', { class: 'chips' }, [['add', 'Add'], ['sub', 'Subtract'], ['int', 'Intersect']].map((o) => chip(o[1], (sel.mode || 'add') === o[0], () => { edit(() => { sel.mode = o[0]; }); U.renderSheet(); }, { 'data-mode': o[0] })),
          chip('Invert', !!sel.inv, () => { edit(() => { sel.inv = !sel.inv; }); U.renderSheet(); }), chip('Duplicate', false, () => { edit(() => { const d = JSON.parse(JSON.stringify(sel)); d.id = uid(); d.name = sel.name + ' copy'; d.mx += 0.06; c.masks.push(d); st.sel = d.id; }); U.renderSheet(); })));
        if (sel.shape !== 'linear') body.append(slider('Size', 0.1, 2, 0.01, () => sel.size, (v) => { sel.size = v; }, pct));
        body.append(slider('Edge softness', 0, 100, 1, () => sel.feather, (v) => { sel.feather = v; }, (v) => Math.round(v) + '%'), slider('Position X', -1, 1, 0.005, () => sel.mx, (v) => { sel.mx = v; }, pct), slider('Position Y', -1, 1, 0.005, () => sel.my, (v) => { sel.my = v; }, pct), slider('Turn', -180, 180, 1, () => sel.rot, (v) => { sel.rot = v; }, (v) => Math.round(v) + '°'));
        if (c.type === 'video') body.append(sect('Follow the picture (mask tracking)'), note('Tracks what is under the mask from the playhead, forwards and backwards, and moves the mask with it. It works best on a clear, textured subject.'),
          h('div', { class: 'chips' }, chip(st.busy ? 'Tracking… ' + Math.round(st.busy * 100) + '%' : sel.track ? 'Track again' : 'Track mask', false, async () => {
            if (st.busy) return; st.busy = 0.01; U.renderSheet(); const prev = S.eng.t;
            try { const r = await trackMask(c, sel, (p) => { st.busy = Math.max(0.01, p); const b = body.querySelector('[data-act=m36-track]'); if (b) b.textContent = 'Tracking… ' + Math.round(p * 100) + '%'; });
              edit(() => { sel.track = r.track; }); toast(r.lost > 0.3 ? 'Tracked, but the subject was lost for part of the clip. Check the result and split the clip if needed.' : 'Mask now follows the picture.'); }
            catch (e) { toast(e.message || 'Tracking failed'); } finally { st.busy = 0; await S.eng.seek(prev); U.renderSheet(); } }, { 'data-act': 'm36-track' }),
            sel.track ? chip('Clear tracking', false, () => { edit(() => { delete sel.track; }); U.renderSheet(); }) : null));
      }
      body.append(sect('Cut out an object'), note('Tap an object in the video and it is cut out. Free and instant, no download. It follows colour, so it works best on a clear subject.'),
        h('div', { class: 'chips' }, chip(st.mode === 'tap' ? 'Tap the object now…' : 'Tap an object', st.mode === 'tap', () => { setMode(st.mode === 'tap' ? null : 'tap'); U.renderSheet(); }, { 'data-act': 'm36-tap' })),
        slider('Tolerance', 0.05, 0.8, 0.01, () => st.tol, (v) => { st.tol = v; }, pct));
      body.append(sect('Paint to cut out'), note('Paint green over what to keep and red over what to remove, then tap Cut out. Add strokes and cut out again to fix mistakes.'),
        h('div', { class: 'chips' }, chip(st.mode === 'paint' ? 'Stop painting' : 'Paint', st.mode === 'paint', () => { setMode(st.mode === 'paint' ? null : 'paint'); U.renderSheet(); }, { 'data-act': 'm36-paint' }),
          chip('Keep (green)', st.mode === 'paint' && st.fg, () => { st.fg = true; if (st.mode !== 'paint') setMode('paint'); U.renderSheet(); }), chip('Remove (red)', st.mode === 'paint' && !st.fg, () => { st.fg = false; if (st.mode !== 'paint') setMode('paint'); U.renderSheet(); }),
          chip('Undo stroke', false, () => { st.strokes.pop(); paintOv(); }), chip('Cut out', false, () => paintCut(c), { 'data-act': 'm36-cut' })));
      body.append(sect('Garbage matte'), note('Draw a loose shape around your subject and everything outside it is removed. Use it with Chroma key to hide lights, stands and the edges of a screen. Tap Invert on it to remove the inside instead.'),
        h('div', { class: 'chips' }, chip(st.mode === 'poly' && st.polyRole === 'garbage' ? 'Close garbage matte (' + st.poly.length + ')' : '+ Draw garbage matte', st.mode === 'poly' && st.polyRole === 'garbage', () => { if (st.mode === 'poly' && st.polyRole === 'garbage') { closePoly(c, 'garbage'); st.polyRole = null; } else { st.polyRole = 'garbage'; setMode('poly'); U.renderSheet(); } }, { 'data-act': 'm36-garbage' }),
          chip('+ Rectangle', false, () => addMask(c, defMask({ name: 'Garbage matte', shape: 'rect', size: 0.9, feather: 3, role: 'garbage', mode: 'int' })), { 'data-act': 'm36-garbage-rect' })));
      const sk = c.sky || {}, setSky = (o) => { edit(() => { c.sky = Object.assign({ on: true, preset: 'clear', sens: 0.5, feather: 6 }, c.sky, o); }); U.renderSheet(); };
      body.append(sect('Sky replacement'), note('Finds the sky (blue or bright cloud, connected to the top) and swaps it. Plain skies work best. Check hair, trees and wires against the sky.'),
        h('div', { class: 'chips' }, chip(sk.on ? 'Sky replacement on' : 'Replace the sky', !!sk.on, () => setSky({ on: !sk.on }), { 'data-act': 'm36-sky' })));
      if (sk.on) {
        const imgs = Object.keys(S.p.assets || {}).filter((id) => S.p.assets[id].kind === 'image').slice(0, 6);
        body.append(h('div', { class: 'chips' }, Object.keys(SKIES).map((k) => chip(SKIES[k][0], !sk.img && (sk.preset || 'clear') === k, () => setSky({ preset: k, img: null }), { 'data-sky': k })), imgs.map((id, i) => chip('My photo ' + (i + 1), sk.img === id, () => setSky({ img: id })))),
          slider('Sky detection', 0, 1, 0.01, () => (sk.sens == null ? 0.5 : sk.sens), (v) => { c.sky.sens = v; }, pct), slider('Edge softness', 0, 100, 1, () => (sk.feather == null ? 6 : sk.feather), (v) => { c.sky.feather = v; }, (v) => Math.round(v) + '%'));
      }
    }
  };
  /* leaving the panel switches the pick tools off */
  U.hooks.afterTools.push(() => { if (S.tool !== 'masks' && st.mode) setMode(null); });
})(typeof window !== 'undefined' ? window : globalThis);
