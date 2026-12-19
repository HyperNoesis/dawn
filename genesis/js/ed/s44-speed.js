/* Step 3.7: smooth slow motion (F232) and stutter / repeat (F240).
   Slow motion is rendered once, on the device, into a new video (block-matching motion estimate, WebGL2 warp), so preview and
   export play the very same frames. It is classic motion estimation, not a neural model. */
(function (root) {
  'use strict';
  const M = root.EdModel || require('./model.js');
  const FPS = 30, MAX_OUT = 60, BLOCK = 8;

  /* ---------- F240 ---------- */
  /* play the stretch [t, t+len] of a clip `times` times in a row; everything later on that track moves along. -> ids or { error } */
  function stutter(p, id, t, len, times) {
    let f = M.findClip(p, id); if (!f || f.tr.locked) return { error: 'This clip is locked or missing' };
    if (f.c.type !== 'video' && f.c.type !== 'audio') return { error: 'Pick a video or sound clip' };
    const end = f.c.start + f.c.dur;
    if (!(t >= f.c.start - 1e-6) || t > end - 0.1) return { error: 'Put the playhead inside the clip' };
    let mid = id;
    if (t - f.c.start >= 0.1) mid = M.splitAt(p, id, t);
    f = M.findClip(p, mid);
    if (f.c.dur - len >= 0.1) M.splitAt(p, mid, f.c.start + len);
    f = M.findClip(p, mid); const c = f.c, tr = f.tr, L = c.dur, extra = L * (times - 1), after = c.start + L, ids = [mid];
    tr.clips.forEach((o) => { if (o !== c && o.start >= after - 0.02) o.start += extra; });
    let at = tr.clips.indexOf(c);
    for (let i = 1; i < times; i++) {
      const b = M.clone(c); b.id = M.uid('c'); b.tr = null; b.fadeIn = 0; b.aIn = 'none'; delete b.linkId; delete b.groupId;
      b.start = c.start + L * i; tr.clips.splice(++at, 0, b); ids.push(b.id);
    }
    M.tidy(p); return ids;
  }

  /* ---------- F232: motion estimate ---------- */
  function half(g, w, h) {
    const W = w >> 1, H = h >> 1, o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * w + 2 * x; o[y * W + x] = (g[i] + g[i + 1] + g[i + w] + g[i + w + 1]) >> 2; }
    return o;
  }
  /* mean difference between A at p - v/2 and B at p + v/2 around one block: the motion is measured where the new frame will be */
  function cost(a, b, w, h, x0, y0, size, vx, vy) {
    const ax = vx >> 1, ay = vy >> 1, bx = vx - ax, by = vy - ay; let s = 0, n = 0;
    for (let y = y0 - 2; y < y0 + size + 2; y++) for (let x = x0 - 2; x < x0 + size + 2; x++) {
      const p = Math.min(w - 1, Math.max(0, x - ax)), q = Math.min(h - 1, Math.max(0, y - ay)), r = Math.min(w - 1, Math.max(0, x + bx)), u = Math.min(h - 1, Math.max(0, y + by));
      s += Math.abs(a[q * w + p] - b[u * w + r]); n++;
    }
    return s / n;
  }
  function search(a, b, w, h, size, guess, radius) {
    const nx = Math.ceil(w / size), ny = Math.ceil(h / size), v = new Int8Array(nx * ny * 2), err = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const g = guess(i, j); let best = Infinity, bx = 0, by = 0, raw = 0;
      const tryv = (x, y) => { const e = cost(a, b, w, h, i * size, j * size, size, x, y), s = e + 0.15 * (Math.abs(x) + Math.abs(y)); if (s < best) { best = s; raw = e; bx = x; by = y; } };
      tryv(0, 0);
      for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) tryv(g[0] + dx, g[1] + dy);
      const k = j * nx + i; v[2 * k] = bx; v[2 * k + 1] = by; err[k] = raw;
    }
    return { v, err, nx, ny };
  }
  /* a, b: grey frames of the same size. -> per-block motion from a to b (pixels), with a 0..1 confidence */
  function flow(a, b, w, h) {
    const a2 = half(a, w, h), b2 = half(b, w, h), c = search(a2, b2, w >> 1, h >> 1, BLOCK, () => [0, 0], 8);
    const fine = search(a, b, w, h, BLOCK, (i, j) => { const k = Math.min(c.ny - 1, j >> 1) * c.nx + Math.min(c.nx - 1, i >> 1); return [c.v[2 * k] * 2, c.v[2 * k + 1] * 2]; }, 2);
    const { nx, ny } = fine, v = new Float32Array(nx * ny * 2), conf = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      for (let d = 0; d < 2; d++) { /* 3x3 median removes stray vectors */
        const l = []; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) l.push(fine.v[2 * (Math.min(ny - 1, Math.max(0, j + y)) * nx + Math.min(nx - 1, Math.max(0, i + x))) + d]);
        v[2 * (j * nx + i) + d] = l.sort((p, q) => p - q)[4];
      }
      conf[j * nx + i] = M.clamp((40 - fine.err[j * nx + i]) / 24, 0, 1); /* poor match (cut, hidden area): crossfade instead */
    }
    return { v, conf, nx, ny };
  }

  /* ---------- F232: warp ---------- */
  function warper(w, h) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false });
    if (!gl) throw new Error('Smooth slow motion needs WebGL2, which this browser does not offer.');
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nout vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;in vec2 uv;out vec4 o;uniform sampler2D A,B,F;uniform float t;uniform vec2 px,grid;' +
      'void main(){vec4 f=texture(F,uv*grid);vec2 v=(f.rg*255.-128.)/4.*px;vec4 mc=mix(texture(A,uv-t*v),texture(B,uv+(1.-t)*v),t);o=mix(mix(texture(A,uv),texture(B,uv),t),mc,f.b);}'));
    gl.linkProgram(pr); gl.useProgram(pr);
    const tex = ['A', 'B', 'F'].map((n, i) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach((q) => gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]));
      gl.uniform1i(gl.getUniformLocation(pr, n), i); return t;
    });
    const put = (i, src) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); };
    return {
      cv,
      pair(a, b, f, fw, fh) {
        put(0, a); put(1, b);
        const d = new Uint8Array(f.nx * f.ny * 4);
        for (let k = 0; k < f.nx * f.ny; k++) { d[4 * k] = 128 + f.v[2 * k] * 4; d[4 * k + 1] = 128 + f.v[2 * k + 1] * 4; d[4 * k + 2] = f.conf[k] * 255; d[4 * k + 3] = 255; }
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex[2]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, f.nx, f.ny, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
        gl.uniform2f(gl.getUniformLocation(pr, 'px'), 1 / fw, 1 / fh); gl.uniform2f(gl.getUniformLocation(pr, 'grid'), fw / (f.nx * BLOCK), fh / (f.ny * BLOCK));
      },
      draw(t) { gl.uniform1f(gl.getUniformLocation(pr, 't'), t); gl.drawArrays(gl.TRIANGLES, 0, 3); },
      close() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    };
  }

  /* ---------- F232: render ---------- */
  const once = (el, ev) => new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('The video stopped responding while reading frames.')), 10000);
    el.addEventListener(ev, () => { clearTimeout(timer); res(); }, { once: true });
  });
  const seek = async (v, t) => { const done = once(v, 'seeked'); v.currentTime = t; await done; };
  /* source frame rate from the decoder's own timestamps; 30 when the browser cannot tell */
  async function frameRate(v) {
    if (!v.requestVideoFrameCallback) return 30;
    const times = [];
    await new Promise((res) => {
      const end = () => { v.pause(); res(); }, timer = setTimeout(end, 2500);
      const next = (_, m) => { times.push(m.mediaTime); if (times.length < 20 && !v.ended) v.requestVideoFrameCallback(next); else { clearTimeout(timer); end(); } };
      v.requestVideoFrameCallback(next); v.playbackRate = 0.5; v.play().catch(end);
    });
    const d = times.slice(1).map((t, i) => t - times[i]).filter((x) => x > 0.004).sort((a, b) => a - b);
    return d.length < 4 ? 30 : M.clamp(1 / d[d.length >> 2], 12, 120);
  }
  async function encoderFor(w, h, fps) {
    if (!root.VideoEncoder || !root.Mp4Muxer) throw new Error('This browser cannot make video files.');
    for (const [codec, name] of [['avc1.640028', 'avc'], ['avc1.42E028', 'avc'], ['vp09.00.40.08', 'vp9']]) {
      const cfg = { codec, width: w, height: h, bitrate: Math.round(w * h * fps * 0.18), framerate: fps };
      if ((await root.VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, name };
    }
    throw new Error('This device cannot encode video at this size.');
  }
  const why = (c) => (c.type !== 'video' ? 'Pick a video clip.' : c.speed >= 0.999 ? 'Set the speed below 1x first.' : (M.hasCurve(c) || c.remap || c.rev) ? 'Turn off the speed curve and reverse first.' : c.dur > MAX_OUT ? 'Split the clip: up to ' + MAX_OUT + ' seconds at a time.' : '');

  /* -> a video Blob that plays at 1x what the clip shows at its slow speed. o: { onProgress, cancelled() } */
  async function render(blob, c, o) {
    const v = document.createElement('video'), url = URL.createObjectURL(blob); v.muted = true; v.playsInline = true; v.preload = 'auto';
    let gl = null, venc = null;
    try {
      const ready = once(v, 'loadeddata'); v.src = url; await ready;
      const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k / 2) * 2, h = Math.round(v.videoHeight * k / 2) * 2;
      const fk = Math.min(1, 256 / Math.max(w, h)), fw = Math.max(32, Math.round(w * fk / 2) * 2), fh = Math.max(32, Math.round(h * fk / 2) * 2);
      const OF = o.fps || FPS, enc = await encoderFor(w, h, OF), fps = await frameRate(v), last = Math.max(0, Math.round((v.duration || 1) * fps) - 1);
      gl = warper(w, h);
      const small = document.createElement('canvas'); small.width = fw; small.height = fh; const sx = small.getContext('2d', { willReadFrequently: true });
      const cache = new Map();
      const frame = async (n) => {
        if (cache.has(n)) return cache.get(n);
        await seek(v, (n + 0.5) / fps);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(v, 0, 0, w, h);
        sx.drawImage(cv, 0, 0, fw, fh); const d = sx.getImageData(0, 0, fw, fh).data, grey = new Uint8Array(fw * fh);
        for (let i = 0; i < grey.length; i++) grey[i] = (77 * d[4 * i] + 150 * d[4 * i + 1] + 29 * d[4 * i + 2]) >> 8;
        const out = { cv, grey }; cache.set(n, out); if (cache.size > 2) cache.delete(cache.keys().next().value); return out;
      };
      const target = new root.Mp4Muxer.ArrayBufferTarget(), mux = new root.Mp4Muxer.Muxer({ target, fastStart: 'in-memory', video: { codec: enc.name, width: w, height: h, frameRate: OF } });
      let err = null; venc = new root.VideoEncoder({ output: (chunk, meta) => mux.addVideoChunk(chunk, meta), error: (e) => { err = e; } }); venc.configure(enc.cfg);
      const total = Math.max(2, Math.round(c.dur * OF)); let pair = -1;
      for (let i = 0; i < total; i++) {
        if (o.cancelled()) return null; if (err) throw err;
        const pos = Math.max(0, ((c.in || 0) + (i / OF) * c.speed) * fps), n = Math.min(last, Math.floor(pos + 1e-4)), a = n >= last ? 0 : M.clamp(pos - n, 0, 1);
        if (n !== pair) { const A = await frame(n), B = await frame(Math.min(last, n + 1)); gl.pair(A.cv, B.cv, flow(A.grey, B.grey, fw, fh), fw, fh); pair = n; }
        gl.draw(a);
        const vf = new root.VideoFrame(gl.cv, { timestamp: Math.round(i * 1e6 / OF), duration: Math.round(1e6 / OF) }); venc.encode(vf, { keyFrame: i % OF === 0 }); vf.close();
        if (venc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 10));
        o.onProgress((i + 1) / total);
      }
      await venc.flush(); if (err) throw err; mux.finalize();
      return new Blob([target.buffer], { type: 'video/mp4' });
    } finally { if (venc && venc.state !== 'closed') venc.close(); if (gl) gl.close(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  }

  /* put the rendered video in the clip; the sound stays the original, slowed, on its own track */
  function apply(p, id, assetId) {
    const f = M.findClip(p, id); if (!f) return false; const c = f.c;
    if (!c.muted) { const a = M.detachAudio(p, c); a.vol = c.vol; a.fadeIn = c.fadeIn; a.fadeOut = c.fadeOut; if (c.kf && c.kf.v) a.kf = { v: M.clone(c.kf.v) }; }
    c.muted = true; c.assetId = assetId; c.in = 0; c.speed = 1; M.tidy(p); return true;
  }

  /* ---------- screens ---------- */
  async function smooth(id) {
    const U = root.EdUI, S = U.S, f = M.findClip(S.p, id); if (!f || f.tr.locked) return;
    const c = M.clone(f.c), no = why(c); if (no) { U.toast(no); return; }
    let stop = false; const bar = U.h('progress', { max: 1, value: 0, style: 'width:100%' });
    const m = U.modal([U.h('h3', null, 'Making smooth slow motion'), bar, U.h('p', { class: 'mut' }, 'Keep this screen open.'), U.h('div', { class: 'mbtns' }, U.h('button', { class: 'btn', id: 'smStop', onclick: () => { stop = true; } }, 'Cancel'))], { lock: true });
    try {
      S.eng.pause();
      const src = S.blobs[c.assetId] || (await (await fetch(S.eng.assets[c.assetId].url)).blob());
      const out = await render(src, c, { onProgress: (x) => { bar.value = x; }, cancelled: () => stop });
      if (!out) return;
      const name = (S.p.assets[c.assetId].name || 'Clip') + ' (smooth)', info = await U.Store.probe(out, name + '.mp4'), aid = M.uid('a');
      await U.Store.putMedia(aid, out, { name }); S.blobs[aid] = out;
      S.eng.addAsset(aid, { url: info.url, kind: 'video', dur: info.dur, w: info.w, h: info.h });
      S.p.assets[aid] = { id: aid, kind: 'video', name, dur: info.dur, w: info.w, h: info.h };
      U.edit(() => apply(S.p, id, aid)); U.toast('Smooth slow motion added. Undo brings back the original');
    } catch (e) { U.toast(e.message || 'Smooth slow motion failed'); } finally { m.close(); }
  }
  function panel(c) {
    const U = root.EdUI, h = U.h; let len = 0.25, times = 3;
    const pick = (name, values, cur, set, unit) => h('div', { class: 'chips', 'data-pick': name }, values.map((v) => h('button', { class: 'chip' + (v === cur ? ' on' : ''), 'data-v': v, onclick: (e) => { set(v); e.target.parentNode.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b === e.target)); } }, v + unit)));
    const go = () => { let r; U.edit(() => { r = stutter(U.S.p, c.id, U.S.eng.t, len, times); }); U.toast(r.error || 'Repeated ' + times + ' times'); };
    const out = [h('p', { class: 'mut' }, 'Stutter and repeat: starts at the playhead'), pick('len', [0.1, 0.25, 0.5, 1, 2], len, (v) => { len = v; }, 's'), pick('times', [2, 3, 4, 6], times, (v) => { times = v; }, ' times'),
      h('button', { class: 'btn', id: 'stDo', onclick: go }, 'Stutter')];
    if (c.type === 'video') out.push(h('p', { class: 'mut' }, 'Smooth slow motion: fills in new frames'), h('button', { class: 'btn', id: 'smDo', disabled: why(c) ? true : null, onclick: () => smooth(c.id) }, 'Make it smooth'), h('p', { class: 'mut' }, why(c) || 'Fast or hidden movement can smear.'));
    return out;
  }

  const api = { stutter, flow, apply, why, render, panel, smooth, frameRate };
  root.EdSpeed = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
