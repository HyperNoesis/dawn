/**
 * Longpipe weights loader for Genesis. Thin layer over VS.ModelStore (same-origin first, size check,
 * SHA-256 check, Cache Storage keyed by hash, works offline once cached).
 *
 *   const { buffer, info } = await VS.LongpipeWeights.load('xs', { onProgress });
 *   // buffer: ArrayBuffer ready for loadWeightsFromBinary(); info: { dtype, topLevel, hasFlow, hasFace }
 *
 * Errors are thrown, never swapped for another model. Integrity is mandatory: without crypto.subtle
 * (insecure context) it refuses to load rather than skip the hash check.
 */
(function (root) {
  'use strict';
  const TIERS = ['xs', 'small', 'medium', 'large', 'xl'];

  /** Pure. Reads the pack header like vendor/longpipe/src/utils/loadWeights.ts. */
  function inspectPack(buf) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (u8.length < 4) throw new Error('Longpipe weights too small');
    const n = new DataView(u8.buffer, u8.byteOffset, 4).getUint32(0, true);
    if (u8.length < 4 + n) throw new Error('Longpipe weights truncated (header)');
    const header = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n)));
    const topLevel = Object.keys(header).filter((k) => k !== '__dtype__');
    return { dtype: header.__dtype__ || 'f32', topLevel, hasFlow: topLevel.includes('flow'), hasFace: topLevel.includes('face') };
  }

  async function load(tier, opts) {
    if (!TIERS.includes(tier)) throw new Error('Unknown Longpipe tier: ' + tier);
    const store = root.VS && root.VS.ModelStore;
    if (!store) throw new Error('Longpipe weights need VS.ModelStore (js/providers/model-store.js)');
    if (!root.crypto || !root.crypto.subtle) throw new Error('Longpipe weights need a secure context (https) so their SHA-256 can be verified');
    const reg = await store.registry();
    const id = 'longpipe-' + tier;
    if (!reg.models[id]) throw new Error('Longpipe tier "' + tier + '" is not mirrored in models/registry.json (run the "Mirror Longpipe weights" workflow)');
    const { bytes, entry } = await store.load(id, opts);
    const file = entry.files[0];
    const u8 = bytes[file.local];
    const buffer = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    return { buffer, entry, info: inspectPack(buffer) };
  }

  const api = { TIERS, load, inspectPack };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.VS = root.VS || {};
  root.VS.LongpipeWeights = api;
})(typeof window !== 'undefined' ? window : globalThis);
