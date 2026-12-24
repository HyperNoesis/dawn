/* F513 (photos): 2x upscale on this device with the ESRGAN-slim model (MIT, vendor/esrgan-slim) on TensorFlow.js. Nothing is uploaded.
   The photo is worked through in small overlapping squares so a phone does not run out of memory. */
(function (root) {
  'use strict';
  const U = root.EdUI; if (!U || !U.hooks || !U.PANELS) return;
  const S = U.S, h = U.h, toast = U.toast, MAX = 1280, TILE = 64, PAD = 6; let model = null, busy = false;
  async function load() {
    if (!root.tf) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/tfjs/tf.min.js'; s.onload = ok; s.onerror = () => no(new Error('The upscaler could not load')); document.body.append(s); });
    return model || (model = await root.tf.loadLayersModel('vendor/esrgan-slim/x2/model.json'));
  }
  async function upscale(img, onStep) {
    const m = await load(), tf = root.tf, W = img.naturalWidth, H = img.naturalHeight;
    const src = document.createElement('canvas'); src.width = W; src.height = H; src.getContext('2d').drawImage(img, 0, 0);
    const out = document.createElement('canvas'); out.width = W * 2; out.height = H * 2; const ox = out.getContext('2d'), sx = src.getContext('2d');
    for (let y = 0; y < H; y += TILE) for (let x = 0; x < W; x += TILE) {
      const x0 = Math.max(0, x - PAD), y0 = Math.max(0, y - PAD), w = Math.min(W, x + TILE + PAD) - x0, ht = Math.min(H, y + TILE + PAD) - y0;
      const t = tf.tidy(() => m.predict(tf.browser.fromPixels(sx.getImageData(x0, y0, w, ht)).toFloat().div(255).expandDims(0)).squeeze().clipByValue(0, 1));
      const c = document.createElement('canvas'); c.width = w * 2; c.height = ht * 2; await tf.browser.toPixels(t, c); t.dispose();
      const cw = Math.min(TILE, W - x) * 2, ch = Math.min(TILE, H - y) * 2; ox.drawImage(c, (x - x0) * 2, (y - y0) * 2, cw, ch, x * 2, y * 2, cw, ch);
      if (onStep) onStep(Math.min(1, (y * W + (x + TILE) * Math.min(TILE, H - y)) / (W * H))); await tf.nextFrame();
    }
    return out;
  }
  async function run(c, label) {
    const a = S.eng.assets[c.assetId], img = a && a.img; if (!img || !img.naturalWidth) { toast('The photo is not ready yet'); return; }
    if (Math.max(img.naturalWidth, img.naturalHeight) > MAX) { toast('This photo is already large. Upscale works up to ' + MAX + ' pixels.'); return; }
    busy = true;
    try {
      const cv = await upscale(img, (p) => { label.textContent = 'Upscaling\u2026 ' + Math.round(p * 100) + '%'; });
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      await U.importBlobs([{ blob, name: 'upscaled-2x.png' }]); toast('Upscaled copy added. The original is unchanged.');
    } catch (e) { toast(e.message || 'Could not upscale'); } finally { busy = false; label.textContent = 'Upscale 2x'; }
  }
  async function sharpen(c, sigma, button) {
    const a = S.eng.assets[c.assetId], img = a && a.img; if (!img || !img.naturalWidth) { toast('The photo is not ready yet'); return; }
    if (Math.max(img.naturalWidth, img.naturalHeight) > MAX * 2) { toast('This photo is too large to deblur on this device.'); return; }
    busy = true; const name = button.textContent; button.textContent = 'Deblurring\u2026';
    try {
      await new Promise((r) => setTimeout(r, 30));
      const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height);
      root.EdDeblur.deblur(d.data, cv.width, cv.height, sigma, 12); x.putImageData(d, 0, 0);
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      await U.importBlobs([{ blob, name: 'deblurred.png' }]); toast('Deblurred copy added. The original is unchanged.');
    } catch (e) { toast(e.message || 'Could not deblur'); } finally { busy = false; button.textContent = name; }
  }
  U.hooks.clipActions.push((c, out) => { if (c.type === 'image') out.push(['upscale', 'Sharpen', 'sparkles']); });
  U.PANELS.upscale = {
    title: 'Upscale and deblur', needsSel: true,
    build(body) {
      const f = U.selClip(); if (!f || f.c.type !== 'image') { body.append(h('p', { class: 'empty' }, 'Select a photo clip.')); return; }
      const b = h('button', { class: 'btn key big', 'data-act': 'upscale', onclick: () => { if (!busy) run(f.c, b); } }, 'Upscale 2x');
      body.append(h('p', { class: 'mut small' }, 'Doubles the width and height on this device. It adds a new copy. Large photos take longer.'), b);
      const soft = (label, sigma, id) => { const btn = h('button', { class: 'btn', type: 'button', 'data-act': id, onclick: () => { if (!busy) sharpen(f.c, sigma, btn); } }, label); return btn; };
      body.append(h('p', { class: 'mut small' }, 'Deblur helps a slightly soft photo. It cannot recover one that is badly shaken or out of focus.'),
        h('div', { class: 'chips' }, soft('Deblur: slight', 1, 'deblur-1'), soft('Deblur: strong', 1.8, 'deblur-2')));
    }
  };
  root.EdUpscale = { upscale };
})(typeof window !== 'undefined' ? window : globalThis);
