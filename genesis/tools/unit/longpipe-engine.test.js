'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// Pure policy and qualification contract.
const policy = require('../../js/providers/matte-engine-policy.js');
const readiness = policy.resolve('longpipe', { LongpipeSegmentationProvider: function () {} });
assert.strictEqual(readiness.ok, true, 'Longpipe provider must satisfy the router requirements');
assert.deepStrictEqual(readiness.scripts, ['js/providers/longpipe-provider.js']);

const qualification = require('../../js/providers/engine-qualification.js');
const status = qualification.evaluate('longpipe');
assert.strictEqual(status.status, 'experimental', 'Longpipe must remain experimental without real-video evidence');
assert.strictEqual(status.autoPromotable, false, 'Longpipe must not silently enter Auto');
assert.strictEqual(qualification.allowedForAuto('longpipe').ok, false);
assert.strictEqual(qualification.allowedForAuto('longpipe', { allowExperimental: true }).ok, true);

// Provider and worker contract: alpha only, isolated worker, pinned SDK and weights,
// local cache, portrait-aware model graph, and protected lifecycle.
const provider = read('js/providers/longpipe-provider.js');
const worker = read('js/providers/longpipe-worker.js');
assert.match(provider, /new Worker\(url\.href,\s*\{\s*type:\s*'module'/);
assert.match(provider, /return \{ segmentationMask: this\._maskCanvas \}/);
assert.match(provider, /createImageBitmap\(source\)/);
assert.match(provider, /this\._worker\.terminate\(\)/);
assert.match(worker, /longpipe@0\.0\.23\/model\?bundle/);
assert.match(worker, /vendor\/longpipe\/model\.js/);
assert.match(worker, /genesis-longpipe-weights-v0\.0\.5/);
assert.match(worker, /DEFAULT_WEIGHTS = 'https:\/\/cdn\.longpipe\.dev\/models\/v\/0\.0\.5\/'/);
assert.match(worker, /function tierConfig\(tier, portrait\)/);
assert.match(worker, /new API\.TierModel/);
assert.match(worker, /backend\.readback\(model\.output\)/);
assert.match(worker, /data\[i \* 4\]/);
assert.match(worker, /if \(portrait !== activePortrait\) await createGraph/);

// Studio integration: user selection is loaded before camera permission; explicit
// Longpipe is held as the active provider and Genesis MaskMotion owns propagation.
const app = read('js/app.js');
const router = read('js/providers/matte-engines.js');
const shell = read('sw.js');
assert.match(app, /preloadSelectedMatteProvider/);
assert.match(app, /requestedEngine/);
assert.match(app, /segProvider = requiredMatteProvider/);
assert.match(app, /__genesisLongpipe/);
assert.match(app, /temporal: 'Genesis MaskMotion'/);
assert.match(router, /\['longpipe', 'Longpipe GPU matting/);
assert.match(router, /new V\.LongpipeSegmentationProvider\(\)/);
assert.match(router, /longpipeTierSelect/);
assert.match(shell, /genesis-shell-v180/);
assert.match(shell, /js\/providers\/longpipe-provider\.js/);
assert.match(shell, /js\/providers\/longpipe-worker\.js/);
assert.match(shell, /vendor\/longpipe\/model\.js/);

console.log('Longpipe engine integration contract passed');
