/**
 * Genesis instant start (v1.02).
 *
 * Problem this fixes: Start Camera used to wait for a segmentation model to download and initialise, and for the first
 * mask to be computed, before the render loop drew anything. With UltraMatte as the default that meant minutes of a
 * black stage, and on phones the start path could fail outright (an EdgeTAM check against a MediaPipe base provider).
 *
 * New architecture (progressive, never blocking):
 *   1. Start returns at once. The stage draws the person over the chosen background on the very first tick, using a
 *      soft head-and-shoulders prior while the real engine warms up in the background.
 *   2. The real MediaPipe engine takes over with a short cross-fade (about 0.35 s). If it cannot load, it retries.
 *   3. Only after the live picture is stable does app.js's existing background upgrade probe the stronger engines
 *      (UltraMatte, Hybrid, PP-MattingV2, MODNet). A route is promoted only if its measured time fits the live budget.
 *
 * This file runs BEFORE app.js (flags.js loads it on the Studio page) and does not edit app.js. It is defensive: any
 * problem leaves the old behaviour in place. Kill switch: localStorage vs_instant = 0, or add ?instant=0 to the URL.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  if (V.InstantStart) return;

  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  let off = false;
  try { off = LS.get('vs_instant') === '0' || /[?&]instant=0(&|$)/.test(location.search); } catch (e) {}

  const INIT_WAIT_MS = 450;     // initialize() never holds Start longer than this
  const FADE_MS = 350;          // prior -> real mask cross-fade
  const SETTLE_MS = 2000;       // quiet period after the first real mask before heavy engines are probed
  const RETRY_MS = [1500, 5000, 12000];

  const state = {
    version: '1.02', enabled: !off, created: 0, segmentCalls: 0, priorFrames: 0, realFrames: 0,
    realReady: false, realMs: null, realFailed: null, gaveUp: false, lastSegAt: 0,
    firstSegAt: null, firstRealMaskAt: null
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let settleResolve = null;
  state.settled = new Promise((r) => { settleResolve = r; });
  let settleArmed = false;
  function armSettleFallback() {
    if (settleArmed) return; settleArmed = true;
    setTimeout(() => settleResolve && settleResolve(), 25000);   // a real engine that never arrives must not hold the upgrade forever
  }

  V.InstantStart = {
    version: state.version,
    enabled: !off,
    status() {
      const s = Object.assign({}, state); delete s.settled;
      s.sinceFirstSegMs = state.firstSegAt ? Math.round(performance.now() - state.firstSegAt) : null;
      return s;
    }
  };
  if (off) return;

  /* ---------- safe defaults (only when the person has not chosen) ---------- */
  try {
    // Desktop Start used to wait on MODNet first. Start on the light engine instead; the upgrade chain still promotes MODNet.
    if (LS.get('vs_quality_first') === null) LS.set('vs_quality_first', '0');
    // Automatic mode may promote UltraMatte / Hybrid / PP-MattingV2 (experimental in the registry), but only after they
    // load in the background and measure inside the live budget. Skipped on Save-Data or slow links to protect the data plan.
    const cn = navigator.connection || {};
    const thin = cn.saveData === true || /^(slow-2g|2g|3g)$/.test(cn.effectiveType || '');
    if (LS.get('vs_auto_experimental') === null && !thin) LS.set('vs_auto_experimental', '1');
  } catch (e) { /* defaults are a convenience only */ }

  /* ---------- soft head-and-shoulders prior ---------- */
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const priorCache = new Map();
  function drawPrior(w, h) {
    const c = mk(w, h), g = c.getContext('2d');
    try { g.filter = 'blur(' + Math.max(2, Math.round(h * 0.03)) + 'px)'; } catch (e) { /* soft edge is optional */ }
    g.fillStyle = '#fff';
    const cx = w / 2;
    const headRy = h * 0.235, headRx = Math.min(headRy * 0.8, w * 0.22);   // generous: a face must never be clipped
    const headCy = h * 0.4;
    g.beginPath(); g.ellipse(cx, headCy, headRx, headRy, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(cx - headRx * 0.55, headCy, headRx * 1.1, h * 0.4);          // neck
    const shRx = Math.min(w * 0.4, h * 0.95), shTop = h * 0.66;
    g.beginPath(); g.ellipse(cx, h * 1.04, shRx, h * 1.04 - shTop, 0, Math.PI, Math.PI * 2); g.fill();   // shoulders
    g.fillRect(cx - shRx, h * 0.98, shRx * 2, h * 0.1);                    // torso to the bottom edge
    return c;
  }
  function priorFor(video) {
    const vw = (video && (video.videoWidth || video.width)) || 640, vh = (video && (video.videoHeight || video.height)) || 480;
    const aspect = Math.min(3, Math.max(0.4, vw / vh));
    const w = aspect >= 1 ? 192 : Math.round(192 * aspect), h = aspect >= 1 ? Math.round(192 / aspect) : 192;
    const key = w + 'x' + h;
    let c = priorCache.get(key);
    if (!c) { c = drawPrior(w, h); priorCache.set(key, c); }
    return c;
  }

  /* ---------- instant provider (drop-in for MediaPipeSegmentationProvider) ---------- */
  const Real = V.MediaPipeSegmentationProvider;
  if (typeof Real !== 'function') { state.realFailed = 'base MediaPipe provider is not loaded; instant start inactive'; return; }

  class InstantMediaPipeProvider {
    constructor() {
      this.__instant = true;
      this.costPerFrame = 0;
      this._real = new Real();
      this._lowLight = true;
      this._quality = 'balanced';
      this._initP = null;
      this._ready = false;
      this._fadeAt = 0;
      this._out = null;
      state.created++;
    }
    get lowLightBoost() { return this._lowLight; }
    set lowLightBoost(v) { this._lowLight = v; try { this._real.lowLightBoost = v; } catch (e) {} }
    get backend() { return this._ready ? this._real.backend : 'instant'; }
    get label() { return this._ready ? this._real.label : 'MediaPipe (instant start, loading engine)'; }
    get impl() { return this._ready ? this._real.impl : null; }
    get current() { return this._ready ? this._real.current : null; }
    get order() { return this._real.order; }
    get model() { return this._ready ? this._real.model : null; }
    get modelSelection() { return this._ready ? this._real.modelSelection : null; }
    get lastBoostApplied() { return this._ready ? !!this._real.lastBoostApplied : false; }
    get lastCoverage() { return this._ready ? this._real.lastCoverage : null; }   // null = "no coverage signal": the stage reveals at once

    /** Never blocks Start: resolves when the real engine is ready or after INIT_WAIT_MS, whichever comes first. */
    initialize(quality) {
      if (quality) this._quality = quality;
      if (!this._initP) this._initP = this._boot();
      return Promise.race([this._initP.then(() => undefined), sleep(INIT_WAIT_MS)]);
    }
    async _boot() {
      const t0 = performance.now();
      for (let attempt = 0; attempt <= RETRY_MS.length && !this._ready; attempt++) {
        try {
          this._real.lowLightBoost = this._lowLight;
          await this._real.initialize(this._quality);
          this._ready = true;
          state.realReady = true; state.realFailed = null; state.realMs = Math.round(performance.now() - t0);
        } catch (e) {
          state.realFailed = String(e && e.message || e);
          if (attempt >= RETRY_MS.length) { state.gaveUp = true; break; }
          await sleep(RETRY_MS[attempt]);
        }
      }
    }
    async segment(video) {
      const now = performance.now();
      state.segmentCalls++; state.lastSegAt = now;
      if (state.firstSegAt === null) { state.firstSegAt = now; armSettleFallback(); }
      if (!this._ready) {
        state.priorFrames++;
        return { image: video, segmentationMask: priorFor(video) };
      }
      const r = await this._real.segment(video);
      const m = r && r.segmentationMask;
      if (!m) return r;
      state.realFrames++;
      if (!this._fadeAt) {
        this._fadeAt = performance.now(); state.firstRealMaskAt = this._fadeAt;
        setTimeout(() => settleResolve && settleResolve(), SETTLE_MS);
      }
      const t = (performance.now() - this._fadeAt) / FADE_MS;
      if (t >= 1) return r;
      const w = m.width || m.videoWidth, h = m.height || m.videoHeight;
      if (!(w > 0 && h > 0)) return r;
      if (!this._out || this._out.width !== w || this._out.height !== h) this._out = mk(w, h);
      const g = this._out.getContext('2d'), e = t * t * (3 - 2 * t);
      g.clearRect(0, 0, w, h);
      g.globalAlpha = 1 - e; g.drawImage(priorFor(video), 0, 0, w, h);
      g.globalAlpha = e; g.drawImage(m, 0, 0, w, h);
      g.globalAlpha = 1;
      try { if (typeof m.close === 'function') m.close(); } catch (_) {}   // we replaced it; release the original bitmap
      return { image: r.image, segmentationMask: this._out };
    }
    repair() { return this._ready && this._real.repair ? this._real.repair() : Promise.resolve(null); }
    confirmBackend() { try { if (this._real.confirmBackend) this._real.confirmBackend(); } catch (e) {} }
    dispose() { try { this._real.dispose(); } catch (e) {} this._ready = false; this._initP = null; }
  }

  V.MediaPipeSegmentationProviderOriginal = Real;
  V.MediaPipeSegmentationProvider = InstantMediaPipeProvider;

  /* ---------- engine router patches (matte-engines.js loads later, so intercept its assignment) ---------- */
  function patchMatte(me) {
    if (!me || me.__instantPatched) return;
    me.__instantPatched = true;
    const validate = me.validateProvider;
    if (typeof validate === 'function') {
      // A light instant provider must never be rejected for lacking EdgeTAM: that rejection used to abort Start on phones.
      me.validateProvider = function (engine, provider) {
        if (provider && provider.__instant) return true;
        return validate.apply(this, arguments);
      };
    }
    const ensure = me.ensureEngine;
    if (typeof ensure === 'function') {
      // While the live picture is still warming up, hold the heavy-engine dependency load so it cannot compete with it.
      me.ensureEngine = async function () {
        if (performance.now() - state.lastSegAt < 1500) await state.settled;
        return ensure.apply(this, arguments);
      };
    }
  }
  try {
    let cur = V.MatteEngines;
    Object.defineProperty(V, 'MatteEngines', {
      configurable: true, enumerable: true,
      get() { return cur; },
      set(v) { cur = v; try { patchMatte(v); } catch (e) {} }
    });
    if (cur) patchMatte(cur);
  } catch (e) { /* property is locked: the provider swap alone still gives an instant start */ }
})(typeof self !== 'undefined' ? self : this);