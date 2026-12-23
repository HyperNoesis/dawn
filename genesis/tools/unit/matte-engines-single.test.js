'use strict';
// Longpipe is the only matting engine: nothing stored or requested selects another model.
const assert = require('assert');
global.window = global;
const V = (global.VS = {});
const M = require('../../js/providers/matte-engines.js');
assert.throws(() => M.createProvider('longpipe'), /not loaded/);
V.LongpipeSegmentationProvider = class { constructor() { this.kind = 'longpipe'; } };
assert.strictEqual(M.createProvider('longpipe').kind, 'longpipe');
assert.strictEqual(M.pref(), 'longpipe');
assert.strictEqual(M.isAutomaticDefault(), false);
for (const other of ['modnet', 'rvm', 'edgetam', 'ppmatting-v2']) assert.throws(() => M.createProvider(other), /Unsupported/);
console.log('matte-engines-single: all assertions passed');
