/* Genesis service registry (spec section 11). Engines have no screen; screens reach them only through here.
   Dependency direction: screens -> workspaces -> services -> model. No screen reads IndexedDB directly.
   Status: contracts + registry only. Existing code is adopted service by service in later work packages. */
(function (root) {
  'use strict';
  const CONTRACTS = {
    store:  ['putAsset', 'getAsset', 'saveProject', 'loadProject', 'migrate'],
    matte:  ['open', 'segment', 'bake'],      // open(profile), segment(frame), bake(assetId, range, signal)
    audio:  ['build'],                         // build(context, project): the same graph for live, preview and offline
    scene:  ['render'],                        // render(frame, matte, recipe)
    export: ['run'],                           // run(project, preset, signal), resumable
    device: ['profile']                        // profile() returns { tier, limits }
  };
  const impls = {};

  function missing(name, impl) {
    return CONTRACTS[name].filter((m) => !impl || typeof impl[m] !== 'function');
  }
  function register(name, impl) {
    if (!CONTRACTS[name]) throw new Error('services: unknown service "' + name + '"');
    const m = missing(name, impl);
    if (m.length) throw new Error('services: "' + name + '" is missing ' + m.join(', '));
    impls[name] = impl;
    return impl;
  }
  function get(name) {
    if (!CONTRACTS[name]) throw new Error('services: unknown service "' + name + '"');
    if (!impls[name]) throw new Error('services: "' + name + '" is not registered yet');
    return impls[name];
  }
  const has = (name) => !!impls[name];
  const reset = () => { Object.keys(impls).forEach((k) => delete impls[k]); };

  root.GenesisServices = { CONTRACTS, register, get, has, reset, names: () => Object.keys(CONTRACTS) };
  if (typeof module !== 'undefined') module.exports = root.GenesisServices;
})(typeof window !== 'undefined' ? window : globalThis);
