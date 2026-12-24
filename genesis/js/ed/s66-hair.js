/* F527 hair colour: MediaPipe hair segmenter (Apache-2.0, under 1 MB), downloaded from Google's model store on first use. Runs on this device.
   Data: clip.hair = { color, amt }. */
(function (root) {
  'use strict';
  const U = root.EdUI, E = root.EdEngine || root.Engine; if (!U || !U.PANELS) return;
  const h = U.h, toast = U.toast, MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/1/hair_segmenter.tflite';
  const COLOURS = [['#8b1e2d', 'Red'], ['#c7902f', 'Gold'], ['#6b3fa0', 'Purple'], ['#1f5fae', 'Blue'], ['#1f7a55', 'Green'], ['#d4508a', 'Pink']];
  let seg = null, loading = null;
  const api = root.EdHair = { custom: null };
  function load() {
    if (api.custom) return Promise.resolve(seg = api.custom);
    return loading || (loading = (async () => {
      const v = await import(new URL('vendor/mediapipe/tasks/vision_bundle.js', document.baseURI).href);
      const files = await v.FilesetResolver.forVisionTasks('vendor/mediapipe/tasks/wasm');
      seg = await v.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true });
      return seg;
    })().catch((e) => { loading = null; throw e; }));
  }
  const mask = document.createElement('canvas'), mx = mask.getContext('2d');
  /* Tint only the hair pixels, keeping their light and shade. */
  api.paint = (Lr, hair) => {
    const r = seg.segment(Lr.cv), m = r.confidenceMasks[r.confidenceMasks.length - 1], a = m.getAsFloat32Array();
    mask.width = m.width; mask.height = m.height; const img = mx.createImageData(m.width, m.height), n = parseInt(hair.color.slice(1), 16);
    for (let i = 0; i < a.length; i++) { img.data[i * 4] = n >> 16; img.data[i * 4 + 1] = (n >> 8) & 255; img.data[i * 4 + 2] = n & 255; img.data[i * 4 + 3] = a[i] * 255; }
    mx.putImageData(img, 0, 0); if (r.close) r.close();
    const x = Lr.x; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'color'; x.globalAlpha = hair.amt; x.drawImage(mask, 0, 0, Lr.cv.width, Lr.cv.height); x.restore();
  };
  api.install = (Eng) => {
    const P = Eng.prototype, orig = P._layer; if (orig.__hair) return;
    P._layer = function (c, t, Lr) {
      const ok = orig.apply(this, arguments);
      if (ok && c.hair) { if (seg) { try { api.paint(Lr, c.hair); } catch (e) { console.warn('hair', e); } } else load().then(() => this.refresh(), () => {}); }
      return ok;
    };
    P._layer.__hair = true; P._layer.__rt = orig.__rt;
  };
  if (E) api.install(E);
  U.hooks.clipActions.push((c, out) => { if (c.type === 'video' || c.type === 'image') out.push(['hair', 'Hair colour', 'sparkles']); });
  U.PANELS.hair = {
    title: 'Hair colour', needsSel: true,
    build(body) {
      const f = U.selClip(); if (!f) return; const c = f.c;
      const set = async (color) => {
        try { if (color) await load(); } catch (e) { toast('The hair model could not download. Check your internet.'); return; }
        U.edit(() => { if (color) c.hair = { color, amt: (c.hair && c.hair.amt) || 0.7 }; else delete c.hair; }); U.renderSheet();
      };
      body.append(h('p', { class: 'mut small' }, 'Downloads a small model the first time.'), h('div', { class: 'chips' }, h('button', { class: 'chip' + (c.hair ? '' : ' on'), 'data-act': 'hair-none', onclick: () => set(null) }, 'None'),
        COLOURS.map((p) => h('button', { class: 'chip' + (c.hair && c.hair.color === p[0] ? ' on' : ''), 'data-act': 'hair-colour', onclick: () => set(p[0]) }, p[1]))));
    }
  };
})(window);
