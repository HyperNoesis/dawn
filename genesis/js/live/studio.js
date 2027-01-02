/* Genesis Live, presenting from Studio (plan 3.4). live.html runs inside studio.html and publishes Studio's picture.
   verdict() and keys() are pure; host() finds the Studio around this page, if there is one. */
(function (root) {
  'use strict';
  var MIN_FPS = 20, SECONDS = 10;

  /* "Holds 20 fps": in the last ten one-second readings, no more than two fall short. */
  function verdict(samples) {
    if (samples.length < SECONDS) return 'checking';
    var last = samples.slice(-SECONDS).sort(function (a, b) { return a - b; });
    return last[2] >= MIN_FPS ? 'ready' : 'slow';
  }
  /* What should be on air right now. A changed key means publish again; '' means publish nothing. */
  function keys(state, useStudio) {
    var picture = state.running && (!useStudio || state.ready !== false);   // never send Studio before it has drawn
    return { video: picture ? state.camera + (useStudio ? ':studio' : ':plain') : '', audio: state.running ? state.mic : '' };
  }
  function note(state, useStudio, samples) {
    if (!state.running) return 'Studio’s camera is off. Start it to show your picture.';
    if (useStudio && state.ready === false) return 'Studio is still getting your picture ready…';
    var v = verdict(samples);
    if (v === 'checking') return 'Checking how smoothly Studio runs on this device…';
    if (v === 'slow') return useStudio ? 'Studio is running slowly here. Others may see a jumpy picture.' : 'Studio runs slowly on this device, so your plain camera is on.';
    return useStudio ? 'Others see exactly what Studio shows. Your script stays private.' : 'Others see your plain camera.';
  }
  function host() {
    try {
      var p = root.parent;
      if (!p || p === root || !p.VS || !p.VS.programState) return null;
      return {
        programState: function () { return p.VS.programState(); },
        programTrack: function (kind, plain) { return p.VS.programTrack(kind, plain); },
        startStudio: function () { var b = p.document.getElementById('startBtn'); if (b) b.click(); },
      };
    } catch (e) { return null; }   // not ours to look into
  }
  var api = { MIN_FPS: MIN_FPS, SECONDS: SECONDS, verdict: verdict, keys: keys, note: note, host: host };
  root.GenesisLiveStudio = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
