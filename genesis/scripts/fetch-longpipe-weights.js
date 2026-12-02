#!/usr/bin/env node
/**
 * Mirror Longpipe tier weights into models/longpipe/, verify them, and register them in models/registry.json.
 * Zero dependencies (Node 18+). Needs network access to cdn.longpipe.dev, so it runs in CI
 * (.github/workflows/fetch-longpipe-weights.yml) or on any machine with open internet.
 *
 *   node scripts/fetch-longpipe-weights.js                # xs, small, medium, large, xl (f16 packs)
 *   node scripts/fetch-longpipe-weights.js --tiers xs,small
 *   node scripts/fetch-longpipe-weights.js --max-mb 40    # tiers larger than this are measured but not stored in git
 *
 * For every tier it records: bytes, SHA-256, dtype, the top-level blobs in the pack (base/wrapper/flow/face) and
 * whether the f32 pack exists. Output: models/longpipe/INSPECT.json (facts) + registry.json entries "longpipe-<tier>".
 * Tiers that fail to download or parse are reported and NOT registered (no half-verified entries).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BASE = 'https://cdn.longpipe.dev/models/v/0.0.5/';
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'models', 'longpipe');
const REG_PATH = path.join(ROOT, 'models', 'registry.json');

function args(argv) {
  const a = { tiers: ['xs', 'small', 'medium', 'large', 'xl'], maxMb: 40 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--tiers') a.tiers = String(argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (argv[i] === '--max-mb') a.maxMb = Number(argv[++i]) || a.maxMb;
    else throw new Error('Unknown option: ' + argv[i]);
  }
  return a;
}

/** Pure: read the pack header exactly like vendor/longpipe/src/utils/loadWeights.ts. Exported for tests. */
function inspectPack(buf) {
  if (buf.length < 4) throw new Error('pack too small');
  const n = buf.readUInt32LE(0);
  if (buf.length < 4 + n) throw new Error('pack truncated (header)');
  const header = JSON.parse(buf.subarray(4, 4 + n).toString('utf8'));
  const dtype = header.__dtype__ || 'f32';
  const keys = Object.keys(header).filter((k) => k !== '__dtype__');
  return { dtype, topLevel: keys, hasFlow: keys.includes('flow'), hasFace: keys.includes('face'), headerBytes: n };
}

async function get(url, retries = 3) {
  let last;
  for (let i = 0; i < retries; i++) {
    try {
      const r = await fetch(url);
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { last = e; await new Promise((s) => setTimeout(s, 1000 * (i + 1))); }
  }
  throw new Error(url + ': ' + last.message);
}

async function head(url) {
  const r = await fetch(url, { method: 'HEAD' });
  return r.ok ? Number(r.headers.get('content-length') || 0) : null;
}

async function main() {
  const a = args(process.argv.slice(2));
  fs.mkdirSync(OUT, { recursive: true });
  const reg = JSON.parse(fs.readFileSync(REG_PATH, 'utf8'));
  const inspect = { source: BASE, fetchedAt: new Date().toISOString(), tiers: {} };
  let failed = 0;
  for (const tier of a.tiers) {
    const name = `model_${tier}.f16.bin`;
    try {
      const buf = await get(BASE + name);
      if (!buf) throw new Error('not found on CDN: ' + name);
      const info = inspectPack(buf);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      const f32Bytes = await head(BASE + `model_${tier}.bin`);
      const store = buf.length <= a.maxMb * 1e6;
      if (store) fs.writeFileSync(path.join(OUT, name), buf);
      inspect.tiers[tier] = { file: name, bytes: buf.length, sha256, stored: store, f32Bytes, ...info };
      if (store) {
        reg.models['longpipe-' + tier] = {
          title: `Longpipe ${tier} (f16)`, role: 'live-matte', runtime: 'longpipe-webgpu-webgl2', web: true,
          licence: 'MIT', commercial: true,
          verified: `mirrored from ${BASE}${name}; SHA-256 computed at mirror time; pack header parsed (blobs: ${info.topLevel.join(', ')}). Not yet run on a device.`,
          files: [{ file: name, local: 'longpipe/' + name, bytes: buf.length, sha256, url: BASE + name }],
        };
      }
      console.log(`${tier}: ${buf.length} B ${info.dtype} blobs=[${info.topLevel}] flow=${info.hasFlow} stored=${store}`);
    } catch (e) {
      failed++; inspect.tiers[tier] = { error: e.message };
      console.error(`${tier}: FAILED ${e.message}`);
    }
  }
  fs.writeFileSync(path.join(OUT, 'INSPECT.json'), JSON.stringify(inspect, null, 1) + '\n');
  fs.writeFileSync(REG_PATH, JSON.stringify(reg, null, 1) + '\n');
  process.exit(failed ? 1 : 0);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { inspectPack };
