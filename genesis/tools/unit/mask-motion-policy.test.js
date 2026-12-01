'use strict';
const assert = require('assert');

global.window = global;
global.VS = global.VS || {};
const MaskMotion = require('../../js/providers/mask-motion.js');

// The ordinary route preserves its original fail-open policy for compatibility.
assert.strictEqual(MaskMotion.compositionPolicy('warped', null), 'warp');
assert.strictEqual(MaskMotion.compositionPolicy('static', null), 'hold');
assert.strictEqual(MaskMotion.compositionPolicy('low-confidence', null), 'hold');
assert.strictEqual(MaskMotion.compositionPolicy('scene-cut', 'scene-cut'), 'passthrough');
assert.strictEqual(MaskMotion.compositionPolicy('frame-gap', 'frame-gap'), 'passthrough');
assert.strictEqual(MaskMotion.compositionPolicy('stale-mask', 'stale-mask'), 'passthrough');

// Private Studio mode must never turn an uncertain/stale matte into an opaque
// pass-through of the original camera. It holds the last successfully computed
// matte until a new segmentation result is delivered.
for (const [status, reason] of [
  ['scene-cut', 'scene-cut'],
  ['frame-gap', 'frame-gap'],
  ['stale-mask', 'stale-mask'],
  ['awaiting-new-mask', 'scene-cut'],
  ['awaiting-new-mask', 'frame-gap'],
  ['awaiting-new-mask', 'stale-mask'],
  ['unknown-status', 'unknown'],
  [null, null]
]) {
  assert.strictEqual(
    MaskMotion.compositionPolicy(status, reason, { holdOnUncertain: true }),
    'hold',
    'private mode holds the previous valid matte for ' + status + '/' + reason
  );
}
assert.strictEqual(
  MaskMotion.compositionPolicy('warped', null, { holdOnUncertain: true }),
  'warp',
  'a valid confidence-gated warp remains enabled in private mode'
);
assert.strictEqual(
  MaskMotion.compositionPolicy('static', null, { holdOnUncertain: true }),
  'hold',
  'a static subject keeps its existing matte'
);

console.log('mask-motion-policy: all assertions passed');
