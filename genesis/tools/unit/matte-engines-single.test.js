'use strict';
// Single-engine contract: Longpipe is the only matting engine. Nothing the user, old localStorage values or a
// failing start can do selects another model, and the router builds Longpipe or fails visibly (never MODNet).
const assert = require('assert');
const store = {};
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
global.window = global;
const V = (global.VS = {});

class Seg { constructor() { this.kind = 'modnet'; } }
class Worker_ extends Seg { static isSupported() { return true; } static threadsFor() { return 4; } }
V.MODNetSegmentationProvider = Seg;
V.MODNetWorkerProvider = Worker_;
V.MatteEnginePolicy = require('../../js/providers/matte-engine-policy.js');
const M = require('../../js/providers/matte-engines.js');
M.installRouter();
const R = V.MODNetWorkerProvider;   // the router occupies the old worker slot

// Longpipe not loaded yet: a visible, labelled failure, not a swap.
(async () => {
  const missing = new R();
  assert.strictEqual(missing.requestedEngine, 'longpipe');
  assert.match(missing.label, /unavailable/i);
  await assert.rejects(missing.initialize(), /Missing|Longpipe/i);

  V.LongpipeSegmentationProvider = class { constructor() { this.kind = 'longpipe'; } };
  assert.strictEqual(new R().kind, 'longpipe', 'the router builds Longpipe');
  assert.strictEqual(M.createProvider('longpipe').kind, 'longpipe');

  // pref() is fixed, whatever is stored (old picker values, legacy keys, garbage).
  for (const v of [undefined, 'auto', 'modnet', 'edgetam', 'birefnet', 'ppmatting-v2', 'genesis-hybrid-tam', 'rvm', 'garbage']) {
    if (v === undefined) delete store.vs_matte_engine; else store.vs_matte_engine = v;
    store.vs_live_engine = v === 'rvm' ? 'rvm' : 'auto';
    assert.strictEqual(M.pref(), 'longpipe', 'stored ' + v + ' must not select another engine');
    assert.strictEqual(new R().kind, 'longpipe');
  }
  assert.strictEqual(M.defaultEngine(), 'longpipe');
  assert.strictEqual(M.isAutomaticDefault(), false, 'there is no automatic engine chain');

  // setPref ignores everything but Longpipe.
  for (const v of ['auto', 'modnet', 'ppmatting-v2', 'genesis-hybrid-tam']) { M.setPref(v); assert.strictEqual(M.pref(), 'longpipe'); }

  // The picker offers exactly one engine.
  assert.deepStrictEqual(M.visibleEngines().map((e) => e[0]), ['longpipe']);
  store.vs_pp_beta = '1'; store.vs_ppm_lab = '1';
  assert.deepStrictEqual(M.visibleEngines().map((e) => e[0]), ['longpipe'], 'beta/lab flags cannot add engines back');
  assert.strictEqual(M.getStatus().selected, 'longpipe');

  console.log('matte-engines-single: all assertions passed');
})().catch((e) => { console.error(e); process.exit(1); });
