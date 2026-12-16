/* Step 2.15 F504: make an offline QR bitmap and import it as an undoable overlay image. */
(function (root) {
  'use strict';

  function pixelSize(qr, moduleSize, quietZone) {
    if (!qr || !Number.isInteger(qr.size) || qr.size < 1 || typeof qr.get !== 'function') {
      throw new TypeError('Invalid QR matrix');
    }
    const scale = Math.max(1, Math.min(24, Math.floor(Number(moduleSize) || 8)));
    const quiet = Math.max(4, Math.floor(Number(quietZone) || 4));
    return (qr.size + quiet * 2) * scale;
  }

  function drawQr(ctx, qr, moduleSize, quietZone) {
    if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('A 2D canvas context is required');
    const scale = Math.max(1, Math.min(24, Math.floor(Number(moduleSize) || 8)));
    const quiet = Math.max(4, Math.floor(Number(quietZone) || 4));
    const dimension = pixelSize(qr, scale, quiet);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, dimension, dimension);
    ctx.fillStyle = '#000';
    for (let y = 0; y < qr.size; y++) {
      for (let x = 0; x < qr.size; x++) {
        if (qr.get(x, y)) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
      }
    }
    return dimension;
  }

  async function pngBlob(qr, doc, moduleSize) {
    if (!doc || typeof doc.createElement !== 'function') throw new TypeError('A document is required');
    const scale = Math.max(5, Math.min(10, Math.floor(Number(moduleSize) || 8)));
    const canvas = doc.createElement('canvas');
    const dimension = pixelSize(qr, scale, 4);
    canvas.width = dimension; canvas.height = dimension;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('A canvas 2D context is unavailable');
    drawQr(ctx, qr, scale, 4);
    if (typeof canvas.toBlob !== 'function') throw new Error('PNG export is unavailable in this browser');
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The QR image could not be created');
    return blob;
  }

  const api = { pixelSize, drawQr, pngBlob };
  root.EdQrSticker = api;
  if (typeof module !== 'undefined') module.exports = api;

  const U = root.EdUI, doc = root.document;
  if (!doc || !U || !U.PANELS || !U.PANELS.sticker || typeof U.h !== 'function' || typeof U.importBlobs !== 'function') return;
  const panel = U.PANELS.sticker, originalBuild = panel.build;
  if (panel.__s39QrInstalled || typeof originalBuild !== 'function') return;
  panel.__s39QrInstalled = true;

  panel.build = function (body) {
    const result = originalBuild.apply(this, arguments);
    if (body.querySelector('[data-act="qr-maker"]')) return result;

    const payload = U.h('textarea', {
      class: 'txt', rows: 2, maxlength: 1200,
      placeholder: 'Paste a URL or short text',
      'aria-label': 'QR code content', 'data-act': 'qr-payload'
    });
    let busy = false;
    const add = U.h('button', {
      class: 'btn', 'data-act': 'qr-add',
      onclick: async () => {
        if (busy) return;
        const text = payload.value.trim();
        if (!text) { U.toast('Enter a URL or short text first'); return; }
        const encoder = root.VS && root.VS.QR;
        if (!encoder || typeof encoder.encode !== 'function') { U.toast('The local QR encoder is unavailable'); return; }
        const matrix = encoder.encode(text, 'M');
        if (!matrix) { U.toast('That text is too long for this QR code. Shorten it and try again.'); return; }
        busy = true; add.disabled = true; add.textContent = 'Creating QR sticker…';
        try {
          const blob = await pngBlob(matrix, doc);
          await U.importBlobs([{ blob, name: 'QR sticker.png' }], {
            overlay: true,
            mark: (clip) => { clip.qr = { payload: text, ecc: 'M', version: matrix.version }; }
          });
        } catch (err) {
          U.toast(err && err.message ? err.message : 'Could not create the QR sticker');
        } finally {
          busy = false; add.disabled = false; add.textContent = 'Add QR sticker';
        }
      }
    }, 'Add QR sticker');
    const limit = root.VS && root.VS.QR && root.VS.QR.maxBytes ? root.VS.QR.maxBytes('M') : 213;
    const box = U.h('div', { class: 'qr-sticker-maker', 'data-act': 'qr-maker' },
      U.h('b', null, 'QR code'),
      payload,
      add,
      U.h('p', { class: 'mut small' }, 'Generated on this device. Medium error correction; up to ' + limit + ' UTF-8 bytes.'));
    if (!doc.getElementById('s39-qr-sticker-style')) {
      const style = doc.createElement('style');
      style.id = 's39-qr-sticker-style';
      style.textContent = '.qr-sticker-maker{display:flex;flex-direction:column;gap:8px;padding:10px 0}.qr-sticker-maker textarea{width:100%;min-height:72px;box-sizing:border-box}.qr-sticker-maker .btn{min-height:44px}';
      doc.head.append(style);
    }
    body.prepend(box);
    return result;
  };
})(typeof window !== 'undefined' ? window : globalThis);
