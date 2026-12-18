/* Step 3.5: F177 3D tilt and perspective, F178 corner pin, F187 motion blur on animated layers.
   Pure maths (tiltQuad, homography, motionSamples) is Node-tested. The engine patch wraps EdEngine.prototype._layer, so the
   preview and the MP4 export draw exactly the same pixels. Every value is an ordinary clip property, so keyframes, undo and
   project files already cover it.
   Clip properties (c.tf, keyframable): rx, ry = tilt in degrees; pf = perspective strength 0.1..1;
   p0x..p3y = corner offsets (fraction of the canvas) for TL, TR, BR, BL.  c.mb = motion blur percent (0 = off, 100 = 360 degree shutter). */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180;
  const PIN = ['p0x', 'p0y', 'p1x', 'p1y', 'p2x', 'p2y', 'p3x', 'p3y'];
  const TILT = ['rx', 'ry', 'pf'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* Corners (TL, TR, BR, BL) of a w x h rectangle centred on 0, turned rx (pitch) and ry (yaw) degrees and projected.
     dist is the camera distance in pixels. Returns null when any corner would pass behind the camera. */
  function tiltQuad(w, h, rx, ry, dist) {
    const cy = Math.cos(ry * D2R), sy = Math.sin(ry * D2R), cx = Math.cos(rx * D2R), sx = Math.sin(rx * D2R), out = [];
    const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    for (const p of pts) {
      const x1 = p[0] * cy, z1 = p[0] * sy;      /* yaw: the right edge moves away for positive ry */
      const y2 = p[1] * cx, z2 = z1 - p[1] * sx; /* pitch: the top edge moves away for positive rx */
      const d = dist + z2; if (!(d > dist * 0.08)) return null;
      const f = dist / d; out.push([x1 * f, y2 * f]);
    }
    return out;
  }
  const rotQuad = (q, deg, cx, cy) => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return q.map((p) => [cx + p[0] * c - p[1] * s, cy + p[0] * s + p[1] * c]); };

  /* Solve the 3x3 homography H with H(src[i]) = dst[i] (4 point pairs). Returns null when degenerate. */
  function homography(src, dst) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]); A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let c = 0; c < 8; c++) {
      let m = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      if (Math.abs(A[m][c]) < 1e-10) return null; const t = A[c]; A[c] = A[m]; A[m] = t;
      for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
    }
    const h = []; for (let i = 0; i < 8; i++) h.push(A[i][8] / A[i][i]); h.push(1); return h;
  }
  function applyH(H, x, y) { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; }
  const bilinear = (q, u, v) => {
    const t = [q[0][0] + (q[1][0] - q[0][0]) * u, q[0][1] + (q[1][1] - q[0][1]) * u], b = [q[3][0] + (q[2][0] - q[3][0]) * u, q[3][1] + (q[2][1] - q[3][1]) * u];
    return [t[0] + (b[0] - t[0]) * v, t[1] + (b[1] - t[1]) * v];
  };
  /* Affine matrix [a b c d e f] taking triangle s to triangle d (canvas setTransform order). */
  function affine(s, d) {
    const det = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if (Math.abs(det) < 1e-9) return null;
    const a = ((d[1][0] - d[0][0]) * (s[2][1] - s[0][1]) - (d[2][0] - d[0][0]) * (s[1][1] - s[0][1])) / det;
    const c = ((d[2][0] - d[0][0]) * (s[1][0] - s[0][0]) - (d[1][0] - d[0][0]) * (s[2][0] - s[0][0])) / det;
    const b = ((d[1][1] - d[0][1]) * (s[2][1] - s[0][1]) - (d[2][1] - d[0][1]) * (s[1][1] - s[0][1])) / det;
    const dd = ((d[2][1] - d[0][1]) * (s[1][0] - s[0][0]) - (d[1][1] - d[0][1]) * (s[2][0] - s[0][0])) / det;
    return [a, b, c, dd, d[0][0] - a * s[0][0] - c * s[0][1], d[0][1] - b * s[0][0] - dd * s[0][1]];
  }

  /* Destination quad for a clip box at one moment, or null when the clip is not warped. box = {cx, cy, w, h, r}. */
  function dstQuad(box, v, cw, ch) {
    const warped = v.rx || v.ry || PIN.some((k) => v[k]); if (!warped) return null;
    const pf = clamp(v.pf == null ? 0.5 : v.pf, 0.1, 1), dist = Math.max(cw, ch) * (2.2 - 2 * pf);
    const t = tiltQuad(box.w, box.h, clamp(v.rx || 0, -80, 80), clamp(v.ry || 0, -80, 80), dist); if (!t) return null;
    const q = rotQuad(t, box.r || 0, box.cx, box.cy);
    return q.map((p, i) => [p[0] + (v['p' + i + 'x'] || 0) * cw, p[1] + (v['p' + i + 'y'] || 0) * ch]);
  }
  const srcQuad = (box) => rotQuad([[-box.w / 2, -box.h / 2], [box.w / 2, -box.h / 2], [box.w / 2, box.h / 2], [-box.w / 2, box.h / 2]], box.r || 0, box.cx, box.cy);

  /* How many sub-frame samples a clip needs. v0, v1 = motion vectors in pixels at the shutter start and end. */
  function motionSamples(v0, v1) {
    let m = 0; for (let i = 0; i < v0.length; i++) m = Math.max(m, Math.abs(v1[i] - v0[i]));
    return m < 1 ? 1 : clamp(Math.ceil(m / 2) + 1, 3, 9);
  }

  /* ---------- engine ---------- */
  const valuesAt = (M, c, lt) => { const o = {}; TILT.concat(PIN).forEach((k) => { o[k] = M.propAt(c, k, lt); }); return o; };
  const isWarped = (v) => !!(v.rx || v.ry || PIN.some((k) => v[k]));

  function warp(eng, c, lt, L) {
    const M = root.EdModel, v = valuesAt(M, c, lt), box = eng.boxes && eng.boxes[c.id]; if (!box || !isWarped(v)) return;
    const w = eng.w, h = eng.h, dst = dstQuad(box, v, w, h); if (!dst) { L.x.setTransform(1, 0, 0, 1, 0, 0); L.x.clearRect(0, 0, w, h); return; }
    const src = srcQuad(box), H = homography(src, dst); if (!H) return;
    const T = eng._persT && eng._persT.width === w && eng._persT.height === h ? eng._persT : (eng._persT = Object.assign(document.createElement('canvas'), { width: w, height: h }));
    const tx = T.getContext('2d'); tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-over'; tx.globalAlpha = 1; tx.filter = 'none'; tx.clearRect(0, 0, w, h); tx.drawImage(L.cv, 0, 0);
    const x = L.x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.filter = 'none'; x.clearRect(0, 0, w, h);
    const N = 14, m = 0.2, g = [];
    for (let j = 0; j <= N; j++) { g.push([]); for (let i = 0; i <= N; i++) { const s = bilinear(src, -m + (1 + 2 * m) * i / N, -m + (1 + 2 * m) * j / N); g[j].push({ s, d: applyH(H, s[0], s[1]) }); } }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = g[j][i], b = g[j][i + 1], cc = g[j + 1][i + 1], d = g[j + 1][i];
      [[a, b, cc], [a, cc, d]].forEach((tri) => {
        const S = tri.map((p) => p.s), D = tri.map((p) => p.d), A = affine(S, D); if (!A || D.some((p) => !isFinite(p[0]) || !isFinite(p[1]))) return;
        const gx = (D[0][0] + D[1][0] + D[2][0]) / 3, gy = (D[0][1] + D[1][1] + D[2][1]) / 3;
        x.save(); x.beginPath();
        D.forEach((p, k) => { const dx = p[0] - gx, dy = p[1] - gy, len = Math.hypot(dx, dy) || 1, px = p[0] + dx / len * 0.7, py = p[1] + dy / len * 0.7; if (k) x.lineTo(px, py); else x.moveTo(px, py); });
        x.closePath(); x.clip(); x.setTransform(A[0], A[1], A[2], A[3], A[4], A[5]); x.drawImage(T, 0, 0); x.restore();
      });
    }
  }

  function vec(eng, c, lt) {
    const M = root.EdModel, w = eng.w, h = eng.h, big = Math.max(w, h), an = eng._anim ? eng._anim(c, lt) : { dx: 0, dy: 0, s: 1, rot: 0 }, v = valuesAt(M, c, lt);
    return [(M.propAt(c, 'x', lt) + an.dx) * w, (M.propAt(c, 'y', lt) + an.dy) * h, (M.propAt(c, 's', lt) * an.s) * big * 0.5,
      (M.propAt(c, 'r', lt) + an.rot) * D2R * big * 0.35, v.rx * D2R * big * 0.5, v.ry * D2R * big * 0.5].concat(PIN.map((k, i) => v[k] * (i % 2 ? h : w)));
  }

  function install(E) {
    const proto = E && E.prototype; if (!proto || !proto._layer || proto._layer._s35) return; const orig = proto._layer;
    proto._layer = function (c, t, L) {
      const M = root.EdModel, lt = t - c.start, mb = Number(c.mb) || 0, fps = (this.p && this.p.fps) || 30;
      if (mb > 0 && (c.type === 'video' || c.type === 'image')) {
        const sh = (mb / 100) * (1 / fps), v0 = vec(this, c, lt - sh / 2), v1 = vec(this, c, lt + sh / 2), n = motionSamples(v0, v1);
        if (n > 1) {
          const w = this.w, h = this.h;
          const acc = this._mbAcc && this._mbAcc.width === w && this._mbAcc.height === h ? this._mbAcc : (this._mbAcc = Object.assign(document.createElement('canvas'), { width: w, height: h }));
          const ax = acc.getContext('2d'); ax.setTransform(1, 0, 0, 1, 0, 0); ax.globalCompositeOperation = 'source-over'; ax.filter = 'none'; ax.clearRect(0, 0, w, h);
          const offs = []; for (let i = 0; i < n; i++) offs.push((i / (n - 1) - 0.5) * sh);
          const mid = offs.splice(Math.floor(n / 2), 1)[0]; offs.push(mid); /* the centre sample last, so selection handles sit on the true position */
          let any = false;
          offs.forEach((o, i) => {
            if (!orig.call(this, c, t + o, L)) return; warp(this, c, lt + o, L);
            ax.globalAlpha = 1 / (any ? i + 1 : 1); any = true; ax.drawImage(L.cv, 0, 0);
          });
          if (!any) return false;
          L.x.setTransform(1, 0, 0, 1, 0, 0); L.x.globalAlpha = 1; L.x.globalCompositeOperation = 'source-over'; L.x.filter = 'none'; L.x.clearRect(0, 0, w, h); L.x.drawImage(acc, 0, 0);
          return true;
        }
      }
      const ok = orig.call(this, c, t, L); if (ok) warp(this, c, lt, L); return ok;
    };
    proto._layer._s35 = true;
  }

  /* ---------- panel ---------- */
  function ui() {
    const U = root.EdUI, M = root.EdModel; if (!U || !U.PANELS || !U.hooks) return;
    const { h, S, edit } = U;
    U.hooks.clipActions.push((c, out) => { if (c.type === 'video' || c.type === 'image') out.push(['persp', '3D & corner pin', 'layers']); });
    U.PANELS.persp = {
      title: '3D & corner pin', keep: true, needsSel: true,
      build(body) {
        const f = S.p && S.sel && M.findClip(S.p, S.sel); if (!f) { body.append(h('p', { class: 'empty' }, 'Select a clip first.')); return; }
        const c = f.c, lt = () => clamp(S.eng.t - c.start, 0, c.dur), rows = [];
        const sl = (label, prop, min, max, step, fmt) => {
          const out = h('output'), inp = h('input', { type: 'range', min, max, step, 'aria-label': label });
          const row = h('div', { class: 'row sl' }, h('label', null, label), inp, out), show = (v) => { out.textContent = fmt ? fmt(v) : String(Math.round(v * 100) / 100); };
          row.sync = () => { const v = M.propAt(c, prop, lt()); inp.value = v; show(v); };
          inp.addEventListener('pointerdown', U.beginLive);
          inp.addEventListener('input', () => { U.beginLive(); const v = parseFloat(inp.value); U.live(() => { M.setProp(c, prop, v, lt()); }); show(v); });
          inp.addEventListener('change', U.endLive); row.sync(); rows.push(row); return row;
        };
        const deg = (v) => Math.round(v) + '°', pct = (v) => (Math.round(v * 1000) / 10) + '%';
        const kfBtn = h('button', { class: 'btn kfbtn', onclick: () => edit(() => {
          const props = TILT.concat(PIN), has = props.some((p) => (c.kf[p] || []).some((k) => Math.abs(k.t - lt()) < 0.04));
          props.forEach((p) => { if (has) { if (c.kf[p]) { c.kf[p] = c.kf[p].filter((k) => Math.abs(k.t - lt()) >= 0.04); if (!c.kf[p].length) { c.tf[p] = M.propAt(c, p, lt()); delete c.kf[p]; } } } else M.upsertKf(c, p, lt(), M.propAt(c, p, lt())); });
        }) }, U.ic ? U.ic('diamond', 16) : '', 'Keyframe 3D and pin at playhead');
        const preset = (label, vals) => h('button', { class: 'chip', onclick: () => edit(() => { Object.keys(vals).forEach((k) => M.setProp(c, k, vals[k], lt())); }) }, label);
        body.append(kfBtn,
          h('div', { class: 'sect' }, '3D tilt'),
          sl('Tilt up/down', 'rx', -70, 70, 1, deg), sl('Turn left/right', 'ry', -70, 70, 1, deg), sl('Perspective', 'pf', 0.1, 1, 0.01, (v) => Math.round(v * 100) + '%'),
          h('div', { class: 'chips' }, preset('Reset tilt', { rx: 0, ry: 0 }), preset('Turn left', { ry: -35 }), preset('Turn right', { ry: 35 }), preset('Lean back', { rx: 35 })),
          h('div', { class: 'sect' }, 'Corner pin'),
          h('p', { class: 'mut small' }, 'Move each corner of the clip anywhere on the canvas. Use it to fit footage onto a screen, sign or frame.'),
          ...[['Top left', 0], ['Top right', 1], ['Bottom right', 2], ['Bottom left', 3]].map(([n, i]) => h('div', { class: 'pinset' }, h('b', null, n), sl('Across', 'p' + i + 'x', -1, 1, 0.005, pct), sl('Down', 'p' + i + 'y', -1, 1, 0.005, pct))),
          h('div', { class: 'chips' }, h('button', { class: 'chip', onclick: () => edit(() => { PIN.forEach((p) => M.setProp(c, p, 0, lt())); }) }, 'Reset corners')),
          h('div', { class: 'sect' }, 'Motion blur'),
          h('p', { class: 'mut small' }, 'Smears moving or turning clips like a real camera shutter. It only costs time while the clip moves.'),
          (() => { const out = h('output'), inp = h('input', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': 'Motion blur' }), row = h('div', { class: 'row sl' }, h('label', null, 'Motion blur'), inp, out), show = (v) => { out.textContent = v ? Math.round(v) + '%' : 'Off'; };
            row.sync = () => { inp.value = c.mb || 0; show(c.mb || 0); }; inp.addEventListener('pointerdown', U.beginLive);
            inp.addEventListener('input', () => { U.beginLive(); const v = parseFloat(inp.value); U.live(() => { c.mb = v; }); show(v); }); inp.addEventListener('change', U.endLive); row.sync(); rows.push(row); return row; })());
        S.refresh = () => rows.forEach((r) => r.sync());
      }
    };
  }

  const api = { tiltQuad, homography, applyH, affine, bilinear, rotQuad, dstQuad, srcQuad, motionSamples, PIN, TILT, install };
  root.EdPerspective = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root.EdEngine) install(root.EdEngine);
  if (root.EdUI) ui();
})(typeof window !== 'undefined' ? window : globalThis);
