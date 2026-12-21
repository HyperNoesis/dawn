/* B26 (browser half): run the Studio-grade cutout on the GPU service, turn the answer into (1) the normal preview matte and (2) a kept full-size alpha video that Export reads frame by frame.
   Logic and the service client: s130-gpu-cutout-logic.js. The panel button is in panels.js (Cutout & key). */
(function (root) {
  'use strict';
  const L = root.EdGpuCutoutLogic, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const KEY = (id) => 'mtg:' + id + ':1';
  /* The address and password can be typed in on this device (kept only here), so they never have to go into the public config file. */
  const STORE = 'genesis.gpu';
  const saved = () => { try { return JSON.parse(root.localStorage.getItem(STORE) || 'null'); } catch (_) { return null; } };
  const settings = () => L.settings(saved()) || L.settings(root.VS && root.VS.config);
  /* Empty address disconnects. Returns false for an address that is not https (plain http is allowed for this computer only). */
  function connect(url, token) {
    url = String(url || '').trim(); if (url && !/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:|\/|$))/i.test(url)) return false;
    try { if (url) root.localStorage.setItem(STORE, JSON.stringify({ renderRelayUrl: url, renderRelayToken: String(token || '').trim() })); else root.localStorage.removeItem(STORE); } catch (_) { return false; }
    return true;
  }
  const available = () => !!settings();

  function openVideo(blob) {
    const url = URL.createObjectURL(blob), v = root.document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none'; root.document.body.appendChild(v);
    const close = () => { try { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } catch (_) { /* ignore */ } URL.revokeObjectURL(url); };
    return new Promise((res, rej) => { v.onloadeddata = () => res({ v, close }); v.onerror = () => { close(); rej(new Error('The GPU result could not be read.')); }; setTimeout(() => { close(); rej(new Error('The GPU result took too long to open.')); }, 20000); });
  }
  /* Seek and wait for the picture. A decoder that is busy with an export sometimes swallows a seek, so a seek that does not land is retried from a nudged time before giving up. */
  async function seek(v, t) {
    if (v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - t) < 1e-4) return;   /* already on this frame: some decoders send no event for that */
    for (let k = 0; k < 4; k++) {
      const ok = await new Promise((res) => {
        let done = false; const fin = (r) => { if (done) return; done = true; clearTimeout(to); v.removeEventListener('seeked', h); res(r); }, h = () => fin(true), to = setTimeout(() => fin(false), k ? 2500 : 3000);
        v.addEventListener('seeked', h); if (k) { try { v.currentTime = Math.max(0, t - 0.25); } catch (_) { /* ignore */ } setTimeout(() => { try { v.currentTime = t; } catch (_) { /* ignore */ } }, 30); } else v.currentTime = t;
      });
      if (ok) { const shown = v.requestVideoFrameCallback ? new Promise((r) => v.requestVideoFrameCallback(() => r())) : null; if (shown) await Promise.race([shown, L.sleep(120)]); return; }
    }
    throw new Error('The GPU result stopped responding.');
  }

  /* A video that can be read at any time. A decoder that stops answering is thrown away and a new one is opened on the same file; used by both the preview bake and Export. */
  async function openReader(blob) {
    let cur = await openVideo(blob);
    return {
      get v() { return cur.v; },
      async seek(t) {
        for (let n = 0; ; n++) {
          try { await seek(cur.v, t); return; } catch (e) {
            if (n >= 2) throw e;
            if (root.console) root.console.warn('GPU cutout: reopening the decoder at ' + t.toFixed(2) + ' s');
            cur.close(); cur = await openVideo(blob);
          }
        }
      },
      close: () => cur.close()
    };
  }

  /* Send the clip, wait, read the alpha video into a preview record. opts: { assetId, url, duration, signal, onStatus(text), onProgress(0..1) } */
  async function bake(opts) {
    const C = root.EdCutout, set = settings(); if (!set) throw new Error('The GPU service is not set up in this build.');
    const cl = L.client((u, i) => root.fetch(u, i), set), say = (k) => opts.onStatus && opts.onStatus(L.STATUS_TEXT[k] || k);
    const blob = await (await root.fetch(opts.url)).blob(); let limits = null; try { limits = await cl.health(opts.signal); } catch (e) { if (e && e.cancelled) throw e; }
    const pc = L.precheck({ bytes: blob.size, duration: opts.duration }, limits); if (!pc.ok) throw new Error(pc.reason);
    const alpha = await cl.run(blob, { signal: opts.signal, onStatus: say, maxSize: 1080 });
    say('reading'); const rd = await openReader(alpha);
    try {
      const vw = rd.v.videoWidth, vh = rd.v.videoHeight, dur = rd.v.duration || opts.duration || 0; if (!vw || !vh || !dur) throw new Error('The GPU result is empty.');
      const fps = 24, step = 1 / fps, k = Math.min(1, 640 / Math.max(vw, vh)), w = Math.max(2, Math.round(vw * k)), h = Math.max(2, Math.round(vh * k));
      const cv = root.document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true }), frames = [], n = Math.max(1, Math.ceil(dur / step));
      for (let i = 0; i < n; i++) {
        if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('Cancelled'), { cancelled: true });
        await rd.seek(Math.min(i * step, Math.max(0, dur - 0.001))); x.drawImage(rd.v, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let q = 0; q < a.length; q++) a[q] = d[q * 4];   /* grey video: red = alpha */
        frames.push({ t: rd.v.currentTime, z: C.rleEncode(a) }); if (opts.onProgress) opts.onProgress(clamp((i + 1) / n, 0, 1)); if (!(i & 7)) await L.sleep(0);
      }
      const rec = { w, h, frames, from: 0, to: dur, q: 3, fps, gpu: true };
      if (root.EdStore && root.EdStore.cachePut) await root.EdStore.cachePut(KEY(opts.assetId), { blob: alpha, bytes: alpha.size });
      C.put(opts.assetId, rec); await C.persist(opts.assetId); return rec;
    } finally { rd.close(); }
  }

  /* Export: a frame-exact reader of the kept alpha video. before(srcTime) seeks; canvas() has the matte in its alpha channel at the video's own size. Returns null when the file is gone. */
  async function openMatte(assetId) {
    const hit = root.EdStore && root.EdStore.cacheGet ? await root.EdStore.cacheGet(KEY(assetId)) : null; if (!hit || !hit.blob) return null;
    const rd = await openReader(hit.blob), w = rd.v.videoWidth, h = rd.v.videoHeight, close = () => rd.close(), cv = root.document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true });
    let at = -1;
    return {
      async before(t) { t = clamp(t, 0, Math.max(0, (rd.v.duration || 0) - 0.001)); if (Math.abs(t - at) < 1e-4) return; await rd.seek(t); at = t; x.drawImage(rd.v, 0, 0, w, h); const im = x.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; } x.putImageData(im, 0, 0); },
      canvas: () => cv, close
    };
  }
  const drop = (assetId) => { if (root.EdStore && root.EdStore.cacheDel) root.EdStore.cacheDel(KEY(assetId)); };
  root.EdGpuCutout = { available, bake, openMatte, drop, settings, connect };
  if (typeof module !== 'undefined') module.exports = root.EdGpuCutout;
})(typeof window !== 'undefined' ? window : globalThis);
