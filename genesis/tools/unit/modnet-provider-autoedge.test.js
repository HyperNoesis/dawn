'use strict';
const assert = require('assert');
// Drives the real provider with mocked DOM/ORT and a fake clock: slow masks must shrink the input, and the size must be remembered.
function mkCanvas() { const c = { width: 0, height: 0, getContext() { return { filter: 'none', drawImage() {}, getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4).fill(128), width: w, height: h }; }, createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; }, putImageData() {}, clearRect() {} }; } }; return c; }
const store = {};
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
global.document = { createElement: mkCanvas };
global.window = global; Object.defineProperty(global, 'navigator', { value: { userAgent: 'test-phone', gpu: undefined }, configurable: true });
global.self = global;
require('../../js/providers/perf-profile.js');
let clock = 0, fake = 1200; Object.defineProperty(global, 'performance', { value: { now: () => clock }, configurable: true });
global.ort = { Tensor: class { constructor(t, d, dims) { this.data = d; this.dims = dims; } } };
require('../../js/providers/modnet-provider.js');
const P = new window.VS.MODNetSegmentationProvider();
P.useRoi = false; P.__genesisModnetLocked = true; P.longEdge = 512;
P.session = { run: async (f) => { clock += fake; const t = f.input; const [, , h, w] = t.dims; return { output: new ort.Tensor('float32', new Float32Array(h * w).fill(1), [1, 1, h, w]) }; } };
(async () => {
  const v = { videoWidth: 1280, videoHeight: 720 };
  const seen = [];
  for (let i = 0; i < 12; i++) { await P.segment(v); seen.push(P.longEdge); }
  assert.ok(P.longEdge < 512, 'slow phone leaves 512 (saw ' + seen.join(',') + ')');
  assert.ok(JSON.parse(store.vs_modnet_edge).edge === P.longEdge, 'size remembered');
  // a locked-off provider never moves
  const Q = new window.VS.MODNetSegmentationProvider(); Q.useRoi = false; Q.longEdge = 512; Q.session = P.session;
  for (let i = 0; i < 12; i++) await Q.segment(v);
  assert.strictEqual(Q.longEdge, 512, 'unlocked provider is untouched');
  // a new session on the same device starts from the remembered size
  const R = new window.VS.MODNetSegmentationProvider(); R.useRoi = false; R.__genesisModnetLocked = true; R.longEdge = 512; R.session = P.session; fake = 30;
  await R.segment(v); assert.strictEqual(R.longEdge, P.longEdge, 'restored saved size');
  console.log('modnet-provider-autoedge: all assertions passed (' + seen.join(' > ') + ')');
})().catch((e) => { console.error(e); process.exit(1); });
