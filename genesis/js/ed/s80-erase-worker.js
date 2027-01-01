/* LaMa object removal, off the main thread. Model: OpenCV Zoo inpainting_lama (Apache-2.0), fetched once, checked by
   SHA-256 and kept in the models cache. The picture never leaves the device.
   In:  {id, url, sha, image: Float32Array 1x3x512x512 (0..1), mask: Float32Array 1x1x512x512 (1 = remove)}
   Out: {id, progress} ... {id, out: Float32Array 3x512x512 (0..255)} or {id, error} */
'use strict';
const CACHE = 'genesis-models-v1';
let session = null;

async function model(url, sha, progress) {
  const store = self.caches ? await caches.open(CACHE).catch(() => null) : null;
  const kept = store && await store.match(url);
  if (kept) return new Uint8Array(await kept.arrayBuffer()); // checked before it was stored
  const r = await fetch(url, { credentials: 'omit' });
  if (!r.ok) throw new Error('download');
  const total = +r.headers.get('content-length') || 92591623, reader = r.body.getReader(), parts = [];
  let got = 0, shown = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    const pc = Math.min(99, Math.floor(got / total * 100));
    if (pc !== shown) progress(shown = pc);
  }
  const all = new Uint8Array(got);
  parts.reduce((at, p) => { all.set(p, at); return at + p.length; }, 0);
  const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', all))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex !== sha) throw new Error('download');
  if (store) await store.put(url, new Response(all, { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => {});
  return all;
}

self.onmessage = async (e) => {
  const { id, url, sha, image, mask } = e.data;
  try {
    if (!session) {
      const bytes = await model(url, sha, (progress) => self.postMessage({ id, progress }));
      self.postMessage({ id, progress: 100 });
      if (!self.ort) importScripts('../../vendor/ort/ort.min.js');
      const base = new URL('../../vendor/ort/ort-wasm-simd-threaded', self.location.href).href;
      ort.env.wasm.wasmPaths = { mjs: base + '.js', wasm: base + '.wasm' };
      if (self.crossOriginIsolated) ort.env.wasm.numThreads = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
      session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
    }
    const res = await session.run({ image: new ort.Tensor('float32', image, [1, 3, 512, 512]), mask: new ort.Tensor('float32', mask, [1, 1, 512, 512]) });
    const out = new Float32Array(res.output.data);
    self.postMessage({ id, out }, [out.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
