#!/usr/bin/env node
/**
 * Mirror Longpipe's non-tier assets into models/longpipe/ and write models/longpipe/EXTRAS.json (bytes + SHA-256 + status).
 *   audio denoise: dfn.wasm, dfn_weights.pack, dfn_weights_int8.pack, rnnoise.wasm
 *   face touch-up: model_landmark_mesh.f16.bin (or .bin), face_topology.json, weight_mask.png
 * Needs cdn.longpipe.dev, so it runs in CI (.github/workflows/fetch-longpipe-weights.yml). Zero dependencies (Node 18+).
 * A file that cannot be fetched is recorded as "missing" and NOT stored: the app then shows an explicit error for that feature.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const BASE = 'https://cdn.longpipe.dev/models/v/0.0.5/';
const OUT = path.resolve(__dirname, '..', 'models', 'longpipe');
const FILES = [
  { f: 'dfn.wasm', feature: 'audio' }, { f: 'dfn_weights.pack', feature: 'audio' }, { f: 'dfn_weights_int8.pack', feature: 'audio' },
  { f: 'rnnoise.wasm', feature: 'audio' },
  { f: 'model_landmark_mesh.f16.bin', feature: 'touchup' }, { f: 'model_landmark_mesh.bin', feature: 'touchup', optional: true },
  { f: 'face_topology.json', feature: 'touchup' }, { f: 'weight_mask.png', feature: 'touchup' },
];
async function get(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url); if (r.status === 404) return null; if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { last = e; await new Promise((s) => setTimeout(s, 1000 * (i + 1))); }
  }
  throw new Error(url + ': ' + last.message);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const report = { source: BASE, files: {} };
  for (const { f, feature, optional } of FILES) {
    try {
      const buf = await get(BASE + f);
      if (!buf) { report.files[f] = { feature, status: 'missing' + (optional ? ' (optional)' : '') }; continue; }
      fs.writeFileSync(path.join(OUT, f), buf);
      report.files[f] = { feature, status: 'ok', bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
    } catch (e) { report.files[f] = { feature, status: 'error: ' + e.message }; }
  }
  fs.writeFileSync(path.join(OUT, 'EXTRAS.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
})().catch((e) => { console.error(e); process.exit(1); });
