/**
 * Longpipe Direct inside Studio: upstream's EffectsPipeline draws the whole picture (person + background) on the GPU,
 * exactly as direct.html does. Studio only lays its own overlays on top, so recording and Go Live work unchanged.
 * Features that need the cut-out itself (Studio Scene, layouts, brush, colour grade, A/B preview) use the matte route
 * instead (longpipe-provider.js). Errors are thrown, never hidden: upstream fails open to the raw camera, so any
 * pipeline failure here stops drawing rather than showing the room.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const PIPE_URL = 'vendor/longpipe/dist/longpipe-pipeline.js?v=41c6aeb';
  const TRIM_TOP = {};   // same as render-core.js

  /** Pure. Why the cut-out route is needed, or null when Longpipe can draw the whole picture. */
  function matteReason(s) {
    s = s || {};
    let forced = null; try { forced = root.localStorage.getItem('vs_lp_route'); } catch (_) {}
    if (forced === 'matte') return 'forced';
    if (s.sceneOn) return 'Studio Scene';
    if (s.layout && s.layout !== 'default') return 'presenter layout';
    if (s.brush) return 'manual brush';
    if (s.abPreview) return 'before/after preview';
    const g = s.grade;
    if (g && ((g.filter && g.filter !== 'none') || g.tint || g.skin > 0 || g.auto || g.lut || g.assistTint || (Number.isFinite(g.assistB) && Math.abs(g.assistB - 1) > 0.004))) return 'colour grade';
    return null;
  }

  /** Pure. Source rectangle that covers a dw x dh target without stretching. */
  function coverRect(sw, sh, dw, dh) {
    const k = Math.max(dw / sw, dh / sh), w = dw / k, h = dh / k;
    return { x: (sw - w) / 2, y: (sh - h) / 2, w, h };
  }

  /** Pure. 'contain' when filling the box would cut off more than an eighth of the picture. */
  function fitFor(pictureRatio, boxRatio) {
    if (!(pictureRatio > 0) || !(boxRatio > 0)) return 'cover';
    return Math.min(pictureRatio, boxRatio) / Math.max(pictureRatio, boxRatio) < 0.875 ? 'contain' : 'cover';
  }

  // A model picked on an earlier visit never carries over: Studio always starts on automatic, like Longpipe's own demo.
  try { root.localStorage.removeItem('vs_longpipe_tier'); } catch (_) {}

  // The better model offered above each one. 'large' is too heavy to offer.
  const NEXT = { xs: 'small', small: 'medium' };

  /**
   * Pure. Fed once a second with the finished frames per second. Says when to OFFER a better model (it never switches
   * on its own), and after the person has switched, when to go back because the device cannot keep up.
   */
  function advisor() {
    let good = 0, bad = 0, wait = 5, from = null, closed = false;
    const step = function (tier, fps, inputFps, running) {
      if (!running || wait > 0) { good = bad = 0; if (running) wait--; return null; }
      const target = Math.max(5, Math.min(30, inputFps || 30));
      if (from) {
        bad = fps < target * 0.67 ? bad + 1 : 0;
        if (bad < 5) return null;
        const back = from; from = null; closed = true; return { back };
      }
      if (closed || !NEXT[tier]) return null;
      good = fps >= target * 0.85 ? good + 1 : 0;
      if (good < 8) return null;
      closed = true; return { offer: NEXT[tier] };
    };
    step.accepted = (previous) => { from = previous; bad = 0; wait = 5; closed = true; };
    step.dismiss = () => { closed = true; };
    // A restarted camera is on automatic again: someone who had switched may be asked again.
    step.restart = () => { if (from) { from = null; closed = false; } good = bad = 0; wait = 5; };
    return step;
  }

  const imageCache = new Map();
  async function sceneImage(id, custom) {
    if (custom) return custom;
    if (!imageCache.has(id)) {
      imageCache.set(id, fetch(new URL('assets/environments/' + id.replace(/^video:/, 'video-') + '.jpg', root.document.baseURI).href)
        .then((r) => (r.ok ? r.blob().then((b) => createImageBitmap(b)) : null))
        .catch((e) => { imageCache.delete(id); throw new Error('Could not load the background picture (' + e.message + ').'); }));
    }
    return imageCache.get(id);
  }

  /** Background at CAMERA size, laid out so that Studio's zoom/pan crop of the finished picture shows it exactly once, unstretched. */
  async function buildBackground(o) {
    const c = root.document.createElement('canvas'); c.width = o.vw; c.height = o.vh;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = o.moving ? 'low' : 'high';
    const img = await sceneImage(o.id, o.custom);
    const paint = (r) => {
      if (img) {
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        const trim = !o.custom && TRIM_TOP[o.id] && ih > TRIM_TOP[o.id] * 4 ? TRIM_TOP[o.id] : 0;
        const s = coverRect(iw, ih - trim, r.sw, r.sh);
        x.drawImage(img, s.x, s.y + trim, s.w, s.h, r.sx, r.sy, r.sw, r.sh);
      } else {
        const g = x.createLinearGradient(0, r.sy, 0, r.sy + r.sh);
        const col = o.colors && o.colors.length > 1 ? o.colors : ['#22232b', '#0c0c0f'];
        g.addColorStop(0, col[0]); g.addColorStop(1, col[col.length - 1]);
        x.fillStyle = g; x.fillRect(r.sx, r.sy, r.sw, r.sh);
      }
    };
    paint({ sx: 0, sy: 0, sw: o.vw, sh: o.vh });
    if (o.crop) paint(o.crop);
    return createImageBitmap(c);
  }

  class LongpipeDirect {
    constructor() {
      this.pipe = null; this.video = null; this.stream = null; this.info = null;
      this.errors = []; this.fatal = null; this.frames = 0; this.bgKey = null;
      this._gen = 0; this._starting = null; this._bgBusy = false; this._bgAt = 0;
    }
    active(stream) { return !!this.pipe && this.stream === stream; }
    /** Starts the pipeline on the live camera stream. bg = { key, build() -> Promise<ImageBitmap> }. */
    start(stream, tier, bg) {
      if (this._starting) return this._starting;
      this.stop();
      const gen = this._gen;
      const run = (async () => {
        const mod = await import(new URL(PIPE_URL, root.document.baseURI).href);
        const image = await bg.build();
        if (gen !== this._gen) return false;
        const track = stream.getVideoTracks()[0];
        if (!track) throw new Error('The camera has no video track.');
        const opts = { background: { image }, weightsBaseUrl: new URL('models/longpipe/', root.document.baseURI).href, onError: (e) => { if (gen === this._gen) this._onError(e); } };
        if (tier && tier !== 'auto') opts.preset = tier;
        const pipe = this.pipe = new mod.EffectsPipeline(new MediaStream([track]), opts);
        const v = this.video = root.document.createElement('video');
        v.muted = true; v.playsInline = true; v.autoplay = true; v.setAttribute('aria-hidden', 'true');
        v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;';
        root.document.body.appendChild(v);
        v.srcObject = pipe.stream;
        v.play().catch(() => {});
        let timer;
        const info = await Promise.race([pipe.ready, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('Longpipe was not ready after 150 seconds.')), 150000); })]).finally(() => clearTimeout(timer));
        if (gen !== this._gen) return false;
        if (this.fatal) throw this.fatal;
        if (!info || !info.backend || info.backend === 'none') throw new Error('Longpipe could not start a GPU backend (WebGPU and WebGL2 both unavailable or failed).');
        this.info = info; this.stream = stream; this.bgKey = bg.key;
        // frames queued before the model was ready may be the plain camera: skip them
        for (let i = 0; i < 3; i++) if (!(await this.nextFrame(5000))) return false;
        if (!tier || tier === 'auto') this._watch(pipe, gen);
        return true;
      })();
      this._starting = run.catch((e) => { if (gen === this._gen) { const errs = this.errors.slice(); this.stop(); this.errors = errs; } throw e; }).finally(() => { if (gen === this._gen) this._starting = null; });
      return this._starting;
    }
    _watch(pipe, gen) {
      // one advisor per page, so "Not now" holds after the camera restarts
      const step = this._advisor || (this._advisor = advisor());
      step.restart();
      let busy = false;
      const swap = async (tier) => { await pipe.setPreset(tier); if (gen === this._gen) this.info = Object.assign({}, this.info, { preset: tier }); };
      this._timer = setInterval(async () => {
        if (gen !== this._gen || busy) return;
        busy = true;
        try {
          const st = await pipe.getStats();
          const say = gen === this._gen && st ? step(st.preset, st.fps, st.inputFps, st.status === 'running' && !root.document.hidden && !(this.isBusy && this.isBusy())) : null;
          if (say && say.back) { await swap(say.back); if (this.onBack) this.onBack(); }
          if (say && say.offer && this.onOffer) {
            const previous = st.preset;
            this.onOffer(async () => { await swap(say.offer); step.accepted(previous); }, () => step.dismiss());
          }
        } catch (e) { this.errors.push('quality: ' + (e && e.message || e)); }   // the current model keeps running
        busy = false;
      }, 1000);
    }
    _onError(e) {
      const msg = '[' + (e && e.type) + (e && e.fatal ? ' FATAL' : '') + '] ' + ((e && e.message) || '');
      this.errors.push(msg); if (this.errors.length > 20) this.errors.shift();
      // When the GPU or worker drops, upstream shows the raw camera while it recovers. Hide it and restart instead: the room is private.
      // ('destroyed' is our own stop, not a failure.)
      const lost = e && /backend-lost|worker-crash/.test(String(e.type)) && !/destroyed/i.test(String(e.message));
      if (lost && this.video) this.video.style.setProperty('visibility', 'hidden', 'important');
      if (e && (lost || e.fatal || /no-backend|weights|model/i.test(String(e.type)))) this.fatal = new Error('Longpipe failed: ' + msg);
    }
    /** Resolves true on the next finished picture, false if the pipeline was stopped; throws on failure or stall. */
    nextFrame(timeoutMs) {
      const v = this.video, gen = this._gen;
      return new Promise((resolve, reject) => {
        if (this.fatal) return reject(this.fatal);
        if (!v) return resolve(false);
        let done = false;
        if (v.paused) v.play().catch(() => {});
        const from = v.currentTime;
        const finish = (fn, a) => { if (done) return; done = true; clearTimeout(t); clearInterval(poll); fn(a); };
        const got = () => { if (gen !== this._gen) return finish(resolve, false); if (this.fatal) return finish(reject, this.fatal); this.frames++; finish(resolve, true); };
        const limit = timeoutMs || (this.frames ? 8000 : 30000);
        const stalled = () => {
          if (gen === this._gen && root.document && root.document.hidden) { t = setTimeout(stalled, limit); return; }
          if (gen !== this._gen) return finish(resolve, false); finish(reject, this.fatal || new Error('Longpipe produced no new picture (camera paused or GPU stalled).' + (this.errors.length ? ' Last error: ' + this.errors[this.errors.length - 1] : ''))); };
        let t = setTimeout(stalled, limit);
        let poll = null;
        if (v.requestVideoFrameCallback) { v.requestVideoFrameCallback(got); poll = setInterval(() => { if (gen !== this._gen) finish(resolve, false); }, 100); }
        else poll = setInterval(() => { if (v.currentTime !== from) got(); }, 15);
      });
    }
    /** Shows Longpipe's own output video in the preview, exactly like direct.html (the browser plays pipeline.stream; no copying per frame). */
    mount(afterEl) {
      const v = this.video; if (!v || v.dataset.mounted || !afterEl) return;
      v.dataset.mounted = '1'; v.className = 'lp-direct-video';
      v.style.cssText = 'position:absolute;object-fit:cover;opacity:1;pointer-events:none;background:#000;';
      v.style.setProperty('display', 'block', 'important'); v.style.setProperty('visibility', 'visible', 'important');
      afterEl.insertAdjacentElement('afterend', v);
      const fit = () => { this._after = afterEl; v.style.left = afterEl.offsetLeft + 'px'; v.style.top = afterEl.offsetTop + 'px'; v.style.width = afterEl.offsetWidth + 'px'; v.style.height = afterEl.offsetHeight + 'px'; v.style.borderRadius = getComputedStyle(afterEl).borderRadius; };
      fit();
      if (root.ResizeObserver) { this._ro = new root.ResizeObserver(fit); this._ro.observe(afterEl); this._ro.observe(afterEl.parentElement); }
      v.play().catch(() => {});
    }
    /** Shows the same part of the picture that is recorded (zoom and position). */
    frame(crop, vw, vh) {
      const v = this.video; if (!v || !v.videoWidth || !vw || !vh) return;
      const kx = v.videoWidth / vw, ky = v.videoHeight / vh, n = (a) => Math.max(0, Math.round(a)) + 'px';
      const box = 'inset(' + [n(crop.sy * ky), n((vw - crop.sx - crop.sw) * kx), n((vh - crop.sy - crop.sh) * ky), n(crop.sx * kx)].join(' ') + ')';
      if (box !== v.style.objectViewBox) v.style.objectViewBox = box;
      const el = this._after; if (!el || !el.offsetHeight) return;
      const how = fitFor(crop.sw / crop.sh, el.offsetWidth / el.offsetHeight);
      if (how === this._how) return;
      this._how = how;
      v.style.objectFit = how;
      // Studio's own canvases (preview with titles, drawing, guides) must line up with the video.
      for (const c of el.parentElement.querySelectorAll('canvas')) c.style.setProperty('object-fit', how, 'important');
    }
    /** Hides the bare video while Studio's canvas (picture plus titles) is the preview. */
    cover(hidden) { if (this.video) this.video.style.opacity = hidden ? '0' : '1'; }
    /** Changes the background without blocking the frame loop; at most 4 changes a second. */
    setBackground(bg) {
      if (!this.pipe || !this.info || this._bgBusy || bg.key === this.bgKey || Date.now() - this._bgAt < (bg.gap || 250)) return;
      this._bgBusy = true; this._bgAt = Date.now();
      const pipe = this.pipe, gen = this._gen;
      bg.build().then((image) => (gen === this._gen ? pipe.setBackground({ image }) : null))
        .then(() => { if (gen === this._gen) this.bgKey = bg.key; })
        .catch((e) => { if (gen === this._gen) { this.errors.push('background: ' + (e && e.message || e)); this.bgKey = bg.key; if (V.reportError) V.reportError('Background change failed: ' + (e && e.message || e)); } })
        .finally(() => { this._bgBusy = false; });
    }
    async getStats() { try { return this.pipe ? await this.pipe.getStats() : null; } catch (_) { return null; } }
    stop() {
      this._gen++; this._starting = null;
      clearInterval(this._timer); this._timer = null;
      if (this.onGone) this.onGone();
      if (this._ro) { try { this._ro.disconnect(); } catch (_) {} this._ro = null; }
      try { this.pipe && this.pipe.destroy(); } catch (_) {}
      if (this.video) { try { this.video.srcObject = null; this.video.remove(); } catch (_) {} }
      this.pipe = null; this.video = null; this.stream = null; this.info = null; this.bgKey = null; this.fatal = null; this.errors = []; this.frames = 0; this._bgBusy = false; this._how = null; this._after = null;
    }
  }

  V.LongpipeDirect = LongpipeDirect;
  LongpipeDirect.matteReason = matteReason;
  LongpipeDirect.coverRect = coverRect;
  LongpipeDirect.buildBackground = buildBackground;
  if (typeof module !== 'undefined' && module.exports) module.exports = { matteReason, coverRect, fitFor, advisor };
})(typeof window !== 'undefined' ? window : globalThis);
