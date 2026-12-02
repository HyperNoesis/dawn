/**
 * Longpipe neural matting provider for Genesis Studio.
 *
 * Uses the official Longpipe model-layer API (MIT): TierModel + WebGPU/WebGL2
 * backend. It returns Genesis' native { segmentationMask } contract, so the
 * existing renderer, mask-motion path and scene compositor remain unchanged.
 *
 * Important: TierModel is the documented frame->alpha API. The SDK's optical
 * flow stabilizer belongs to its private pipeline renderer, not this public
 * model-layer surface. Genesis therefore applies its own existing mask-motion
 * stabilization after this provider. Do not describe this adapter as running
 * Longpipe's optical-flow head.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/longpipe@0.0.23/dist/model.js';
  const WEIGHTS_BASE = 'https://cdn.longpipe.dev/models/v/0.0.5/';
  const TIERS = ['xs', 'small', 'medium', 'large', 'xl'];
  const DEFAULT_TIER = 'medium';

  function mobileDevice() {
    return /Android|iPhone|iPad|iPod|Mobile/i.test((root.navigator && navigator.userAgent) || '');
  }
  function chosenTier() {
    try {
      const saved = localStorage.getItem('vs_longpipe_tier');
      if (TIERS.includes(saved)) return saved;
    } catch (_) {}
    return mobileDevice() ? 'medium' : 'large';
  }
  function withTimeout(promise, ms, message) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })
    ]).finally(() => clearTimeout(timer));
  }

  class LongpipeSegmentationProvider {
    constructor() {
      this.label = 'Longpipe neural matting';
      this.costPerFrame = 0;
      this.backend = null;
      this._backend = null;
      this.backendKind = null;
      this.model = null;
      this.input = null;
      this.sdk = null;
      this.tier = null;
      this.lastMs = 0;
      this.lastCoverage = null;
      this.usingWebGPU = false;
      this.__genesisLongpipeLocked = true;
      this._busy = false;
      this._canvas = document.createElement('canvas');
      this._ctx = this._canvas.getContext('2d', { alpha: true, willReadFrequently: true });
      if (!this._ctx) throw new Error('Longpipe could not create its alpha-mask canvas.');
      this._imageData = null;
      this._inputCanvas = document.createElement('canvas');
      this._inputCtx = this._inputCanvas.getContext('2d', { alpha: false });
      if (!this._inputCtx) throw new Error('Longpipe could not create its model-input canvas.');
      this._fullMaskCanvas = document.createElement('canvas');
      this._fullMaskCtx = this._fullMaskCanvas.getContext('2d', { alpha: true });
      if (!this._fullMaskCtx) throw new Error('Longpipe could not create its camera-aspect mask canvas.');
    }

    async initialize(qualityMode) {
      this.tier = chosenTier();
      this.label = 'Longpipe ' + this.tier.toUpperCase() + ' neural matting · loading';
      if (typeof OffscreenCanvas === 'undefined' && typeof document === 'undefined') {
        throw new Error('Longpipe requires a browser canvas environment.');
      }

      this.sdk = await withTimeout(import(SDK_URL), 45000, 'Timed out loading the official Longpipe model runtime.');
      const cfg = this.sdk.TIER_CONFIG && this.sdk.TIER_CONFIG[this.tier];
      if (!cfg) throw new Error('Longpipe did not expose tier configuration for ' + this.tier + '.');

      const weightsBase = this.sdk.DEFAULT_WEIGHTS_BASE_URL || WEIGHTS_BASE;
      const weightUrl = weightsBase + 'model_' + this.tier + '.bin';
      const response = await withTimeout(fetch(weightUrl, { mode: 'cors', credentials: 'omit', cache: 'force-cache' }), 90000, 'Timed out downloading Longpipe ' + this.tier + ' weights.');
      if (!response.ok) throw new Error('Longpipe weights returned HTTP ' + response.status + ' (' + this.tier + ').');
      const weightBuffer = await withTimeout(response.arrayBuffer(), 90000, 'Longpipe weights download did not finish.');
      if (weightBuffer.byteLength < 1024 * 1024) throw new Error('Longpipe weights file is unexpectedly small; refusing to initialise a broken model.');
      const weights = this.sdk.loadWeightsFromBinary(weightBuffer);
      if (!weights || !weights.base || !weights.wrapper) throw new Error('Longpipe weights are missing the base or wrapper network.');

      const canvas = typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(cfg.canvasRes.w, cfg.canvasRes.h)
        : Object.assign(document.createElement('canvas'), { width: cfg.canvasRes.w, height: cfg.canvasRes.h });

      let backend = null, backendKind = null, backendError = null;
      if (this.sdk.WebGPUBackend && await this.sdk.WebGPUBackend.isAvailable()) {
        try {
          const f16 = await this.sdk.WebGPUBackend.hasF16Support();
          if (f16) {
            try { backend = await this.sdk.WebGPUBackend.create({ canvas, dtype: 'f16' }); }
            catch (_) { backend = await this.sdk.WebGPUBackend.create({ canvas, dtype: 'f32' }); }
          } else {
            backend = await this.sdk.WebGPUBackend.create({ canvas, dtype: 'f32' });
          }
          backendKind = 'webgpu';
        } catch (error) { backendError = error; }
      }
      let webglAvailable = !!(this.sdk.WebGLBackend && this.sdk.WebGLBackend.isAvailable());
      // Longpipe's probe uses OffscreenCanvas. Older Safari builds may expose
      // WebGL2 on HTMLCanvasElement only, so probe that path as well.
      if (!webglAvailable && typeof OffscreenCanvas === 'undefined' && this.sdk.WebGLBackend) {
        let probeGl = null;
        try {
          const probeCanvas = document.createElement('canvas');
          probeGl = probeCanvas.getContext('webgl2');
          webglAvailable = !!(probeGl && probeGl.getExtension('EXT_color_buffer_float'));
        } catch (_) { webglAvailable = false; }
        finally { try { probeGl && probeGl.getExtension('WEBGL_lose_context') && probeGl.getExtension('WEBGL_lose_context').loseContext(); } catch (_) {} }
      }
      if (!backend && webglAvailable) {
        try {
          backend = await this.sdk.WebGLBackend.create({ canvas, dtype: 'f32' });
          backendKind = 'webgl2';
        } catch (error) { backendError = error; }
      }
      if (!backend) {
        throw new Error('Longpipe could not initialise WebGPU or WebGL2' + (backendError ? ': ' + (backendError.message || backendError) : '.'));
      }

      try {
        this._backend = backend;
        this.backend = backendKind;
        this.backendKind = backendKind;
        this.usingWebGPU = backendKind === 'webgpu';
        this.input = backend.ops.Input(cfg.canvasRes.h, cfg.canvasRes.w);
        this.model = new this.sdk.TierModel(
          backend, this.input.output, weights.base, weights.wrapper, cfg.wrapper, cfg.base
        );
        this._canvas.width = cfg.canvasRes.w;
        this._canvas.height = cfg.canvasRes.h;
        this._imageData = this._ctx.createImageData(cfg.canvasRes.w, cfg.canvasRes.h);
        this._inputCanvas.width = cfg.canvasRes.w;
        this._inputCanvas.height = cfg.canvasRes.h;
        this._inputCtx.imageSmoothingEnabled = true;
        this._inputCtx.imageSmoothingQuality = 'high';

        // Warm the compiled graph before the user starts the camera. This
        // catches incompatible shaders/weights during preparation, not live use.
        const warmCanvas = typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(cfg.canvasRes.w, cfg.canvasRes.h)
          : Object.assign(document.createElement('canvas'), { width: cfg.canvasRes.w, height: cfg.canvasRes.h });
        const warmCtx = warmCanvas.getContext('2d');
        warmCtx.fillStyle = '#777';
        warmCtx.fillRect(0, 0, cfg.canvasRes.w, cfg.canvasRes.h);
        const warmBitmap = await createImageBitmap(warmCanvas);
        try {
          this.input.setSource(warmBitmap);
          this.input.run();
          this.model.run();
          const warmOutput = await withTimeout(backend.readback(this.model.output), 30000, 'Longpipe warm-up inference timed out.');
          if (!warmOutput || warmOutput.length < cfg.canvasRes.w * cfg.canvasRes.h * 4) {
            throw new Error('Longpipe warm-up returned an invalid alpha tensor.');
          }
        } finally { try { warmBitmap.close(); } catch (_) {} }

        this.label = 'Longpipe ' + this.tier.toUpperCase() + ' neural matting · ' + backendKind.toUpperCase();
        this.lastCoverage = null;
        this._busy = false;
        return this;
      } catch (error) {
        try { backend.destroy(); } catch (_) {}
        this.backend = null; this._backend = null; this.model = null; this.input = null;
        throw error;
      }
    }

    async segment(videoElement) {
      if (!this._backend || !this.model || !this.input) throw new Error('Longpipe is not initialised.');
      if (this._busy) throw new Error('Longpipe inference is already in flight.');
      const vw = videoElement && videoElement.videoWidth, vh = videoElement && videoElement.videoHeight;
      if (!(vw > 0 && vh > 0)) throw new Error('Longpipe received a camera frame without dimensions.');
      this._busy = true;
      const started = performance.now();
      let bitmap = null;
      try {
        // Preserve the camera aspect ratio. Longpipe's fixed tier canvases are
        // landscape; letterbox instead of stretching a portrait phone frame.
        const modelW = this._inputCanvas.width, modelH = this._inputCanvas.height;
        const fitScale = Math.min(modelW / vw, modelH / vh);
        const fitW = vw * fitScale, fitH = vh * fitScale;
        const fitX = (modelW - fitW) / 2, fitY = (modelH - fitH) / 2;
        this._inputCtx.fillStyle = '#000';
        this._inputCtx.fillRect(0, 0, modelW, modelH);
        this._inputCtx.drawImage(videoElement, fitX, fitY, fitW, fitH);
        bitmap = await createImageBitmap(this._inputCanvas);
        this.input.setSource(bitmap);
        this.input.run();
        this.model.run();
        const data = await this._backend.readback(this.model.output);
        const outputW = this.model.output.w || this._canvas.width;
        const outputH = this.model.output.h || this._canvas.height;
        const rowStride = this.model.output.texW || outputW;
        const pixels = outputW * outputH;
        if (this._canvas.width !== outputW || this._canvas.height !== outputH || !this._imageData) {
          this._canvas.width = outputW; this._canvas.height = outputH;
          this._imageData = this._ctx.createImageData(outputW, outputH);
        }
        if (!data || data.length < rowStride * outputH * 4) throw new Error('Longpipe returned an incomplete alpha tensor.');

        const rgba = this._imageData.data;
        let covered = 0, contentPixels = 0;
        const sx = outputW / this._inputCanvas.width, sy = outputH / this._inputCanvas.height;
        const contentX = Math.round(fitX * sx), contentY = Math.round(fitY * sy);
        const contentW = Math.max(1, Math.round(fitW * sx)), contentH = Math.max(1, Math.round(fitH * sy));
        for (let y = 0; y < outputH; y++) {
          // WebGL readPixels starts at the bottom row; WebGPU readback is in
          // tensor row order. Correct the origin before building ImageData.
          const sourceY = this.backendKind === 'webgl2' ? outputH - 1 - y : y;
          for (let x = 0; x < outputW; x++) {
            const source = (sourceY * rowStride + x) * 4;
            const target = (y * outputW + x) * 4;
            const alpha = Math.max(0, Math.min(255, Math.round(data[source] * 255)));
            rgba[target] = 255; rgba[target + 1] = 255; rgba[target + 2] = 255; rgba[target + 3] = alpha;
            if (x >= contentX && x < contentX + contentW && y >= contentY && y < contentY + contentH) {
              contentPixels++;
              if (alpha > 16) covered++;
            }
          }
        }
        this._ctx.putImageData(this._imageData, 0, 0);

        // Reproject the letterboxed matte to the camera's aspect ratio. Genesis
        // scales/crops masks in camera coordinates, so the returned bitmap must
        // have the same aspect ratio as the source video.
        const longest = Math.min(960, Math.max(vw, vh));
        const maskW = Math.max(1, Math.round(vw * longest / Math.max(vw, vh)));
        const maskH = Math.max(1, Math.round(vh * longest / Math.max(vw, vh)));
        if (this._fullMaskCanvas.width !== maskW || this._fullMaskCanvas.height !== maskH) {
          this._fullMaskCanvas.width = maskW; this._fullMaskCanvas.height = maskH;
        }
        this._fullMaskCtx.clearRect(0, 0, maskW, maskH);
        this._fullMaskCtx.drawImage(this._canvas, contentX, contentY, contentW, contentH, 0, 0, maskW, maskH);
        this.lastCoverage = contentPixels ? covered / contentPixels : 0;
        this.lastMs = performance.now() - started;
        return { segmentationMask: this._fullMaskCanvas };
      } finally {
        if (bitmap) { try { bitmap.close(); } catch (_) {} }
        this._busy = false;
      }
    }

    dispose() {
      this._busy = false;
      try { if (this._backend && this._backend.destroy) this._backend.destroy(); } catch (_) {}
      this._backend = null;
      this.backend = null;
      this.model = null;
      this.input = null;
      this.sdk = null;
    }
  }

  LongpipeSegmentationProvider.TIERS = TIERS.slice();
  LongpipeSegmentationProvider.DEFAULT_TIER = DEFAULT_TIER;
  root.VS.LongpipeSegmentationProvider = LongpipeSegmentationProvider;
})(typeof window !== 'undefined' ? window : globalThis);
