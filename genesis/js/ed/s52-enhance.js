/* Step 3.17: Enhance and repair. Each repair is rendered once, on the device, into a new video that replaces the clip's picture
   (the original sound stays on its own track, and Undo brings the original back), so preview and export show the same frames.
   F509 stabilise, F510 reduce noise, F511 remove flicker, F514 frame-rate boost, F515 low-light lift. Maths is in s52-logic.js. */
(function (root) {
  'use strict';
  const M = root.EdModel || require('./model.js'), LG = root.EdEnhanceLogic, MAX = 60;
  const clamp = M.clamp;

  const once = (el, ev) => new Promise((res, rej) => { const timer = setTimeout(() => rej(new Error('The video stopped responding while reading frames.')), 10000); el.addEventListener(ev, () => { clearTimeout(timer); res(); }, { once: true }); });
  const seek = async (v, t) => { if (Math.abs(v.currentTime - t) < 0.0005) return; const done = once(v, 'seeked'); v.currentTime = t; await done; };
  async function encoderFor(w, h, fps) {
    if (!root.VideoEncoder || !root.Mp4Muxer) throw new Error('This browser cannot make video files.');
    for (const [codec, name] of [['avc1.640028', 'avc'], ['avc1.42E028', 'avc'], ['vp09.00.40.08', 'vp9']]) {
      const cfg = { codec, width: w, height: h, bitrate: Math.round(w * h * fps * 0.16), framerate: fps };
      if ((await root.VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, name };
    }
    throw new Error('This device cannot encode video at this size.');
  }
  const why = (c) => (c.type !== 'video' ? 'Pick a video clip.' : (M.hasCurve(c) || c.remap || c.rev) ? 'Turn off the speed curve and reverse first.' : c.dur > MAX ? 'Split the clip: up to ' + MAX + ' seconds at a time.' : '');

  /* open the clip's video: grab frames by output frame number, send finished frames to a new MP4 */
  async function session(blob, c, o) {
    const v = document.createElement('video'), url = URL.createObjectURL(blob); v.muted = true; v.playsInline = true; v.preload = 'auto';
    const ready = once(v, 'loadeddata'); v.src = url; await ready;
    const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k / 2) * 2, h = Math.round(v.videoHeight * k / 2) * 2;
    const srcFps = await root.EdSpeed.frameRate(v), fps = clamp(Math.round(srcFps), 15, 60), n = Math.max(2, Math.round(c.dur * fps));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true });
    /* the middle of the frame's time slot: asking for the exact start can land on the frame before */
    const at = (i) => Math.max(0, Math.min(v.duration - 0.05, (c.in || 0) + ((i + 0.5) / fps) * (c.speed || 1)));
    const S = { v, w, h, fps, n, cv, x, srcFps };
    let tick = 0; S.progress = (part, share, i) => o.onProgress(part + share * (i + 1) / n);
    S.draw = async (i) => { await seek(v, at(i)); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(v, 0, 0, w, h); };
    /* a small picture of frame i, for measuring */
    const sm = document.createElement('canvas'), sx = sm.getContext('2d', { willReadFrequently: true });
    S.small = async (i, fw) => { const fh = Math.max(8, Math.round(fw * h / w)); if (sm.width !== fw) { sm.width = fw; sm.height = fh; } await seek(v, at(i)); sx.drawImage(v, 0, 0, fw, fh); return { d: sx.getImageData(0, 0, fw, fh).data, fw, fh }; };
    S.out = async () => {
      const enc = await encoderFor(w, h, fps), target = new root.Mp4Muxer.ArrayBufferTarget(), mux = new root.Mp4Muxer.Muxer({ target, fastStart: 'in-memory', video: { codec: enc.name, width: w, height: h, frameRate: fps } });
      let err = null; const venc = new root.VideoEncoder({ output: (ch, meta) => mux.addVideoChunk(ch, meta), error: (e) => { err = e; } }); venc.configure(enc.cfg);
      return {
        async push(i) { if (err) throw err; const vf = new root.VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); venc.encode(vf, { keyFrame: i % fps === 0 }); vf.close(); if (venc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 10)); },
        async finish() { await venc.flush(); if (err) throw err; mux.finalize(); return new Blob([target.buffer], { type: 'video/mp4' }); },
        close() { if (venc.state !== 'closed') venc.close(); }
      };
    };
    S.at = at; S.dispose = () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); };
    return S;
  }
  const grey = (img) => { const g = new Uint8Array(img.fw * img.fh), d = img.d; for (let i = 0; i < g.length; i++) g[i] = (77 * d[4 * i] + 150 * d[4 * i + 1] + 29 * d[4 * i + 2]) >> 8; return g; };
  const meanLuma = (img) => { const d = img.d; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; return s * 4 / d.length; };
  const lutApply = (img, lut) => { const d = img.data; for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; } };

  const KINDS = {
    /* F509 */
    async stabilise(S, o) {
      const fw = 160; let prev = null; const steps = [];
      for (let i = 0; i < S.n; i++) {
        if (o.cancelled()) return null; const g = grey(await S.small(i, fw)), fh = Math.max(8, Math.round(fw * S.h / S.w));
        steps.push(prev ? LG.shift(prev, g, fw, fh, 12).map((q) => q * S.w / fw) : [0, 0]); prev = g; S.progress(0, 0.4, i);
      }
      const fit = LG.fitZoom(LG.corrections(steps, S.fps * (o.level === 'high' ? 1.0 : 0.4)), S.w, S.h, 1.25), enc = await S.out();
      try {
        for (let i = 0; i < S.n; i++) {
          if (o.cancelled()) return null; await seek(S.v, S.at(i));
          S.x.setTransform(fit.zoom, 0, 0, fit.zoom, S.w / 2 * (1 - fit.zoom) + fit.corr[i][0], S.h / 2 * (1 - fit.zoom) + fit.corr[i][1]); S.x.drawImage(S.v, 0, 0, S.w, S.h);
          await enc.push(i); S.progress(0.4, 0.6, i);
        }
        return { blob: await enc.finish(), note: 'Zoomed in ' + Math.round((fit.zoom - 1) * 100) + '% to hide the edges' };
      } finally { enc.close(); }
    },
    /* F510 */
    async denoise(S, o) { return cleanup(S, o, { sigma: o.level === 'high' ? 16 : 10 }); },
    /* F511 */
    async deflicker(S, o) {
      const luma = []; for (let i = 0; i < S.n; i++) { if (o.cancelled()) return null; luma.push(meanLuma(await S.small(i, 64))); S.progress(0, 0.4, i); }
      const gains = LG.flickerGains(luma, Math.max(2, Math.round(S.fps * 0.4))), lut = gains.map((g) => { const t = new Uint8ClampedArray(256); for (let j = 0; j < 256; j++) t[j] = j * g; return t; });
      return cleanup(S, o, { luts: lut, base: 0.4 });
    },
    /* F515 */
    async lowlight(S, o) {
      const luma = []; for (let i = 0; i < S.n; i++) { if (o.cancelled()) return null; luma.push(meanLuma(await S.small(i, 64))); S.progress(0, 0.4, i); }
      const gm = LG.gaussian(luma.map((m) => LG.gammaFor(m, 118)), Math.max(1, S.fps * 0.5));
      return cleanup(S, o, { luts: gm.map((g) => LG.liftCurve(clamp(g, 0.4, 1))), sigma: 14, base: 0.4, note: 'Brightened by about ' + Math.round(100 * (1 - Math.min(...gm))) + '% in the darkest moments' });
    }
  };
  /* the shared frame loop: curve for this frame (optional), then noise reduction (optional), then encode */
  async function cleanup(S, o, p) {
    const enc = await S.out(), W = S.w, H = S.h; let prev = null, cur = new Uint8ClampedArray(W * H * 4);
    try {
      for (let i = 0; i < S.n; i++) {
        if (o.cancelled()) return null; await S.draw(i); const img = S.x.getImageData(0, 0, W, H);
        if (p.luts) lutApply(img, p.luts[i]);
        if (p.sigma) { LG.denoise(img.data, prev, cur, W, H, p.sigma); img.data.set(cur); prev = prev || new Uint8ClampedArray(W * H * 4); prev.set(cur); }
        S.x.putImageData(img, 0, 0); await enc.push(i); S.progress(p.base || 0, 1 - (p.base || 0), i);
      }
      return { blob: await enc.finish(), note: p.note || '' };
    } finally { enc.close(); }
  }

  async function bake(kind, blob, c, o) {
    if (kind === 'boost') {
      const probe = document.createElement('video'), u = URL.createObjectURL(blob); probe.muted = true; probe.preload = 'auto'; const ld = once(probe, 'loadeddata'); probe.src = u; await ld;
      const f = await root.EdSpeed.frameRate(probe); probe.removeAttribute('src'); probe.load(); URL.revokeObjectURL(u);
      if (f >= 45) throw new Error('This clip is already ' + Math.round(f) + ' frames a second.');
      const out = await root.EdSpeed.render(blob, { in: c.in || 0, speed: c.speed || 1, dur: c.dur }, { fps: 60, onProgress: o.onProgress, cancelled: o.cancelled });
      return out && { blob: out, note: 'Now 60 frames a second' };
    }
    const S = await session(blob, c, o);
    try { return await KINDS[kind](S, Object.assign({ c }, o)); } finally { S.dispose(); }
  }

  const LABEL = { stabilise: 'Stabilising', denoise: 'Reducing noise', deflicker: 'Removing flicker', lowlight: 'Lifting the light', boost: 'Smoothing to 60 fps' };
  const TAG = { stabilise: 'steady', denoise: 'clean', deflicker: 'even', lowlight: 'lifted', boost: '60fps' };
  async function run(id, kind, level) {
    const U = root.EdUI, S = U.S, f = M.findClip(S.p, id); if (!f || f.tr.locked) return;
    const c = M.clone(f.c), no = why(c); if (no) { U.toast(no); return; }
    let stop = false; const bar = U.h('progress', { max: 1, value: 0, style: 'width:100%' });
    const m = U.modal([U.h('h3', null, LABEL[kind] + '…'), bar, U.h('p', { class: 'mut' }, 'Keep this screen open.'), U.h('div', { class: 'mbtns' }, U.h('button', { class: 'btn', id: 'enStop', onclick: () => { stop = true; } }, 'Cancel'))], { lock: true });
    try {
      S.eng.pause();
      const src = S.blobs[c.assetId] || (await (await fetch(S.eng.assets[c.assetId].url)).blob());
      const r = await bake(kind, src, c, { level, onProgress: (x) => { bar.value = x; }, cancelled: () => stop });
      if (!r) return;
      const out = r.blob, name = (S.p.assets[c.assetId].name || 'Clip').replace(/ \((steady|clean|even|lifted|60fps)\)$/, '') + ' (' + TAG[kind] + ')', info = await U.Store.probe(out, name + '.mp4'), aid = M.uid('a');
      await U.Store.putMedia(aid, out, { name }); S.blobs[aid] = out;
      S.eng.addAsset(aid, { url: info.url, kind: 'video', dur: info.dur, w: info.w, h: info.h });
      S.p.assets[aid] = { id: aid, kind: 'video', name, dur: info.dur, w: info.w, h: info.h };
      U.edit(() => root.EdSpeed.apply(S.p, id, aid)); U.toast((r.note ? r.note + '. ' : '') + 'Undo brings back the original');
    } catch (e) { U.toast(e.message || 'That did not work'); } finally { m.close(); }
  }
  function panel(c) {
    const U = root.EdUI, h = U.h, no = why(c);
    const b = (label, kind, level, key) => h('button', { class: 'chip', 'data-k': key, disabled: no ? true : null, onclick: () => run(c.id, kind, level) }, label);
    return h('div', { 'data-lib': 'enhance' }, h('small', null, 'ENHANCE · repairs the clip'),
      h('div', { class: 'chips' }, b('Stabilise', 'stabilise', 'low', 'stab'), b('Stabilise more', 'stabilise', 'high', 'stab2'), b('Reduce noise', 'denoise', 'low', 'noise'), b('Reduce more', 'denoise', 'high', 'noise2'),
        b('Remove flicker', 'deflicker', '', 'flicker'), b('Low-light lift', 'lowlight', '', 'low'), b('60 fps', 'boost', '', 'boost')),
      h('p', { class: 'mut' }, no || 'Makes a new copy of the picture. Takes about as long as the clip.'));
  }

  const api = { why, bake, run, panel, KINDS };
  root.EdEnhance = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
