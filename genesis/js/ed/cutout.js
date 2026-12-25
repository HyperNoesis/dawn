/* Genesis Editor Pro: chroma key + Cutout (AI background removal).
   Chroma key is a per-pixel colour key (pure functions are unit tested). Cutout records an alpha matte per clip from a matting provider
   (the same contract the Studio uses: provider.segment(video) -> { segmentationMask } whose ALPHA channel is the matte) while the clip's source plays,
   then the compositor multiplies each frame by the matte nearest in time. Mattes are small (<= 256 px) and cached in IndexedDB. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hex2rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0x1fd04a; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const cbcr = (r, g, b) => [-0.1687 * r - 0.3313 * g + 0.5 * b, 0.5 * r - 0.4187 * g - 0.0813 * b];
  const smooth = (e0, e1, v) => { const t = clamp((v - e0) / Math.max(1e-6, e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

  /* Key `data` (RGBA Uint8ClampedArray) in place. ck = { color, tol 0..1, soft 0..1, spill 0..1 }. Returns data. */
  function keyPixels(data, ck) {
    const kc = hex2rgb(ck.color), kk = cbcr(kc[0], kc[1], kc[2]), t0 = clamp(ck.tol, 0, 1) * 0.5, t1 = t0 + Math.max(0.005, clamp(ck.soft, 0, 1) * 0.5), sp = clamp(ck.spill == null ? 0.5 : ck.spill, 0, 1);
    const dom = kc[0] >= kc[1] && kc[0] >= kc[2] ? 0 : kc[1] >= kc[2] ? 1 : 2;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], c = cbcr(r, g, b), d = Math.hypot(c[0] - kk[0], c[1] - kk[1]) / 255, a = smooth(t0, t1, d);
      if (a > 0 && sp > 0) { /* despill: pull the key colour's dominant channel down towards the other two */
        const px = [r, g, b], lim = (px[(dom + 1) % 3] + px[(dom + 2) % 3]) / 2; if (px[dom] > lim) { px[dom] += (lim - px[dom]) * sp; data[i] = px[0]; data[i + 1] = px[1]; data[i + 2] = px[2]; }
      }
      data[i + 3] = Math.round(data[i + 3] * a);
    }
    return data;
  }
  function applyKey(x, w, h, ck) { let im; try { im = x.getImageData(0, 0, w, h); } catch (_) { return; } keyPixels(im.data, ck); x.putImageData(im, 0, 0); }

  /* ---------------- matte store ---------------- */
  const mem = new Map(), loading = new Map(); let onLoad = null;
  const keyOf = (id) => 'mt:' + id + ':1';
  function put(assetId, rec) { mem.set(assetId, rec); }
  function get(assetId) { return mem.get(assetId) || null; }
  /* Make sure a stored matte is in memory; resolves true when one exists. Engines call this and refresh when it resolves. */
  function ensure(assetId) {
    if (mem.has(assetId)) return Promise.resolve(true);
    if (!root.EdStore || !root.EdStore.cacheGet) return Promise.resolve(false);
    if (!loading.has(assetId)) loading.set(assetId, root.EdStore.cacheGet(keyOf(assetId)).then((r) => { loading.delete(assetId); if (r && r.frames && r.frames.length) { mem.set(assetId, r); if (onLoad) onLoad(assetId); return true; } return false; }).catch(() => { loading.delete(assetId); return false; }));
    return loading.get(assetId);
  }
  function persist(assetId) { const r = mem.get(assetId); if (r && root.EdStore && root.EdStore.cachePut) return root.EdStore.cachePut(keyOf(assetId), r); }
  function drop(assetId) { mem.delete(assetId); if (root.EdStore && root.EdStore.cacheDel) root.EdStore.cacheDel(keyOf(assetId)); }
  function nearest(frames, t) {
    let lo = 0, hi = frames.length - 1; if (hi < 0) return null;
    while (lo < hi) { const m = (lo + hi) >> 1; if (frames[m].t < t) lo = m + 1; else hi = m; }
    let b = frames[lo]; if (lo > 0 && Math.abs(frames[lo - 1].t - t) <= Math.abs(b.t - t)) b = frames[lo - 1]; return b;
  }
  /* The matte frame closest to source time ts, or null when none is within `tol` seconds. */
  function matteAt(assetId, ts, tol) {
    const r = mem.get(assetId); if (!r) return null; const f = nearest(r.frames, ts); return f && Math.abs(f.t - ts) <= (tol || 0.3) ? { rec: r, f } : null;
  }
  const cvs = new WeakMap();
  /* alpha canvas (w x h) for a matte frame */
  function matteCanvas(m) {
    let c = cvs.get(m.rec); if (!c) { const cv = root.document.createElement('canvas'); cv.width = m.rec.w; cv.height = m.rec.h; c = { cv, x: cv.getContext('2d'), last: null, im: null }; cvs.set(m.rec, c); }
    if (c.last !== m.f) { if (!c.im) c.im = c.x.createImageData(m.rec.w, m.rec.h); const d = c.im.data, a = m.f.a || rleDecode(m.f.z, m.rec.w * m.rec.h); for (let i = 0, j = 3; i < a.length; i++, j += 4) { d[j - 3] = 0; d[j - 2] = 0; d[j - 1] = 0; d[j] = a[i]; } c.x.putImageData(c.im, 0, 0); c.last = m.f; }
    return c.cv;
  }
  /* Convert a provider's mask canvas/bitmap into a small alpha array. */
  function alphaOf(mask, maxSide) {
    const sw = mask.videoWidth || mask.width, sh = mask.videoHeight || mask.height, k = Math.min(1, maxSide / Math.max(sw, sh)), w = Math.max(2, Math.round(sw * k)), h = Math.max(2, Math.round(sh * k));
    const cv = root.document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(mask, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; return { w, h, a };
  }

  /* ---------------- compact matte frames ---------------- */
  /* Mattes are flat 0/255 almost everywhere, so run-length coding (count 1..255, value) shrinks a frame about 20x. */
  function rleEncode(a) {
    const out = []; let i = 0; const n = a.length;
    while (i < n) { const v = a[i]; let j = i + 1; while (j < n && a[j] === v && j - i < 255) j++; out.push(j - i, v); i = j; }
    return Uint8Array.from(out);
  }
  function rleDecode(z, n) {
    const a = new Uint8Array(n); let p = 0;
    for (let i = 0; i + 1 < z.length && p < n; i += 2) { const c = z[i], v = z[i + 1]; if (v) a.fill(v, p, Math.min(n, p + c)); p += c; }
    return a;
  }
  /* Calms edge flicker between baked frames: a pixel that moved only a little since the previous frame is pulled halfway back to it.
     Pixels that changed a lot (real motion) are left alone, so nothing trails. Edits `cur` in place; `prev` must be the previous result. */
  function stabilize(prev, cur, thr, wPrev) {
    thr = thr == null ? 38 : thr; wPrev = wPrev == null ? 0.5 : wPrev;
    for (let i = 0; i < cur.length; i++) { const d = prev[i] - cur[i]; if (d !== 0 && d <= thr && d >= -thr) cur[i] = Math.round(cur[i] + d * wPrev); }
    return cur;
  }
  /* quality -> { tier, maxSide, fps }. `auto` uses the same model tier as export, so the preview matches the exported file. */
  function bakePlan(quality, deviceTier, B) {
    const q = quality === 'fast' || quality === 'best' ? quality : 'auto';
    const plan = B.qualityPlan(q, deviceTier);
    return { tier: plan.export, maxSide: q === 'best' ? 768 : 640, fps: q === 'fast' ? 12 : q === 'best' ? 30 : 20, quality: q };
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /* Seek to t and wait until that exact picture is on screen. */
  async function seekFrame(v, t) {
    const shown = v.requestVideoFrameCallback ? new Promise((r) => v.requestVideoFrameCallback(() => r())) : null;
    await new Promise((res, rej) => { const to = setTimeout(() => rej(new Error('The video stopped responding while cutting out.')), 8000); v.onseeked = () => { clearTimeout(to); res(); }; v.currentTime = t; });
    if (shown) await Promise.race([shown, sleep(120)]);
  }

  /* Frame-exact bake: the same Longpipe engine that Export and the Direct page use (js/providers/matte-bake.js), one picture at a time.
     No real-time playback, so no dropped frames and no timing guesses: every stored matte belongs to exactly the time it is stored under. */
  async function bake(opts) {
    const B = root.VS && root.VS.MatteBake; if (!B) throw new Error('The cutout engine is not loaded in this build.');
    const plan = bakePlan(opts.quality, B.deviceTier(), B), tier = opts.tier || plan.tier, maxSide = opts.maxSide || plan.maxSide, fps = opts.fps || plan.fps, step = 1 / fps;
    const v = root.document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = opts.url; v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    root.document.body.appendChild(v);
    let m = null;
    try {
      await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('Could not open the video.')); setTimeout(() => rej(new Error('The video took too long to open.')), 15000); });
      const vw = v.videoWidth, vh = v.videoHeight; if (!vw || !vh) throw new Error('Cannot read the size of this video.');
      const from = Math.max(0, opts.from || 0), to = Math.min(opts.to == null ? v.duration : opts.to, v.duration || opts.to), frames = [], rec = { w: 0, h: 0, frames, from, to, q: 2, tier, fps };
      m = await B.open({ width: vw, height: vh, tier });
      const sc = Math.min(1, maxSide / Math.max(vw, vh)), w = Math.max(2, Math.round(vw * sc)), h = Math.max(2, Math.round(vh * sc)); rec.w = w; rec.h = h;
      const cv = root.document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true });
      const n = Math.max(1, Math.ceil((to - from) / step) + 1); let prev = null;
      for (let i = 0; i < n; i++) {
        if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('Cancelled'), { cancelled: true });
        const t = Math.min(from + i * step, Math.max(0, (v.duration || to) - 0.001));
        await seekFrame(v, t);
        const mc = m.matte(v); x.clearRect(0, 0, w, h); x.drawImage(mc, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let k = 0; k < a.length; k++) a[k] = d[k * 4 + 3];
        if (prev) stabilize(prev, a); prev = a;
        frames.push({ t: v.currentTime, z: rleEncode(a) });
        if (opts.onProgress) opts.onProgress(clamp((i + 1) / n, 0, 1));
        if (!(i & 7)) await sleep(0);   /* let the page breathe */
      }
      put(opts.assetId, rec); await persist(opts.assetId); return rec;
    } finally { try { m && m.dispose(); } catch (_) { /* ignore */ } try { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } catch (_) { /* ignore */ } }
  }

  /* Provider: the Studio's Longpipe matting engine, loaded on demand. Errors are thrown, never replaced by another engine. */
  let provP = null;
  function loadProvider() {
    if (provP) return provP;
    provP = (async () => {
      const V = root.VS = root.VS || {};
      if (!V.LongpipeSegmentationProvider) await new Promise((res, rej) => { const s = root.document.createElement('script'); s.src = 'js/providers/longpipe-provider.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the Longpipe matting engine.')); root.document.head.appendChild(s); });
      if (!V.LongpipeSegmentationProvider) throw new Error('The Longpipe matting engine is not available in this build.');
      const p = new V.LongpipeSegmentationProvider(); await p.initialize(); return p;
    })().catch((e) => { provP = null; throw e; });
    return provP;
  }

  /* Record a matte for source range [from, to] of an asset by playing it through the provider.
     opts: { assetId, url, from, to, provider?, onProgress(0..1), signal (AbortSignal), maxSide, step (min seconds between kept frames) } */
  async function run(opts) {
    if (!opts.provider && root.EdNet) await root.EdNet.gate('The cutout model', 'a large file');
    if (!opts.provider) return bake(opts);
    const provider = opts.provider || await loadProvider(), maxSide = opts.maxSide || 256, step = opts.step || 1 / 15;
    const v = root.document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = opts.url; v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    root.document.body.appendChild(v);
    const cleanup = () => { try { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } catch (_) { /* ignore */ } };
    try {
      await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('Could not open the video.')); setTimeout(() => rej(new Error('The video took too long to open.')), 15000); });
      const to = Math.min(opts.to, v.duration || opts.to), frames = [], rec = { w: 0, h: 0, frames, from: opts.from, to };
      await new Promise((r) => { v.onseeked = r; v.currentTime = opts.from; setTimeout(r, 2000); });
      if (provider.initialize) await provider.initialize('quality');
      await v.play(); let lastT = -1;
      while (!v.ended && v.currentTime < to - 0.02) {
        if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('Cancelled'), { cancelled: true });
        const r = await provider.segment(v), lag = (provider.lastLagMs || 0) / 1000, t = Math.max(0, v.currentTime - lag);
        if (t - lastT >= step * 0.9) { const m = alphaOf(r.segmentationMask, maxSide); rec.w = m.w; rec.h = m.h; frames.push({ t, a: m.a }); lastT = t; }
        if (opts.onProgress) opts.onProgress(clamp((v.currentTime - opts.from) / Math.max(0.1, to - opts.from), 0, 1));
      }
      if (!frames.length) throw new Error('The matting engine returned no frames.');
      put(opts.assetId, rec); await persist(opts.assetId); return rec;
    } finally { cleanup(); }
  }

  root.EdCutout = { rleEncode, rleDecode, stabilize, bakePlan, bake, keyPixels, applyKey, hex2rgb, put, get, ensure, persist, drop, matteAt, matteCanvas, alphaOf, run, loadProvider, nearest, set onLoad(f) { onLoad = f; } };
  if (typeof module !== 'undefined') module.exports = root.EdCutout;
})(typeof window !== 'undefined' ? window : globalThis);
