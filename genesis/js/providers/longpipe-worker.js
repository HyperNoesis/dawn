/* Genesis Longpipe worker — official Longpipe model-layer API, pinned to 0.0.23. */
let API = null;
let backend = null;
let input = null;
let model = null;
let weights = null;
let activeTier = null;
let activePortrait = null;
let activeBackend = null;
let inFlight = false;
const WEIGHTS_CACHE = 'genesis-longpipe-weights-v0.0.5';
const DEFAULT_WEIGHTS = 'https://cdn.longpipe.dev/models/v/0.0.5/';

function sendError(id, error) {
  self.postMessage({ type: 'error', id, message: String(error && error.message || error) });
}
async function loadApi() {
  if (API) return API;
  // The package exposes the alpha-producing model layer as a distinct entry.
  API = await import('https://esm.sh/longpipe@0.0.23/model?bundle');
  const required = ['WebGPUBackend', 'WebGLBackend', 'TierModel', 'TIER_CONFIG', 'loadWeightsFromBinary'];
  const missing = required.filter((name) => !API[name]);
  if (missing.length) throw new Error('Longpipe model entry is missing exports: ' + missing.join(', '));
  return API;
}
async function getWeights(tier, useF16) {
  const name = 'model_' + tier + (useF16 ? '.f16' : '') + '.bin';
  const url = DEFAULT_WEIGHTS + name;
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(WEIGHTS_CACHE);
      const cached = await cache.match(url);
      if (cached) return await cached.arrayBuffer();
      let response = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (!response.ok && useF16) return getWeights(tier, false);
      if (!response.ok) throw new Error('Model weights request failed: HTTP ' + response.status);
      const copy = response.clone();
      const buffer = await response.arrayBuffer();
      try { await cache.put(url, copy); } catch (e) {}
      return buffer;
    } catch (error) {
      if (/HTTP 404/.test(String(error && error.message || error)) && useF16) return getWeights(tier, false);
      throw error;
    }
  }
  let response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!response.ok && useF16) return getWeights(tier, false);
  if (!response.ok) throw new Error('Model weights request failed: HTTP ' + response.status);
  return response.arrayBuffer();
}
function tierConfig(tier, portrait) {
  const base = API.TIER_CONFIG[tier];
  if (!base) throw new Error('Unsupported Longpipe tier: ' + tier);
  // Match Longpipe's own Renderer.orientRes(): the five networks are fully
  // convolutional, so portrait canvases transpose both canvas and base sizes.
  const transpose = portrait;
  const orient = (r) => transpose ? { w: r.h, h: r.w } : { w: r.w, h: r.h };
  return Object.assign({}, base, {
    canvasRes: orient(base.canvasRes),
    baseRes: orient(base.baseRes)
  });
}
async function destroyGraph() {
  const old = backend;
  backend = null; input = null; model = null; activeBackend = null;
  if (old && old.destroy) {
    try { old.destroy(); } catch (e) {}
  }
}
async function createGraph(tier, portrait) {
  await destroyGraph();
  const cfg = tierConfig(tier, portrait);
  const canvas = new OffscreenCanvas(cfg.canvasRes.w, cfg.canvasRes.h);
  let created = null;
  let backendName = null;
  let f16 = false;

  // WebGPU is preferred. If adapter/device/shader setup fails, retry with a
  // fresh canvas and WebGL2 rather than leaving a half-initialised context.
  try {
    if (await API.WebGPUBackend.isAvailable()) {
      f16 = await API.WebGPUBackend.hasF16Support();
      const gpuCanvas = new OffscreenCanvas(cfg.canvasRes.w, cfg.canvasRes.h);
      created = await API.WebGPUBackend.create({ canvas: gpuCanvas, dtype: f16 ? 'f16' : 'f32' });
      backendName = 'WebGPU';
    }
  } catch (error) {
    try { created && created.destroy && created.destroy(); } catch (e) {}
    created = null;
    backendName = null;
  }
  if (!created) {
    try {
      if (!API.WebGLBackend.isAvailable()) throw new Error('WebGL2 with EXT_color_buffer_float is unavailable.');
      const glCanvas = new OffscreenCanvas(cfg.canvasRes.w, cfg.canvasRes.h);
      created = API.WebGLBackend.create({ canvas: glCanvas, dtype: 'f32' });
      backendName = 'WebGL2';
      f16 = false;
    } catch (error) {
      throw new Error('Neither Longpipe WebGPU nor WebGL2 could be initialised: ' + (error && error.message || error));
    }
  }

  try {
    const baseUrl = API.DEFAULT_WEIGHTS_BASE_URL || DEFAULT_WEIGHTS;
    let buffer;
    try {
      const file = 'model_' + tier + (f16 ? '.f16' : '') + '.bin';
      const url = baseUrl + file;
      let response;
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(WEIGHTS_CACHE);
        response = await cache.match(url);
        if (!response) {
          response = await fetch(url, { mode: 'cors', credentials: 'omit' });
          if (!response.ok && f16) {
            f16 = false;
            const fallbackUrl = baseUrl + 'model_' + tier + '.bin';
            response = await fetch(fallbackUrl, { mode: 'cors', credentials: 'omit' });
            if (response.ok) {
              try { await cache.put(fallbackUrl, response.clone()); } catch (e) {}
            }
          } else if (response.ok) {
            try { await cache.put(url, response.clone()); } catch (e) {}
          }
        }
      } else {
        response = await fetch(url, { mode: 'cors', credentials: 'omit' });
        if (!response.ok && f16) {
          f16 = false;
          response = await fetch(baseUrl + 'model_' + tier + '.bin', { mode: 'cors', credentials: 'omit' });
        }
      }
      if (!response || !response.ok) throw new Error('Longpipe model weights could not be downloaded (' + (response ? response.status : 'no response') + ').');
      buffer = await response.arrayBuffer();
    } catch (error) {
      throw new Error('Longpipe weights failed to load: ' + (error && error.message || error));
    }
    const w = API.loadWeightsFromBinary(buffer);
    const candidate = await API.WebGPUBackend.isAvailable().catch(() => false) && backendName === 'WebGPU'
      ? created : created;
    const x = candidate.ops.Input(cfg.canvasRes.h, cfg.canvasRes.w);
    const net = new API.TierModel(candidate, x.output, w.base, w.wrapper, cfg.wrapper, cfg.base);
    backend = candidate;
    input = x;
    model = net;
    weights = w;
    activeTier = tier;
    activePortrait = portrait;
    activeBackend = backendName;
    self.postMessage({ type: 'progress', progress: 1, message: 'Longpipe ' + tier.toUpperCase() + ' is ready (' + backendName + ').' });
    return { tier, backend: backendName, width: cfg.canvasRes.w, height: cfg.canvasRes.h };
  } catch (error) {
    try { created && created.destroy && created.destroy(); } catch (e) {}
    throw error;
  }
}
async function handleInit(message) {
  const api = await loadApi();
  const portrait = false;
  const tier = message.tier || 'xs';
  await createGraph(tier, portrait);
  return { backend: activeBackend, tier: activeTier };
}
async function handleSegment(message) {
  if (inFlight) throw new Error('Longpipe worker received overlapping inference requests.');
  if (!backend || !input || !model) throw new Error('Longpipe model graph is not ready.');
  inFlight = true;
  const bitmap = message.bitmap;
  if (!bitmap) { inFlight = false; throw new Error('Longpipe worker received no frame bitmap.'); }
  try {
    const portrait = bitmap.height > bitmap.width;
    if (portrait !== activePortrait) await createGraph(activeTier || 'xs', portrait);
    const started = performance.now();
    input.setSource(bitmap);
    input.run();
    model.run();
    const data = await backend.readback(model.output);
    const width = model.output.w, height = model.output.h;
    const alpha = new Uint8Array(width * height);
    let coverage = 0;
    for (let i = 0; i < alpha.length; i++) {
      const value = Math.max(0, Math.min(1, Number(data[i * 4]) || 0));
      const a = Math.round(value * 255);
      alpha[i] = a;
      if (a > 16) coverage++;
    }
    const modelMs = performance.now() - started;
    self.postMessage({
      type: 'result',
      id: message.id,
      width,
      height,
      sourceWidth: bitmap.width,
      sourceHeight: bitmap.height,
      alpha,
      coverage: alpha.length ? coverage / alpha.length : 0,
      modelMs,
      tier: activeTier,
      backend: activeBackend
    }, [alpha.buffer]);
  } finally {
    try { bitmap.close(); } catch (e) {}
    inFlight = false;
  }
}
self.onmessage = async (event) => {
  const message = event.data || {};
  const id = message.id;
  try {
    if (message.type === 'init') {
      const result = await handleInit(message);
      self.postMessage(Object.assign({ type: 'result', id }, result));
    } else if (message.type === 'segment') {
      await handleSegment(message);
    } else if (message.type === 'reset') {
      self.postMessage({ type: 'result', id, reset: true });
    } else if (message.type === 'dispose') {
      await destroyGraph();
      try { self.close(); } catch (e) {}
    } else {
      throw new Error('Unknown Longpipe worker request: ' + message.type);
    }
  } catch (error) {
    sendError(id, error);
  }
};
