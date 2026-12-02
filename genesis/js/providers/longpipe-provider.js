/**
 * LongpipeSegmentationProvider
 *
 * Uses Longpipe's public model-layer API (the alpha matte, not its finished
 * MediaStream) inside a dedicated module worker. The returned canvas follows
 * Genesis' existing { segmentationMask } provider contract, so Genesis keeps
 * ownership of scene composition, recording, overlays and live output.
 *
 * The model-layer API does not include Longpipe's learned optical-flow head.
 * Genesis' MaskMotion path is used between asynchronous matte refreshes.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const TIERS = ['xs', 'small', 'medium', 'large', 'xl'];

  function savedTier() {
    try {
      const value = localStorage.getItem('vs_longpipe_tier') || 'auto';
      return TIERS.includes(value) ? value : 'auto';
    } catch (e) { return 'auto'; }
  }

  function chooseTier(qualityMode) {
    const selected = savedTier();
    if (selected !== 'auto') return selected;
    const ua = navigator.userAgent || '';
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
      (navigator.maxTouchPoints > 1 && Math.min(screen.width || 0, screen.height || 0) < 900);
    const memory = Number(navigator.deviceMemory) || 0;
    const cores = Number(navigator.hardwareConcurrency) || 0;
    if (mobile && (!memory || memory <= 4 || (cores && cores <= 8))) return 'xs';
    if (qualityMode === 'fast') return 'xs';
    if (qualityMode === 'quality') return mobile ? 'small' : 'medium';
    return mobile ? 'small' : 'medium';
  }

  function sourceSize(source) {
    return {
      width: source && (source.videoWidth || source.displayWidth || source.naturalWidth || source.width) || 0,
      height: source && (source.videoHeight || source.displayHeight || source.naturalHeight || source.height) || 0
    };
  }

  class LongpipeSegmentationProvider {
    constructor() {
      this.label = 'Longpipe GPU matting (experimental)';
      this.engineId = 'longpipe';
      this.__genesisLongpipe = true;
      this.experimental = true;
      this.backend = 'pending';
      this.tier = null;
      this.lastMs = 0;
      this.lastCoverage = null;
      this.lastError = null;
      this.onProgress = null;
      this._worker = null;
      this._ready = false;
      this._initializing = null;
      this._sequence = 0;
      this._pending = new Map();
      this._busy = false;
      this._lowCanvas = document.createElement('canvas');
      this._lowCtx = this._lowCanvas.getContext('2d', { willReadFrequently: false });
      this._maskCanvas = document.createElement('canvas');
      this._maskCtx = this._maskCanvas.getContext('2d');
      this._maskImage = null;
    }

    static isSupported() {
      return typeof Worker !== 'undefined' &&
        typeof OffscreenCanvas !== 'undefined' &&
        typeof createImageBitmap === 'function';
    }

    async initialize(qualityMode, opts) {
      if (this._ready) return;
      if (this._initializing) return this._initializing;
      opts = opts || {};
      const tier = TIERS.includes(opts.tier) ? opts.tier : chooseTier(qualityMode || 'balanced');
      this.tier = tier;
      this._initializing = (async () => {
        if (!LongpipeSegmentationProvider.isSupported()) {
          throw new Error('Longpipe requires Worker, OffscreenCanvas and createImageBitmap support.');
        }
        this._startWorker();
        const portrait = !!(window.screen && window.screen.height > window.screen.width);
        const ready = await this._request('init', { tier, portrait }, [], 120000);
        this.backend = ready.backend || 'unknown';
        this.tier = ready.tier || tier;
        this.label = 'Longpipe matting (' + this.backend + ', ' + this.tier.toUpperCase() + ', local GPU)';
        this._ready = true;
        this.lastError = null;
      })().catch((error) => {
        this._initializing = null;
        this.lastError = String(error && error.message || error);
        this.dispose();
        throw error;
      });
      return this._initializing;
    }

    _startWorker() {
      if (this._worker) return;
      const url = new URL('js/providers/longpipe-worker.js', document.baseURI);
      this._worker = new Worker(url.href, { type: 'module', name: 'genesis-longpipe-matting' });
      this._worker.onmessage = (event) => {
        const message = event.data || {};
        if (message.type === 'progress') {
          if (typeof this.onProgress === 'function') {
            try { this.onProgress(message.progress || 0, message.message || 'Preparing Longpipe'); } catch (e) {}
          }
          return;
        }
        const pending = this._pending.get(message.id);
        if (!pending) return;
        this._pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.type === 'error') pending.reject(new Error(message.message || 'Longpipe worker failed.'));
        else pending.resolve(message);
      };
      this._worker.onerror = (event) => {
        const error = new Error('Longpipe worker crashed: ' + (event && event.message || 'unknown error'));
        this.lastError = error.message;
        this._ready = false;
        const worker = this._worker;
        this._worker = null;
        try { worker && worker.terminate(); } catch (e) {}
        for (const pending of this._pending.values()) {
          clearTimeout(pending.timer);
          pending.reject(error);
        }
        this._pending.clear();
      };
      this._worker.onmessageerror = () => {
        const error = new Error('Longpipe worker returned a message that could not be decoded.');
        this.lastError = error.message;
        this._ready = false;
        for (const pending of this._pending.values()) {
          clearTimeout(pending.timer);
          pending.reject(error);
        }
        this._pending.clear();
      };
    }

    _request(type, payload, transfer, timeoutMs) {
      if (!this._worker) return Promise.reject(new Error('Longpipe worker is not running.'));
      const id = ++this._sequence;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this._pending.delete(id);
          reject(new Error('Longpipe ' + type + ' timed out after ' + Math.round((timeoutMs || 30000) / 1000) + ' seconds.'));
        }, timeoutMs || 30000);
        this._pending.set(id, { resolve, reject, timer });
        try {
          this._worker.postMessage(Object.assign({ id, type }, payload || {}), transfer || []);
        } catch (error) {
          clearTimeout(timer);
          this._pending.delete(id);
          reject(error);
        }
      });
    }

    async segment(source) {
      if (!this._ready) throw new Error('Longpipe is not initialized.');
      if (this._busy) throw new Error('Longpipe is already processing a camera frame.');
      if (!source) throw new Error('Longpipe received an empty camera frame.');
      this._busy = true;
      const started = performance.now();
      let bitmap = null;
      try {
        // Always clone: Genesis owns and releases the original source frame.
        bitmap = await createImageBitmap(source);
        const reply = await this._request('segment', {
          bitmap,
          sourceWidth: bitmap.width,
          sourceHeight: bitmap.height
        }, [bitmap], 60000);
        bitmap = null; // ownership transferred to the worker
        const alpha = reply.alpha instanceof Uint8Array ? reply.alpha : new Uint8Array(reply.alpha);
        const width = reply.width | 0, height = reply.height | 0;
        if (!width || !height || alpha.length !== width * height) {
          throw new Error('Longpipe returned an invalid alpha matte (' + width + '×' + height + ').');
        }
        const target = sourceSize(source);
        const outW = target.width || reply.sourceWidth || width;
        const outH = target.height || reply.sourceHeight || height;
        this._writeMask(alpha, width, height, outW, outH);
        this.tier = reply.tier || this.tier;
        this.backend = reply.backend || this.backend;
        this.lastMs = Number(reply.modelMs) || (performance.now() - started);
        this.lastCoverage = Number.isFinite(reply.coverage) ? reply.coverage : null;
        this.lastError = null;
        return { segmentationMask: this._maskCanvas };
      } catch (error) {
        this.lastError = String(error && error.message || error);
        throw error;
      } finally {
        if (bitmap) { try { bitmap.close(); } catch (e) {} }
        this._busy = false;
      }
    }

    _writeMask(alpha, width, height, outW, outH) {
      if (this._lowCanvas.width !== width || this._lowCanvas.height !== height) {
        this._lowCanvas.width = width;
        this._lowCanvas.height = height;
        this._lowCtx = this._lowCanvas.getContext('2d', { willReadFrequently: false });
      }
      if (this._maskCanvas.width !== outW || this._maskCanvas.height !== outH) {
        this._maskCanvas.width = outW;
        this._maskCanvas.height = outH;
        this._maskCtx = this._maskCanvas.getContext('2d');
      }
      if (!this._lowCtx || !this._maskCtx) throw new Error('Longpipe could not allocate the alpha output canvas.');
      if (!this._maskImage || this._maskImage.width !== width || this._maskImage.height !== height) {
        this._maskImage = this._lowCtx.createImageData(width, height);
        const pixels = this._maskImage.data;
        for (let p = 0; p < pixels.length; p += 4) {
          pixels[p] = pixels[p + 1] = pixels[p + 2] = 255;
        }
      }
      const rgba = this._maskImage.data;
      for (let i = 0, p = 3; i < alpha.length; i++, p += 4) rgba[p] = alpha[i];
      this._lowCtx.putImageData(this._maskImage, 0, 0);
      this._maskCtx.clearRect(0, 0, outW, outH);
      this._maskCtx.imageSmoothingEnabled = true;
      this._maskCtx.imageSmoothingQuality = 'high';
      this._maskCtx.drawImage(this._lowCanvas, 0, 0, outW, outH);
    }

    resetTemporal() {
      // The standalone model has no recurrent hidden state. Genesis' MaskMotion
      // owns propagation between fresh model mattes and is reset by app.js.
      this.lastCoverage = null;
    }

    dispose() {
      const error = new Error('Longpipe provider was disposed.');
      for (const pending of this._pending.values()) {
        clearTimeout(pending.timer);
        try { pending.reject(error); } catch (e) {}
      }
      this._pending.clear();
      if (this._worker) {
        try { this._worker.postMessage({ type: 'dispose' }); } catch (e) {}
        try { this._worker.terminate(); } catch (e) {}
      }
      this._worker = null;
      this._ready = false;
      this._initializing = null;
      this._busy = false;
      this.backend = 'stopped';
    }
  }

  V.LongpipeSegmentationProvider = LongpipeSegmentationProvider;
  if (typeof module !== 'undefined' && module.exports) module.exports = LongpipeSegmentationProvider;
})(typeof window !== 'undefined' ? window : globalThis);
