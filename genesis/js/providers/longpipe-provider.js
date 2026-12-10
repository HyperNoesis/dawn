/**
 * Longpipe engine for Genesis (replaces the old model-layer adapter).
 *
 * What it does: runs upstream's own EffectsPipeline (vendored, see vendor/longpipe/VENDOR.md) with a tiny Genesis
 * patch that makes its OUTPUT the alpha matte (background 'matte'). Everything that makes Longpipe fast stays inside
 * upstream's worker: GPU-resident alpha, portrait-aware sizing, optical-flow warp on skipped frames, flow-gated
 * stabiliser, frame pacing, autotune. Genesis only turns the grayscale matte into an alpha-channel canvas on the GPU
 * (one texture upload + one draw, no readPixels per frame) and hands it to the existing compositor.
 *
 *   const p = new VS.LongpipeSegmentationProvider();
 *   await p.initialize();                    // loads weights + warms the GPU pipeline on a blank stream (camera stays off)
 *   const { segmentationMask } = await p.segment(videoEl);   // canvas whose ALPHA channel is the matte
 *   p.dispose();
 *
 * Errors are thrown or surfaced, never swapped for another model. Upstream's pipeline fails open to raw passthrough
 * on GPU/weights failures; in matte mode that would put the camera image where the matte should be, so every such
 * case is turned into an exception here.
 *
 * Mask timing: the matte arrives through a video track, so it can trail the camera frame it was computed from by a
 * frame or two. lastLagMs is only the age of the newest matte when it was read, NOT camera-to-matte latency (which
 * is unmeasured; the phone lab and Diagnostics are where to check the effect on fast motion).
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  // The service worker serves /vendor/ cache-first, so the build id in the query is what makes a rebuilt bundle reach phones. Bump it with every rebuild.
  const PIPE_URL = 'vendor/longpipe/dist/longpipe-pipeline.js?v=284d3c6-m1';
  const TIERS = ['auto', 'xs', 'small', 'medium', 'large', 'xl'];
  const OUT_W = 640, OUT_H = 360;        // matte resolution (long side); the app scales the mask to the scene
  const FRAME_TIMEOUT_MS = 2000;
  const COVERAGE_EVERY = 20;             // frames between the tiny coverage readbacks (32x18 px)

  function savedTier() {
    try { const t = localStorage.getItem('vs_longpipe_tier'); return TIERS.includes(t) ? t : 'auto'; } catch (_) { return 'auto'; }
  }

  /** Pure. Gray (r) -> premultiplied (a,a,a,a). Exported for tests. */
  function grayToPremultiplied(r) { const a = Math.max(0, Math.min(1, r)); return [a, a, a, a]; }

  /** GPU converter: video frame in, canvas with the matte in its alpha channel out. No readback except coverage(). */
  function makeConverter() {
    const canvas = document.createElement('canvas');
    canvas.width = OUT_W; canvas.height = OUT_H;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error('Longpipe needs WebGL2 to read its matte, and this browser did not provide it.');
    const vert = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
    const frag = `#version 300 es
precision mediump float;
uniform sampler2D u_tex;
in vec2 v_uv;
out vec4 o;
void main() { float a = texture(u_tex, v_uv).r; o = vec4(a, a, a, a); }`;
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Longpipe matte shader: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vert)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('Longpipe matte shader link: ' + gl.getProgramInfoLog(prog));
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.useProgram(prog);
    gl.uniform1i(gl.getUniformLocation(prog, 'u_tex'), 0);
    // tiny target for the occasional coverage sample
    const cw = 32, ch = 18, ctex = gl.createTexture(), fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, ctex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ctex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const px = new Uint8Array(cw * ch * 4);

    function draw(video, sampleCoverage) {
      const w = video.videoWidth || video.width, h = video.videoHeight || video.height;
      if (!(w > 0 && h > 0)) throw new Error('Longpipe output has no picture yet.');
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.useProgram(prog);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      let coverage = null;
      if (sampleCoverage) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.viewport(0, 0, cw, ch);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, px);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        let s = 0; for (let i = 3; i < px.length; i += 4) s += px[i];
        coverage = s / (255 * cw * ch);
      }
      return coverage;
    }
    function dispose() { try { const e = gl.getExtension('WEBGL_lose_context'); e && e.loseContext(); } catch (_) {} }
    return { canvas, draw, dispose };
  }

  /** A blank, slowly changing canvas stream so the pipeline can load weights and compile before the camera exists. */
  function makeWarmStream() {
    const c = document.createElement('canvas'); c.width = OUT_W; c.height = OUT_H;
    const x = c.getContext('2d'); let n = 0;
    const paint = () => { x.fillStyle = (n++ & 1) ? '#555' : '#565656'; x.fillRect(0, 0, c.width, c.height); };
    paint();
    const timer = setInterval(paint, 66);
    const stream = c.captureStream(15);
    return { stream, stop() { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); } };
  }

  class LongpipeSegmentationProvider {
    constructor(opts) {
      opts = opts || {};
      this._backendPref = opts.backend || 'auto';   // 'auto' | 'webgpu' | 'webgl2' (testing only)
      this.label = 'Longpipe';
      this.costPerFrame = 0;
      this.current = 'Longpipe';
      this.__genesisLongpipeLocked = true;
      this.tier = TIERS.includes(opts.tier) ? opts.tier : savedTier();        // what was asked for ('auto' = upstream picks by measuring this device)
      this.resolvedTier = null;       // what upstream actually runs
      this.backend = null;            // 'webgpu' | 'webgl2'
      this.dtype = null;
      this.lastMs = 0;                // time segment() took (waiting for a fresh matte included)
      this.lastLagMs = null;          // age of the matte when read
      this.lastCoverage = null;       // 0..1 share of the frame the matte covers (sampled)
      this.errors = [];
      this._pipe = null; this._conv = null; this._out = null; this._warm = null;
      this._inStream = null; this._fatal = null;
      this._frames = 0; this._served = 0; this._lastFrameAt = 0; this._waiters = [];
      this._calls = 0; this._stopFrames = false;
    }

    initialize() {
      if (!this._init) this._init = this._initialize().catch((e) => { this._init = null; throw e; });
      return this._init;
    }

    async _initialize() {
      this._stopFrames = false; this._fatal = null;
      if (this._pipe) return this;
      if (!root.document) throw new Error('Longpipe needs a page (document) to run.');
      this._conv = makeConverter();
      const mod = await import(new URL(PIPE_URL, root.document.baseURI).href);
      this._warm = makeWarmStream();
      const opts = {
        background: 'matte',
        outputResolution: { w: OUT_W, h: OUT_H },
        weightsBaseUrl: new URL('models/longpipe/', root.document.baseURI).href,
        backend: this._backendPref,
        onError: (e) => this._onError(e),
        onRecovered: () => {},
      };
      if (this.tier !== 'auto') opts.preset = this.tier;
      this._pipe = new mod.EffectsPipeline(this._warm.stream, opts);
      let info;
      try { info = await this._pipe.ready; } catch (e) { this._cleanupPipe(); throw new Error('Longpipe could not start: ' + (e && e.message || e)); }
      if (this._fatal) { const f = this._fatal; this._cleanupPipe(); throw f; }
      if (!info || !info.backend || info.backend === 'none' || !info.preset) {
        this._cleanupPipe();
        throw new Error('Longpipe could not start a GPU backend (WebGPU and WebGL2 both unavailable or failed). Nothing was substituted.');
      }
      this.backend = info.backend === 'webgl' ? 'webgl2' : info.backend;
      this.dtype = info.dtype; this.resolvedTier = info.preset;
      const v = this._out = root.document.createElement('video');
      v.muted = true; v.playsInline = true; v.autoplay = true;
      v.setAttribute('aria-hidden', 'true');
      v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;';
      root.document.body.appendChild(v);
      v.srcObject = this._pipe.stream;
      this._watchFrames(v);
      try { await v.play(); } catch (_) { /* autoplay can wait for the first user gesture; frames still arrive once playing */ }
      return this;
    }

    _onError(e) {
      const msg = '[' + (e && e.type) + (e && e.fatal ? ' FATAL' : '') + '] ' + (e && e.message || '');
      this.errors.push(msg); if (this.errors.length > 20) this.errors.shift();
      if (e && e.fatal) this._fatal = new Error('Longpipe failed: ' + msg);
      else if (e && /no-backend|weights|model/i.test(String(e.type))) this._fatal = new Error('Longpipe failed: ' + msg);
    }

    _watchFrames(v) {
      const onFrame = () => {
        if (this._stopFrames) return;
        this._frames++; this._lastFrameAt = performance.now();
        const w = this._waiters; this._waiters = [];
        for (const r of w) r();
        v.requestVideoFrameCallback(onFrame);
      };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(onFrame);
      else { // very old browsers: poll currentTime
        let last = -1;
        this._poll = setInterval(() => { if (v.currentTime !== last) { last = v.currentTime; onFrame(); } }, 16);
      }
    }

    _nextFrame() {
      if (this._frames > this._served) { this._served = this._frames; return Promise.resolve(); }
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => {
          const i = this._waiters.indexOf(done); if (i >= 0) this._waiters.splice(i, 1);
          reject(new Error('Longpipe produced no new matte for ' + (FRAME_TIMEOUT_MS / 1000) + ' s (camera paused or the GPU pipeline stalled).' + (this.errors.length ? ' Last error: ' + this.errors[this.errors.length - 1] : '')));
        }, FRAME_TIMEOUT_MS);
        const done = () => { clearTimeout(t); this._served = this._frames; resolve(); };
        this._waiters.push(done);
      });
    }

    async _attach(video) {
      const s = video && video.srcObject instanceof MediaStream ? video.srcObject : (video && video.captureStream ? video.captureStream() : null);
      if (!s) throw new Error('Longpipe needs the live camera stream (video.srcObject).');
      if (s === this._inStream) return;
      await this._pipe.setInputStream(s);
      this._inStream = s;
      if (this._warm) { this._warm.stop(); this._warm = null; }
      this._served = this._frames;   // drop frames produced from the blank warm-up stream
    }

    async segment(video) {
      if (this._fatal) throw this._fatal;
      if (!this._pipe) throw new Error('Longpipe is not initialised.');
      const t0 = performance.now();
      await this._attach(video);
      await this._nextFrame();
      if (this._fatal) throw this._fatal;
      const lag = performance.now() - this._lastFrameAt;
      const sample = (this._calls++ % COVERAGE_EVERY) === 0;
      const cov = this._conv.draw(this._out, sample);
      if (cov != null) this.lastCoverage = cov;
      this.lastLagMs = Math.round(lag);
      this.lastMs = performance.now() - t0;
      return { segmentationMask: this._conv.canvas };
    }

    /** Switch the tier while running (upstream reloads its network). 'auto' = let upstream pick again. */
    async setTier(tier) {
      if (!TIERS.includes(tier)) throw new Error('Unknown Longpipe tier: ' + tier);
      if (!this._pipe) throw new Error('Longpipe is not initialised.');
      await this._pipe.setPreset(tier);
      this.tier = tier;
      try { const st = await this._pipe.getStats(); if (st && st.preset) this.resolvedTier = st.preset; } catch (_) {}
      if (tier !== 'auto') this.resolvedTier = tier;
    }

    async getStats() { try { return this._pipe ? await this._pipe.getStats() : null; } catch (_) { return null; } }

    _cleanupPipe() {
      this._stopFrames = true;
      try { this._pipe && this._pipe.destroy(); } catch (_) {}
      this._pipe = null;
      if (this._warm) { this._warm.stop(); this._warm = null; }
      if (this._poll) { clearInterval(this._poll); this._poll = null; }
      if (this._out) { try { this._out.srcObject = null; this._out.remove(); } catch (_) {} this._out = null; }
      if (this._conv) { this._conv.dispose(); this._conv = null; }
    }

    dispose() { this._cleanupPipe(); this._inStream = null; this._init = null; this.backend = null; this._frames = 0; this._served = 0; this._waiters = []; }
  }

  LongpipeSegmentationProvider.TIERS = TIERS;
  LongpipeSegmentationProvider.makeConverter = makeConverter;
  LongpipeSegmentationProvider.grayToPremultiplied = grayToPremultiplied;
  V.LongpipeSegmentationProvider = LongpipeSegmentationProvider;
  if (typeof module !== 'undefined' && module.exports) module.exports = { grayToPremultiplied, TIERS };
})(typeof window !== 'undefined' ? window : globalThis);
