// Fetches the pinned, self-contained Longpipe model-layer ESM bundle into vendor/.
// Versioned URL is immutable (0.0.23). The worker prefers this same-origin copy;
// its CDN import is retained only as a visible fallback if a build cannot vendor it.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const destDir = path.join(root, 'vendor', 'longpipe');
const dest = path.join(destDir, 'model.js');
const urls = [
  'https://cdn.jsdelivr.net/npm/longpipe@0.0.23/dist/model.js',
  'https://unpkg.com/longpipe@0.0.23/dist/model.js'
];
const required = [
  'WebGPUBackend', 'WebGLBackend', 'TierModel', 'TIER_CONFIG',
  'loadWeightsFromBinary', 'DEFAULT_WEIGHTS_BASE_URL'
];

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(url + ' returned HTTP ' + response.status);
  const text = await response.text();
  if (text.length < 10000) throw new Error('bundle is unexpectedly small (' + text.length + ' bytes)');
  const missing = required.filter((name) => !text.includes(name));
  if (missing.length) throw new Error('bundle missing required exports: ' + missing.join(', '));
  return text;
}

(async () => {
  fs.mkdirSync(destDir, { recursive: true });
  let bundle = null, failure = null, source = null;
  for (const url of urls) {
    try { bundle = await fetchText(url); source = url; break; }
    catch (error) { failure = error; }
  }
  if (!bundle) {
    if (fs.existsSync(dest)) {
      console.warn('vendor-longpipe: keeping previously verified bundle; refresh failed: ' + (failure && failure.message || failure));
      return;
    }
    console.warn('vendor-longpipe: bundle not vendored (' + (failure && failure.message || failure) + '); worker will try the pinned ESM CDN fallback at runtime.');
    return;
  }
  const tmp = dest + '.tmp';
  fs.writeFileSync(tmp, bundle, 'utf8');
  fs.renameSync(tmp, dest);
  const sha256 = crypto.createHash('sha256').update(bundle).digest('hex');
  fs.writeFileSync(path.join(destDir, 'MODEL_BUNDLE.txt'),
    'Longpipe model-layer JavaScript bundle\n' +
    'Package: longpipe@0.0.23\n' +
    'Source: ' + source + '\n' +
    'SHA-256: ' + sha256 + '\n' +
    'This file contains SDK code only; model weights are downloaded separately from the versioned Longpipe CDN and cached by the worker.\n',
    'utf8');
  console.log('vendor-longpipe: longpipe@0.0.23 ready (' + Buffer.byteLength(bundle) + ' bytes, sha256 ' + sha256 + ')');
})().catch((error) => {
  console.warn('vendor-longpipe: skipped (' + (error && error.message || error) + '); worker will try the pinned ESM CDN fallback at runtime.');
});
