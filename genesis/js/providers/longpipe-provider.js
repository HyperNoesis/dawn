/**
 * Longpipe matting provider (design B): upstream's real EffectsPipeline renderer, patched to output the matte
 * (vendor/longpipe/patches/001-matte-output.patch), so alpha never leaves the GPU inside the worker. Genesis
 * converts the grey output track to an alpha canvas with one tiny WebGL2 pass (no readPixels / getImageData).
 *
 * Contract (unchanged for app.js): initialize(mode), segment(video) -> { segmentationMask } (alpha = matte), dispose().
 * No model swapping: every failure throws and is shown. Pairing: segment() waits for the NEXT output frame, so the mask
 * is never older than the call; the pipeline adds ~1-2 frames of latency, reported in `pairLagMs` / `outFps`.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  // Resolved at script load: currentScript is only valid then.
  const SELF = (function () { try { return document.currentScript && document.currentScript.src; } catch (_) { return null; } })();
  const BUNDLE_URL = new URL('../../vendor/longpipe/dist/longpipe-pipeline.js', SELF || (root.location && root.location.href) || 'http://localhost/js/providers/x.js').href;
  const TIERS = ['xs', 'small', 'medium', 'large', 'xl'];

  /** Pure. env = { ua, deviceMemory, hardwareConcurrency, saved }. Weak/Android-10-class phones get xs. */
  function chooseTier(env) {
    env = env || {};
    if (env.saved === 'auto' || TIERS.includes(env.saved)) return env.saved;   // 'auto' = upstream's adaptive preset (fps-driven up/down)
    const ua = String(env.ua || '');
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const am = /Android (\d+)/i.exec(ua);
    const oldAndroid = !!(am && Number(am[1]) <= 10);
    const lowMem = env.deviceMemory != null && Number(env.deviceMemory) <= 4;
    if (mobile) return (oldAndroid || lowMem) ? 'xs' : 'small';
    return 'medium';
  }
  /** Pure. Grey matte byte -> straight alpha byte (identity, clamped); documents the GPU pass. */
  function grayToAlpha(v) { return Math.max(0, Math.min(255, Math.round(v))); }

  function savedTier() { try { return localStorage.getItem('vs_longpipe_tier'); } catch (_) { return null; } }
  function currentTier() {
    return chooseTier({ ua: root.navigator && navigator.userAgent, deviceMemory: root.navigator && navigator.deviceMemory, saved: savedTier() });
  }
  function withTimeout(p, ms, msg) {
    let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg)), ms); })]).finally(() => clearTimeout(t));
  }

  function loadScript(rel) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = new URL(rel, new URL('./', SELF || root.location.href)).href; el.onload = resolve;
      el.onerror = () => reject(new Error('Could not load ' + rel));
      document.head.appendChild(el);
    });
  }
  // studio.html only lists this file; the weights loader and model store are pulled in here.
  async function ensureDeps() {
    if (!V.ModelStore) await loadScript('model-store.js');
    if (!V.LongpipeWeights) await loadScript('longpipe-weights.js');
  }

  const VS_SRC = '#version 300 es\nout vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.0-1.0,0.0,1.0);}';
  const FS_SRC = '#version 300 es\nprecision mediump float;in vec2 uv;uniform sampler2D t;out vec4 o;void main(){o=vec4(1.0,1.0,1.0,texture(t,uv).r);}';

  class LongpipeSegmentationProvider {
    constructor() {
      this.label = 'Longpipe neural matting';
      this.costPerFrame = 0;
      this.tier = null; this.backend = null; this.dtype = null; this.preset = null;
      this.lastMs = 0; this.lastCoverage = null; this.outFps = 0; this.pairLagMs = 0; this.errors = [];
      this.__genesisLongpipeLocked = true;
      this._pipeline = null; this._out = null; this._src = null; this._starting = null;
      this._frames = 0; this._lastSeen = 0; this._waiters = []; this._fpsT = 0; this._fpsN = 0;
      this._canvas = document.createElement('canvas');
      this._gl = this._canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
      if (!this._gl) throw new Error('Longpipe needs WebGL2 for its matte conversion pass, and this browser did not provide it.');
      this._initGl();
    }

    _initGl() {
      const gl = this._gl;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Longpipe matte shader: ' + gl.getShaderInfoLog(s)); return s; };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS_SRC)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS_SRC));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('Longpipe matte shader link: ' + gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      this._tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this._tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    }

    /** Camera stays off here: only the model weights are fetched, SHA-256 verified and cached. */
    async initialize() {
      this.tier = currentTier();
      // app.js compares its own tier guess with provider.tier; persisting the chosen tier keeps both in agreement.
      try { if (!localStorage.getItem('vs_longpipe_tier')) localStorage.setItem('vs_longpipe_tier', this.tier); } catch (_) {}
      this.label = 'Longpipe ' + this.tier.toUpperCase() + ' neural matting · loading';
      await ensureDeps();
      if (!V.LongpipeWeights) throw new Error('Longpipe weights loader is missing (js/providers/longpipe-weights.js).');
      if (this.tier === 'auto') {
        // Auto: upstream's pipeline picks and switches tiers itself and fetches same-origin packs from models/longpipe/ (no SHA-256 check on this path).
        this.label = 'Longpipe AUTO neural matting · ready';
        return this;
      }
      const w = await withTimeout(V.LongpipeWeights.load(this.tier, { onProgress: this.onProgress }), 150000, 'Longpipe weights download exceeded 150 seconds');
      this.dtype = w.info.dtype; this.hasFlow = w.info.hasFlow;
      this.label = 'Longpipe ' + this.tier.toUpperCase() + ' neural matting · ready';
      return this;
    }

    async _start(video) {
      const stream = video.srcObject || (video.captureStream && video.captureStream());
      if (!stream) throw new Error('Longpipe needs the live camera stream, but the video has none.');
      this._teardownPipeline();
      const mod = await withTimeout(import(BUNDLE_URL), 30000, 'Timed out loading the Longpipe pipeline.');
      const errors = this.errors = [];
      const pipeline = new mod.EffectsPipeline(stream, {
        background: 'matte', preset: this.tier, adaptive: this.tier === 'auto', backend: 'auto',
        weightsBaseUrl: new URL('models/longpipe/', root.location.href).href,
        onError: (e) => { errors.push(String((e && e.message) || e)); }
      });
      this._pipeline = pipeline; this._src = stream;
      const info = await withTimeout(pipeline.ready, 90000, 'Longpipe pipeline did not become ready within 90 seconds.');
      if (!info || info.backend === 'none') throw new Error('Longpipe has no usable GPU backend' + (errors.length ? ': ' + errors[0] : '.'));
      if (errors.length) throw new Error('Longpipe failed: ' + errors[0]);
      this.backend = info.backend; this.dtype = info.dtype || this.dtype; this.preset = info.preset;
      this.label = 'Longpipe ' + (this.tier === 'auto' ? 'AUTO (' + String(info.preset).toUpperCase() + ')' : this.tier.toUpperCase()) + ' neural matting · ' + String(info.backend).toUpperCase();
      const out = this._out = document.createElement('video');
      out.muted = true; out.playsInline = true; out.srcObject = pipeline.stream;
      await out.play();
      const tick = (now, meta) => {
        this._frames++;
        const t = performance.now();
        if (!this._fpsT) this._fpsT = t;
        this._fpsN++;
        if (t - this._fpsT >= 1000) { this.outFps = Math.round(this._fpsN * 10000 / (t - this._fpsT)) / 10; this._fpsT = t; this._fpsN = 0; }
        const w = this._waiters; this._waiters = []; w.forEach((f) => f());
        if (this._out === out) out.requestVideoFrameCallback(tick);
      };
      out.requestVideoFrameCallback(tick);
    }

    _teardownPipeline() {
      try { this._pipeline && this._pipeline.destroy(); } catch (_) {}
      if (this._out) { try { this._out.srcObject = null; } catch (_) {} }
      this._pipeline = null; this._out = null; this._src = null; this._starting = null;
    }

    _nextFrame(ms) {
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => { this._waiters = this._waiters.filter((f) => f !== done); reject(new Error('Longpipe produced no new matte frame within ' + ms + ' ms' + (this.errors.length ? ': ' + this.errors[0] : '') + '.')); }, ms);
        const done = () => { clearTimeout(t); resolve(); };
        this._waiters.push(done);
      });
    }

    async segment(video) {
      if (!(video && video.videoWidth > 0)) throw new Error('Longpipe received a camera frame without dimensions.');
      const started = performance.now();
      const stream = video.srcObject;
      if (!this._pipeline || (stream && stream !== this._src)) {
        if (!this._starting) this._starting = this._start(video).finally(() => { this._starting = null; });
        await this._starting;
      }
      if (this.errors.length) throw new Error('Longpipe reported: ' + this.errors[0]);
      if (this._frames === this._lastSeen) await this._nextFrame(4000);   // never return a mask older than this call
      this._lastSeen = this._frames;
      const out = this._out, gl = this._gl;
      const w = out.videoWidth, h = out.videoHeight;
      if (!(w > 0 && h > 0)) throw new Error('Longpipe output has no dimensions yet.');
      if (this._canvas.width !== w || this._canvas.height !== h) { this._canvas.width = w; this._canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.bindTexture(gl.TEXTURE_2D, this._tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, out);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.lastMs = performance.now() - started;
      this.pairLagMs = Math.round(this.outFps > 0 ? 1000 / this.outFps : 0);
      return { segmentationMask: this._canvas };
    }

    dispose() {
      this._teardownPipeline();
      this._waiters = [];
    }
  }

  LongpipeSegmentationProvider.TIERS = TIERS.concat(['auto']);
  LongpipeSegmentationProvider.DEFAULT_TIER = 'xs';
  LongpipeSegmentationProvider.chooseTier = chooseTier;
  V.LongpipeSegmentationProvider = LongpipeSegmentationProvider;
  V.LongpipeLogic = { chooseTier, grayToAlpha, TIERS: TIERS.slice() };
  if (typeof module !== 'undefined' && module.exports) module.exports = V.LongpipeLogic;
})(typeof window !== 'undefined' ? window : globalThis);
