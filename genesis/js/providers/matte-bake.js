/**
 * Export-quality matte (spec section 6, W3): runs the Longpipe network on ONE decoded frame at a time, synchronously,
 * so every exported frame gets its own matte. No video stream, no frame dropping, no matte cache to grow.
 *
 *   const m = await VS.MatteBake.open({ width: sourceW, height: sourceH, tier: 'large' });
 *   const alphaCanvas = m.matte(videoOrCanvas);     // canvas whose ALPHA channel is the matte, longer side >= 720
 *   m.dispose();
 *
 * Errors are thrown, never swapped for another model.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const RUNTIME = 'vendor/longpipe/dist/longpipe-runtime.js?v=284d3c6-m1';
  const MIN_LONG = 720, MAX_LONG = 1280;

  /** Pure. Matte size for a source: source aspect, longer side clamped to 720..1280, even numbers. */
  function matteSize(w, h) {
    if (!(w > 0 && h > 0)) throw new Error('The source has no size.');
    const long = Math.min(MAX_LONG, Math.max(MIN_LONG, Math.max(w, h))), k = long / Math.max(w, h);
    const even = (v) => Math.max(2, Math.round(v / 2) * 2);
    return { w: even(w * k), h: even(h * k) };
  }

  /** Pure. 'auto' | 'fast' | 'best' + device tier -> { preview, export } model tiers. */
  function qualityPlan(quality, device) {
    const low = device === 'low';
    if (quality === 'fast') return { preview: 'xs', export: low ? 'small' : 'medium' };
    if (quality === 'best') return { preview: low ? 'small' : 'large', export: low ? 'large' : 'xl' };
    return { preview: 'auto', export: low ? 'medium' : 'large' };
  }

  /** Same tiers as spec section 12, from what the browser reports. */
  function deviceTier(nav) {
    nav = nav || root.navigator || {};
    const mem = nav.deviceMemory || 4, cores = nav.hardwareConcurrency || 4;
    if (mem <= 4 && cores <= 8) return 'low';
    return nav.gpu && mem >= 8 && cores >= 8 ? 'high' : 'mid';
  }

  const weights = new Map();
  async function loadWeights(tier, onProgress) {
    if (!weights.has(tier)) {
      const url = new URL('models/longpipe/model_' + tier + '.f16.bin', root.document.baseURI).href;
      weights.set(tier, (async () => {
        const r = await fetch(url);
        if (!r.ok) throw new Error('Could not download the cutout model (' + r.status + ').');
        return r.arrayBuffer();
      })().catch((e) => { weights.delete(tier); throw e; }));
    }
    if (onProgress) onProgress('model');
    return weights.get(tier);
  }

  async function open(opts) {
    const tier = opts.tier || 'large';
    const rt = await import(new URL(RUNTIME, root.document.baseURI).href);
    const cfg = rt.TIER_CONFIG[tier];
    if (!cfg) throw new Error('Unknown cutout quality tier: ' + tier);
    const size = matteSize(opts.width, opts.height), portrait = size.h > size.w;
    const orient = (r) => (portrait ? { w: r.h, h: r.w } : r);
    const canvas = root.document.createElement('canvas'); canvas.width = size.w; canvas.height = size.h;
    const buf = await loadWeights(tier, opts.onProgress);
    if (!rt.WebGLBackend.isAvailable()) throw new Error('This browser has no WebGL2, which the cutout needs.');
    const backend = rt.WebGLBackend.create({ canvas, dtype: 'f16' });
    const w = rt.loadWeightsFromBinary(buf), res = orient(cfg.canvasRes);
    const input = backend.ops.Input(res.h, res.w);
    const net = new rt.TierModel(backend, input.output, w.base, w.wrapper, cfg.wrapper, cfg.base);
    const op = new rt.RenderOp(backend);
    op.attachNetwork(net, input, { upscaler: 'bicubic', background: { mode: 'matte' } });

    // grey picture -> alpha channel, on the GPU
    const out = root.document.createElement('canvas'); out.width = size.w; out.height = size.h;
    const x = out.getContext('2d', { willReadFrequently: false });
    const conv = V.LongpipeSegmentationProvider && V.LongpipeSegmentationProvider.makeConverter ? V.LongpipeSegmentationProvider.makeConverter() : null;
    let frames = 0, lost = false;
    canvas.addEventListener('webglcontextlost', () => { lost = true; });

    return {
      tier, width: size.w, height: size.h,
      get frames() { return frames; },
      matte(source) {
        if (lost) throw new Error('The graphics system stopped during the cutout. Try a lower resolution.');
        op.setSource(source);
        op.run();
        frames++;
        if (conv) { conv.draw(canvas, false); return conv.canvas; }
        x.clearRect(0, 0, size.w, size.h); x.drawImage(canvas, 0, 0);
        const im = x.getImageData(0, 0, size.w, size.h), d = im.data;
        for (let i = 0; i < d.length; i += 4) d[i + 3] = d[i];
        x.putImageData(im, 0, 0);
        return out;
      },
      dispose() {
        try { conv && conv.dispose(); } catch (e) { /* ignore */ }
        try { const l = canvas.getContext('webgl2').getExtension('WEBGL_lose_context'); l && l.loseContext(); } catch (e) { /* ignore */ }
      },
    };
  }

  V.MatteBake = { open, matteSize, qualityPlan, deviceTier };
  if (typeof module !== 'undefined' && module.exports) module.exports = { matteSize, qualityPlan, deviceTier };
})(typeof window !== 'undefined' ? window : globalThis);
