/* Step 3.14, F467: body effects that follow the pose. MediaPipe Pose (vendored, runs on the device) is read once over the clip;
   the joints are kept on the clip and the effect is drawn with the picture, so preview, export and undo agree.
   Limits: one person; a steady clip speed (no curves or reverse); 60 s per clip; joints below the frame or hidden are skipped. */
(function (root) {
  'use strict';
  const M = root.EdModel || require('./model.js');
  /* the landmarks kept, in MediaPipe order: nose, shoulders, elbows, wrists, hips, knees, ankles */
  const IDX = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28], J = { nose: 0, lS: 1, rS: 2, lE: 3, rE: 4, lW: 5, rW: 6, lH: 7, rH: 8, lK: 9, rK: 10, lA: 11, rA: 12 };
  const BONES = [[1, 2], [1, 3], [3, 5], [2, 4], [4, 6], [1, 7], [2, 8], [7, 8], [7, 9], [9, 11], [8, 10], [10, 12]];
  const STYLES = [['neon', 'Neon skeleton'], ['sparks', 'Hand sparks'], ['halo', 'Halo']], COLOURS = ['#7DF9FF', '#FF4FD8', '#FFD24A'];
  const MAX = 60, DT = 0.125, MISS = -1;

  /* frame i of the track as [[u, v] | null] */
  function joints(trk, i) {
    const n = IDX.length, o = []; i = M.clamp(i, 0, trk.n - 1);
    for (let j = 0; j < n; j++) { const u = trk.p[(i * n + j) * 2], v = trk.p[(i * n + j) * 2 + 1]; o.push(u === MISS ? null : [u / 1000, v / 1000]); }
    return o;
  }
  /* joints at clip time lt, blended between samples; a joint missing at either sample is missing */
  function at(trk, lt) {
    const f = M.clamp(lt / trk.dt, 0, trk.n - 1), i = Math.floor(f), k = f - i, a = joints(trk, i), b = joints(trk, Math.min(trk.n - 1, i + 1));
    return a.map((p, j) => (p && b[j] ? [p[0] + (b[j][0] - p[0]) * k, p[1] + (b[j][1] - p[1]) * k] : null));
  }
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  /* x is already in the picture's own frame (centre 0,0; size dw x dh). o: the clip's { style, color, size, trk } */
  function draw(x, c, lt, dw, dh, cr) {
    const B = c.body; if (!B || !B.trk || !B.trk.n) return;
    const sc = Math.min(dw, dh) / 360 * (B.size || 1);
    const P = (p) => [((p[0] - cr.l) / (1 - cr.l - cr.r) - 0.5) * dw, ((p[1] - cr.t) / (1 - cr.t - cr.b) - 0.5) * dh], col = B.color || COLOURS[0];
    const now = at(B.trk, lt);
    x.save(); x.lineCap = 'round'; x.lineJoin = 'round'; x.shadowColor = col; x.shadowBlur = 14 * sc;
    if (B.style === 'neon') {
      BONES.forEach(([a, b]) => { if (!now[a] || !now[b]) return; const p = P(now[a]), q = P(now[b]); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.strokeStyle = col; x.globalAlpha = 0.45; x.lineWidth = 9 * sc; x.stroke(); x.globalAlpha = 1; x.strokeStyle = '#ffffff'; x.lineWidth = 2.5 * sc; x.stroke(); });
      now.forEach((p) => { if (!p) return; const q = P(p); x.beginPath(); x.arc(q[0], q[1], 5 * sc, 0, 7); x.fillStyle = '#ffffff'; x.fill(); });
    } else if (B.style === 'sparks') {
      x.globalCompositeOperation = 'lighter';
      [J.lW, J.rW].forEach((w) => {
        for (let k = 0; k < 26; k++) {
          const tt = lt - k * 0.03; if (tt < 0) break; const p = at(B.trk, tt)[w]; if (!p) continue;
          const q = P(p), h1 = hash(k * 7 + w), h2 = hash(k * 13 + w * 3), r = (3 + h1 * 4) * sc * (1 - k / 30), a = Math.pow(1 - k / 26, 1.6);
          x.globalAlpha = a; x.beginPath(); x.arc(q[0] + (h1 - 0.5) * 26 * sc * k / 8, q[1] + (h2 - 0.5) * 26 * sc * k / 8 - k * sc * 0.8, Math.max(0.5, r), 0, 7); x.fillStyle = k % 3 ? col : '#ffffff'; x.fill();
        }
      });
    } else if (B.style === 'halo') {
      const n = now[J.nose], l = now[J.lS], r = now[J.rS]; if (n && l && r) {
        const a = P(n), sw = Math.hypot(P(l)[0] - P(r)[0], P(l)[1] - P(r)[1]), tilt = Math.atan2(P(r)[1] - P(l)[1], P(r)[0] - P(l)[0]);
        x.translate(a[0], a[1] - sw * (0.62 + 0.02 * Math.sin(lt * 3))); x.rotate(tilt); x.beginPath(); x.ellipse(0, 0, sw * 0.26, sw * 0.07, 0, 0, 7);
        x.strokeStyle = col; x.globalAlpha = 0.5; x.lineWidth = 10 * sc; x.stroke(); x.globalAlpha = 1; x.strokeStyle = '#ffffff'; x.lineWidth = 3 * sc; x.stroke();
      }
    }
    x.restore();
  }

  /* ---------- reading the pose ---------- */
  let pose = null, last = null;
  async function tracker() {
    if (pose) return pose;
    if (!root.Pose) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/mediapipe/pose/pose.js'; s.onload = ok; s.onerror = () => no(new Error('The pose model is missing')); document.body.append(s); });
    const m = new root.Pose({ locateFile: (f) => 'vendor/mediapipe/pose/' + f });
    m.setOptions({ modelComplexity: 0, smoothLandmarks: false, enableSegmentation: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    m.onResults((r) => { last = r.poseLandmarks || null; });
    await m.initialize(); return (pose = m);
  }
  async function read(blob, c) {
    const m = await tracker(), v = document.createElement('video'), url = URL.createObjectURL(blob); v.muted = true; v.playsInline = true; v.preload = 'auto';
    try {
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('Could not read the video')); v.src = url; });
      const cv = document.createElement('canvas'), k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)); cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
      const cx = cv.getContext('2d'), n = Math.max(2, Math.ceil(Math.min(c.dur, MAX) / DT)), p = new Array(n * IDX.length * 2).fill(MISS); let found = 0;
      for (let i = 0; i < n; i++) {
        const at = Math.min(v.duration - 0.05, (c.in || 0) + i * DT * (c.speed || 1));
        if (Math.abs(v.currentTime - at) > 0.001) await new Promise((ok) => { v.onseeked = ok; v.currentTime = at; });
        cx.drawImage(v, 0, 0, cv.width, cv.height); last = null; await m.send({ image: cv });
        if (!last) continue; let any = 0;
        IDX.forEach((li, j) => { const q = last[li]; if (q && (q.visibility == null || q.visibility > 0.5) && q.x > -0.1 && q.x < 1.1 && q.y > -0.1 && q.y < 1.1) { p[(i * IDX.length + j) * 2] = Math.round(q.x * 1000); p[(i * IDX.length + j) * 2 + 1] = Math.round(q.y * 1000); any++; } });
        if (any > 3) found++;
      }
      return found ? { dt: DT, n, p } : null;
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  }
  async function apply(id, style, color) {
    const U = root.EdUI, S = U.S, f = M.findClip(S.p, id); if (!f || f.c.type !== 'video') { U.toast('Select a video clip first'); return; }
    const c = f.c; let trk = c.body && c.body.trk;
    if (!trk) {
      const done = U.busy('Finding the body…');
      try { trk = await read(S.blobs[c.assetId] || await (await fetch(S.eng.assets[c.assetId].url)).blob(), c); } catch (e) { U.toast('Body effect failed: ' + (e.message || e)); return; } finally { done(); }
      if (!trk) { U.toast('No body found in this clip'); return; }
    }
    U.edit(() => { c.body = { style, color: color || (c.body && c.body.color) || COLOURS[0], size: (c.body && c.body.size) || 1, trk }; });
  }
  function panel(c) {
    const U = root.EdUI, h = U.h, B = c.body, set = (o) => U.edit(() => { Object.assign(c.body, o); });
    return h('div', { 'data-lib': 'body' }, h('small', null, 'BODY EFFECTS · follow the body'),
      h('div', { class: 'chips' }, STYLES.map(([k, n]) => h('button', { class: 'chip' + (B && B.style === k ? ' on' : ''), 'data-k': k, onclick: () => apply(c.id, k) }, n)),
        B ? h('button', { class: 'chip', 'data-k': 'off', onclick: () => U.edit(() => { delete c.body; }) }, 'Off') : null),
      B ? h('div', { class: 'chips' }, COLOURS.map((q) => h('button', { class: 'chip swatch', 'data-col': q, 'aria-label': 'Colour ' + q, style: 'background:' + q, onclick: () => set({ color: q }) }, '   ')),
        [['Small', 0.6], ['Medium', 1], ['Large', 1.6]].map(([n, v]) => h('button', { class: 'chip' + (B.size === v ? ' on' : ''), onclick: () => set({ size: v }) }, n))) : null);
  }

  const api = { IDX, draw, at, read, apply, panel };
  root.EdBody = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
