/**
 * NativeMattingProvider: MODNet running NATIVELY on the phone (LiteRT, GPU delegate when it is faster) through the Capacitor plugin
 * "GenesisMatting" (android/app/src/main/java/app/genesis/studio/GenesisMattingPlugin.java). Only exists inside the Android app.
 *
 * Same contract as the other providers: initialize(), segment(video) -> { image, segmentationMask }, dispose(), label, costPerFrame.
 * The frame is stretched to 256x256 (the converted model has a fixed input), the mask comes back 256x256 and is stretched back by the compositor.
 * Flags: __genesisPhoneLite = true so the existing "no raw camera" and error-banner rules apply; __genesisNative = true for naming.
 * NOT verified on a real phone yet: the first Diagnostics report shows delegate, gpuMs and cpuMs (what the phone itself measured at load).
 */
(function () {
  'use strict';
  const SIZE = 256;

  function bytesToB64(u8) {
    let s = '';
    const CH = 0x8000;
    for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    return btoa(s);
  }
  function b64ToBytes(b64) {
    const s = atob(b64), n = s.length, u8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }

  class NativeMattingProvider {
    constructor() {
      this.__genesisPhoneLite = true;
      this.__genesisNative = true;
      this.label = 'MODNet · native (loading)';
      this.costPerFrame = 0;
      this.lastCoverage = null;
      this.delegate = 'none';
      this.loadInfo = null;
      this.lastNativeMs = 0;
      this.lastBridgeMs = 0;
      this._plugin = null;
      this._in = document.createElement('canvas'); this._in.width = SIZE; this._in.height = SIZE;
      this._inCtx = this._in.getContext('2d', { willReadFrequently: true });
      this._out = document.createElement('canvas'); this._out.width = SIZE; this._out.height = SIZE;
      this._outCtx = this._out.getContext('2d');
      this._outImg = this._outCtx.createImageData(SIZE, SIZE);
      this._rgb = new Uint8Array(SIZE * SIZE * 3);
    }

    /** True only inside the Android app with the plugin compiled in. */
    static available() {
      try {
        const C = window.Capacitor;
        return !!(C && C.isNativePlatform && C.isNativePlatform() && C.isPluginAvailable && C.isPluginAvailable('GenesisMatting'));
      } catch (e) { return false; }
    }

    async initialize() {
      const C = window.Capacitor;
      this._plugin = C.registerPlugin('GenesisMatting');
      const info = await this._plugin.load();
      if (!info || !info.ok) throw new Error('Native matting did not start.');
      this.loadInfo = info;
      this.delegate = info.delegate;
      this.label = 'MODNet · native ' + (info.delegate === 'gpu' ? 'GPU' : 'CPU');
    }

    async segment(videoElement) {
      if (!this._plugin) throw new Error('Native matting is not initialised.');
      this._inCtx.drawImage(videoElement, 0, 0, SIZE, SIZE);
      const px = this._inCtx.getImageData(0, 0, SIZE, SIZE).data;
      const rgb = this._rgb;
      for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2]; }
      const t0 = performance.now();
      const res = await this._plugin.segment({ rgb: bytesToB64(rgb) });
      this.lastBridgeMs = performance.now() - t0;
      this.lastNativeMs = res.inferMs || 0;
      const alpha = b64ToBytes(res.mask);
      if (alpha.length !== SIZE * SIZE) throw new Error('Native matting returned a mask of the wrong size.');
      const d = this._outImg.data;
      let sum = 0;
      for (let i = 0, p = 0; i < alpha.length; i++, p += 4) { d[p] = 255; d[p + 1] = 255; d[p + 2] = 255; d[p + 3] = alpha[i]; sum += alpha[i]; }
      this._outCtx.putImageData(this._outImg, 0, 0);
      const cov = sum / (255 * alpha.length);
      this.lastCoverage = this.lastCoverage === null ? cov : this.lastCoverage * 0.6 + cov * 0.4;
      const bitmap = await createImageBitmap(this._out);
      return { image: videoElement, segmentationMask: bitmap };
    }

    dispose() { /* the native interpreter stays loaded for the app session so a restart is instant */ }
  }

  window.VS = window.VS || {};
  window.VS.NativeMattingProvider = NativeMattingProvider;
})();
