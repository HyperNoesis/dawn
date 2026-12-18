/* Step 3.8: 3D zoom on a photo (F264) and drawing a motion path on the canvas (F265).
   There is no depth model: the person taps what is nearest, and depth is that soft area plus a ground that comes forward at the bottom.
   The warp depends only on the clip time, so preview and export draw the same picture. */
(function (root) {
  'use strict';
  const M = root.EdModel || require('./model.js'), MOVES = { in: 'Push in', out: 'Pull out', side: 'Side to side', orbit: 'Circle' };
  const defaults = () => ({ move: 'in', amt: 1, fx: 0.5, fy: 0.45, r: 0.3 });

  /* where the virtual camera is at clip time lt: zoom 0..1 and a sideways / vertical lean -1..1 */
  function camera(d, lt, dur) {
    const u = M.clamp(lt / Math.max(0.1, dur), 0, 1), e = u * u * (3 - 2 * u), a = u * Math.PI * 2;
    if (d.move === 'out') return { z: 1 - e, x: 0, y: 0 };
    if (d.move === 'side') return { z: 0.4, x: Math.sin(a), y: 0 };
    if (d.move === 'orbit') return { z: 0.4, x: Math.sin(a), y: Math.cos(a) };
    return { z: e, x: 0, y: 0 };
  }

  /* ---------- F265 ---------- */
  /* pts: [[u, v]] in canvas fractions. -> `n` points spaced evenly along the line, so the speed is steady */
  function resample(pts, n) {
    const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = len[len.length - 1]; if (!(total > 0.02)) return null;
    const out = []; let j = 1;
    for (let k = 0; k < n; k++) {
      const s = total * k / (n - 1); while (j < pts.length - 1 && len[j] < s) j++;
      const seg = len[j] - len[j - 1], f = seg > 0 ? (s - len[j - 1]) / seg : 0;
      out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f]);
    }
    return out;
  }
  /* replace the clip's position keyframes with the drawn path, over the whole clip */
  function applyPath(c, pts) {
    const n = M.clamp(Math.round(c.dur * 8) + 1, 2, 32), line = resample(pts, n); if (!line) return false;
    delete c.motion; c.kf = c.kf || {}; c.kf.x = []; c.kf.y = [];
    line.forEach((q, i) => { const t = c.dur * i / (n - 1); M.upsertKf(c, 'x', t, q[0] - 0.5); M.upsertKf(c, 'y', t, q[1] - 0.5); });
    return true;
  }

  /* ---------- F264 ---------- */
  let G = null;
  function gpu() {
    if (G) return G.gl && !G.gl.isContextLost() ? G : (G = null, gpu());
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { premultipliedAlpha: true }); if (!gl) return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nout vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;in vec2 uv;out vec4 o;uniform sampler2D S;uniform vec2 f,asp,lean;uniform float z,r,amt;' +
      'void main(){float near=1.-smoothstep(r*.6,r*1.7,length((uv-f)*asp*vec2(1.25,1.)));float d=max(near,.55*smoothstep(.45,1.,uv.y));' +
      'float zoom=1.+amt*(.05+z*(.05+.2*d));vec2 p=f+(uv-f)/zoom-lean*amt*.025*(d-.35);o=texture(S,clamp(p,0.,1.));}'));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach((q) => gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]));
    return (G = { cv, gl, u: (n) => gl.getUniformLocation(pr, n) });
  }
  /* -> { s, sw, sh } to draw instead of the photo; the photo itself when WebGL2 is missing */
  function warp(c, s, sw, sh, lt) {
    const g = gpu(); if (!g) return { s, sw, sh };
    const d = Object.assign(defaults(), c.p3d), gl = g.gl, k = Math.min(1, 1600 / Math.max(sw, sh)), w = Math.max(2, Math.round(sw * k)), h = Math.max(2, Math.round(sh * k));
    if (g.cv.width !== w || g.cv.height !== h) { g.cv.width = w; g.cv.height = h; }
    const cam = camera(d, lt, c.dur), max = Math.max(w, h);
    gl.viewport(0, 0, w, h); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s);
    gl.uniform2f(g.u('f'), d.fx, d.fy); gl.uniform2f(g.u('asp'), w / max, h / max); gl.uniform2f(g.u('lean'), cam.x, cam.y);
    gl.uniform1f(g.u('z'), cam.z); gl.uniform1f(g.u('r'), d.r); gl.uniform1f(g.u('amt'), d.amt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return { s: g.cv, sw: w, sh: h };
  }

  /* ---------- screens ---------- */
  /* a layer over the preview that hands back the pointer's path in canvas fractions */
  function capture(hint, done) {
    const U = root.EdUI, h = U.h, wrap = U.$('#cvWrap'), NS = 'http://www.w3.org/2000/svg';
    U.S.eng.pause(); U.closeTool();
    const svg = document.createElementNS(NS, 'svg'), line = document.createElementNS(NS, 'polyline'), pts = [];
    svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none'); svg.style.cssText = 'width:100%;height:100%';
    line.setAttribute('fill', 'none'); line.setAttribute('stroke', '#D6AD70'); line.setAttribute('stroke-width', '3'); line.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(line);
    const close = () => box.remove();
    const box = h('div', { id: 'drawLayer', style: 'position:absolute;inset:0;z-index:30;touch-action:none;cursor:crosshair' }, svg,
      h('div', { style: 'position:absolute;top:4px;left:4px;right:4px;display:flex;gap:6px;align-items:center;justify-content:space-between;pointer-events:none' }, h('span', { class: 'chip' }, hint), h('button', { class: 'chip', style: 'pointer-events:auto', onpointerdown: (e) => e.stopPropagation(), onclick: close }, 'Cancel')));
    const add = (e) => { const r = box.getBoundingClientRect(); pts.push([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]); line.setAttribute('points', pts.map((q) => q.join(',')).join(' ')); };
    let down = false;
    box.addEventListener('pointerdown', (e) => { e.stopPropagation(); down = true; pts.length = 0; box.setPointerCapture(e.pointerId); add(e); });
    box.addEventListener('pointermove', (e) => { e.stopPropagation(); if (down) add(e); });
    box.addEventListener('pointerup', (e) => { e.stopPropagation(); if (!down) return; down = false; close(); done(pts); });
    wrap.append(box);
  }
  function drawPath(id) {
    const U = root.EdUI;
    capture('Draw the path', (pts) => {
      const f = M.findClip(U.S.p, id); if (!f || f.tr.locked) return;
      let ok = false; U.edit(() => { ok = applyPath(f.c, pts); }); U.toast(ok ? 'Path added. Press play to see it' : 'Draw a longer line');
    });
  }
  /* the tap is mapped through the drawn box of the clip, so it lands on the same spot of the photo (crop ignored) */
  function pickSubject(id) {
    const U = root.EdUI, S = U.S;
    capture('Tap the nearest thing', (pts) => {
      const f = M.findClip(S.p, id), b = S.eng.boxes[id]; if (!f || !b) { U.toast('Move the playhead onto the photo first'); return; }
      const q = pts[pts.length - 1], a = -b.r * Math.PI / 180, dx = q[0] * S.eng.w - b.cx, dy = q[1] * S.eng.h - b.cy;
      let fx = (dx * Math.cos(a) - dy * Math.sin(a)) / b.w + 0.5; const fy = (dx * Math.sin(a) + dy * Math.cos(a)) / b.h + 0.5;
      if (f.c.tf.fx) fx = 1 - fx;
      U.edit(() => { f.c.p3d = Object.assign(defaults(), f.c.p3d, { fx: M.clamp(fx, 0, 1), fy: M.clamp(f.c.tf.fy ? 1 - fy : fy, 0, 1) }); }); U.toast('Subject set');
    });
  }
  function panel(c) {
    const U = root.EdUI, h = U.h, out = [];
    const chip = (label, on, fn, key) => h('button', { class: 'chip' + (on ? ' on' : ''), 'data-k': key, onclick: fn }, label);
    const set = (o) => { U.edit(() => { if (!o) delete c.p3d; else c.p3d = Object.assign(defaults(), c.p3d, o); }); };
    if (c.type === 'image') {
      out.push(U.h('p', { class: 'mut' }, '3D zoom'), h('div', { class: 'chips' }, chip('Off', !c.p3d, () => set(null), 'off'), Object.keys(MOVES).map((k) => chip(MOVES[k], c.p3d && c.p3d.move === k, () => set({ move: k }), k))));
      if (c.p3d) {
        out.push(h('div', { class: 'chips' }, chip('Tap the subject', false, () => pickSubject(c.id), 'pick'), [['Subtle', 0.5], ['Medium', 1], ['Strong', 1.7]].map(([n, v]) => chip(n, c.p3d.amt === v, () => set({ amt: v }), n)), [['Small subject', 0.18], ['Large subject', 0.45]].map(([n, v]) => chip(n, c.p3d.r === v, () => set({ r: v }), n))));
      }
    }
    out.push(h('p', { class: 'mut' }, 'Motion path: replaces position keyframes'), h('div', { class: 'chips' }, chip('Draw path', false, () => drawPath(c.id), 'draw'),
      c.kf && ((c.kf.x || []).length || (c.kf.y || []).length) ? chip('Clear path', false, () => U.edit(() => { c.kf.x = []; c.kf.y = []; }), 'clear') : null));
    return out;
  }

  const api = { camera, resample, applyPath, warp, panel, drawPath };
  root.EdMotion = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
