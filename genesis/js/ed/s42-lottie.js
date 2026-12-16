/* Step 2.15 F501: offline Lottie JSON import, bounded validation and deterministic canvas frames. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const MAX_FILE_BYTES = 2 * 1024 * 1024, MAX_LAYERS = 150, MAX_ASSETS = 50;
  const MAX_FRAMES = 1800, MAX_DURATION = 60, MAX_DIMENSION = 4096, MAX_PIXELS = 8 * 1024 * 1024;
  function fail(message) { throw new Error(message); }

  function validateData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) fail('The Lottie file must contain a JSON object');
    const w = Number(data.w), h = Number(data.h), fr = Number(data.fr), ip = Number(data.ip), op = Number(data.op);
    if (!(w > 0 && h > 0 && w <= MAX_DIMENSION && h <= MAX_DIMENSION && w * h <= MAX_PIXELS)) fail('Lottie dimensions are too large or invalid');
    if (!(fr >= 1 && fr <= 60)) fail('Lottie frame rate must be between 1 and 60 fps');
    if (!Number.isFinite(ip) || !Number.isFinite(op) || !(op > ip)) fail('Lottie frame range is invalid');
    const frameCount = op - ip, duration = frameCount / fr;
    if (frameCount > MAX_FRAMES || duration > MAX_DURATION) fail('Lottie animation is too long (maximum 60 seconds)');
    if (!Array.isArray(data.layers)) fail('Lottie animation has no layers');
    if (Array.isArray(data.assets) && data.assets.length > MAX_ASSETS) fail('Lottie animation has too many assets');
    const fonts = data.fonts && Array.isArray(data.fonts.list) ? data.fonts.list : [];
    if (fonts.some((font) => font && typeof font.fPath === 'string' && font.fPath.trim())) fail('External font files are not supported; use shape-based text or outlines');
    let layerCount = 0;
    function inspectLayers(layers, depth) {
      if (depth > 8) fail('Lottie composition nesting is too deep');
      if (!Array.isArray(layers)) fail('Invalid nested Lottie composition');
      layerCount += layers.length; if (layerCount > MAX_LAYERS) fail('Lottie animation has too many layers');
      layers.forEach((layer) => {
        if (!layer || typeof layer !== 'object') fail('Lottie layer data is invalid');
        if (Number(layer.ty) === 13) fail('3D camera layers are not supported');
        if (Number(layer.ty) === 6 || Number(layer.ty) === 15) fail('Audio and footage layers are not supported in stickers');
      });
    }
    inspectLayers(data.layers, 0);
    (Array.isArray(data.assets) ? data.assets : []).forEach((asset) => {
      if (!asset || typeof asset !== 'object') fail('Lottie asset data is invalid');
      if (Array.isArray(asset.layers)) { inspectLayers(asset.layers, 1); return; }
      const u = String(asset.u || '').trim(), p = String(asset.p || '').trim();
      if (u) fail('External image folders are not supported; embed images in the Lottie JSON');
      if (p && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(p)) fail('External image files are not supported; embed images in the Lottie JSON');
    });
    return { w, h, fr, ip, op, duration, frameCount };
  }

  function frameNumber(entry, localTime) {
    const info = entry && entry.info;
    if (!info) fail('Lottie animation is not ready');
    const t = clamp(Number(localTime) || 0, 0, Math.max(0, info.duration - 0.001));
    return clamp(info.ip + t * info.fr, info.ip, info.op - 0.001);
  }
  function renderFrame(entry, localTime) {
    if (!entry || !entry.animation || typeof entry.animation.goToAndStop !== 'function') fail('Lottie animation is not ready');
    entry.animation.goToAndStop(frameNumber(entry, localTime), true);
    return entry.canvas;
  }
  function release(entry) {
    if (!entry) return false;
    try { if (entry.animation && typeof entry.animation.destroy === 'function') entry.animation.destroy(); } catch (_) { /* best effort */ }
    entry.animation = null;
    if (entry.canvas) { entry.canvas.width = 0; entry.canvas.height = 0; }
    return true;
  }
  function releaseEngine(engine) {
    if (!engine || !engine.assets) return 0;
    let n = 0;
    Object.keys(engine.assets).forEach((id) => { const a = engine.assets[id]; if (a && a.lottie) { release(a.lottie); delete a.lottie; n++; } });
    return n;
  }

  async function prepareData(data) {
    const info = validateData(data), lottie = root.lottie || root.bodymovin;
    if (!lottie || typeof lottie.loadAnimation !== 'function') fail('The local Lottie player did not load');
    const doc = root.document;
    if (!doc || typeof doc.createElement !== 'function') fail('Canvas rendering is not available in this browser');
    const canvas = doc.createElement('canvas'); canvas.width = info.w; canvas.height = info.h;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) fail('A 2D canvas context is unavailable');
    let animation = null;
    try {
      const animationData = JSON.parse(JSON.stringify(data));
      animation = lottie.loadAnimation({
        renderer: 'canvas', loop: false, autoplay: false, animationData,
        rendererSettings: { context, clearCanvas: true, progressiveLoad: false, preserveAspectRatio: 'xMidYMid meet', dpr: 1, runExpressions: false }
      });
      await new Promise((resolve, reject) => {
        let settled = false;
        const finish = (err) => { if (settled) return; settled = true; clearTimeout(timer);
          if (animation.removeEventListener) { animation.removeEventListener('DOMLoaded', ready); animation.removeEventListener('data_failed', failed); }
          if (err) reject(err); else resolve();
        };
        const ready = () => finish();
        const failed = () => finish(new Error('The Lottie player could not decode this animation'));
        const timer = setTimeout(() => finish(new Error('Lottie preparation timed out')), 12000);
        animation.addEventListener('DOMLoaded', ready); animation.addEventListener('data_failed', failed);
        if (animation.isLoaded) Promise.resolve().then(ready);
      });
      if (typeof animation.setSubframe === 'function') animation.setSubframe(true);
      animation.goToAndStop(info.ip, true);
      return { info, canvas, animation };
    } catch (err) {
      release({ animation, canvas });
      throw err;
    }
  }
  async function prepareBlob(blob) {
    if (!blob || typeof blob.text !== 'function') fail('Choose a Lottie JSON file');
    if (blob.size > MAX_FILE_BYTES) fail('Lottie JSON is too large (maximum 2 MB)');
    let data;
    try { data = JSON.parse(await blob.text()); } catch (_) { fail('The selected file is not valid JSON'); }
    return prepareData(data);
  }

  const API = { validateData, frameNumber, renderFrame, release, releaseEngine, prepareData, prepareBlob, limits: { maxFileBytes: MAX_FILE_BYTES, maxDuration: MAX_DURATION, maxLayers: MAX_LAYERS } };
  root.EdLottie = API;
  if (typeof module !== 'undefined') module.exports = API;

  const U = root.EdUI, doc = root.document, M = root.EdModel;
  if (!doc || !U || !M || !U.PANELS || !U.PANELS.sticker || !root.EdEngine) return;
  const panel = U.PANELS.sticker, originalBuild = panel.build;
  if (panel.__s42LottieInstalled || typeof originalBuild !== 'function') return;
  panel.__s42LottieInstalled = true;

  async function importFile(file, button) {
    if (!file) return;
    const done = U.busy('Preparing Lottie…'); let entry = null, id = null, stored = false;
    try {
      entry = await prepareBlob(file);
      const S = U.S, Store = U.Store;
      id = M.uid('a');
      await Store.putMedia(id, file, { name: file.name || 'Animation.json', kind: 'lottie' }); stored = true;
      S.blobs[id] = file;
      S.eng.addAsset(id, { kind: 'lottie', lottie: entry, dur: entry.info.duration, w: entry.info.w, h: entry.info.h });
      S.p.assets[id] = { id, kind: 'lottie', name: file.name || 'Lottie animation', dur: entry.info.duration, w: entry.info.w, h: entry.info.h };
      const c = M.stickerClip(S.eng.t, ''); c.assetId = id; c.lottie = true; c.dur = entry.info.duration;
      c.tf.x = 0; c.tf.y = 0; c.tf.s = 1;
      U.edit(() => { M.addClip(S.p, c); S.sel = c.id; });
      entry = null;
      U.toast('Lottie animation added to the timeline');
    } catch (err) {
      if (entry) release(entry);
      if (stored && id) { try { await U.Store.delMedia(id); } catch (_) { /* best effort */ } }
      U.toast(err && err.message ? err.message : 'Could not import that Lottie animation');
    } finally { done(); if (button) { button.disabled = false; button.textContent = 'Import Lottie JSON'; } }
  }

  panel.build = function (body) {
    const result = originalBuild.apply(this, arguments);
    if (body.querySelector('[data-act="lottie-panel"]')) return result;
    const input = U.h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-act': 'lottie-file', 'aria-label': 'Choose Lottie JSON file' });
    const button = U.h('button', { class: 'btn', 'data-act': 'lottie-import', onclick: () => input.click() }, 'Import Lottie JSON');
    input.addEventListener('change', () => { const file = input.files && input.files[0]; if (!file) return; button.disabled = true; button.textContent = 'Preparing…'; importFile(file, button); input.value = ''; });
    const box = U.h('div', { class: 's42-lottie-panel', 'data-act': 'lottie-panel' },
      U.h('b', null, 'Lottie animation'), button, input,
      U.h('p', { class: 'mut small' }, 'Offline import · JSON only · max 2 MB · self-contained images only · max 60 seconds. External fonts, linked images, audio and 3D cameras are not supported.'));
    if (!doc.getElementById('s42-lottie-style')) {
      const style = doc.createElement('style'); style.id = 's42-lottie-style';
      style.textContent = '.s42-lottie-panel{display:flex;flex-direction:column;gap:8px;padding:12px 0;border-top:1px solid var(--wb-line,rgba(255,255,255,.12));margin-top:10px}.s42-lottie-panel .btn{min-height:44px}';
      doc.head.append(style);
    }
    body.append(box); return result;
  };

  const proto = root.EdEngine.prototype, originalSticker = proto._sticker;
  if (!proto.__s42LottieRender && typeof originalSticker === 'function') {
    proto.__s42LottieRender = true;
    proto._sticker = function (c, t) {
      if (!c || !c.lottie) return originalSticker.apply(this, arguments);
      const asset = this.assets[c.assetId], entry = asset && asset.lottie;
      if (!entry) return;
      let frame;
      try { frame = renderFrame(entry, t - c.start); } catch (_) { return; }
      if (!frame || !frame.width || !frame.height) return;
      const x = this.x, w = this.w, h = this.h, lt = t - c.start, an = this._anim(c, lt);
      const px = M.propAt(c, 'x', lt), py = M.propAt(c, 'y', lt), ps = M.propAt(c, 's', lt) * an.s;
      const pr = M.propAt(c, 'r', lt), po = M.propAt(c, 'o', lt) * an.a;
      const fit = Math.min(w * 0.62 / frame.width, h * 0.48 / frame.height), dw = frame.width * fit, dh = frame.height * fit;
      const cx = w / 2 + px * w + an.dx * w, cy = h / 2 + py * h + an.dy * h;
      x.save(); x.translate(cx, cy); x.rotate((pr + an.rot) * Math.PI / 180); x.scale(ps, ps); x.globalAlpha = clamp(po, 0, 1);
      x.drawImage(frame, -dw / 2, -dh / 2, dw, dh); x.restore();
      this.boxes[c.id] = { cx, cy, w: Math.max(24, dw * ps), h: Math.max(24, dh * ps), r: pr + an.rot };
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
