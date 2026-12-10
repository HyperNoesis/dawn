/* Genesis shared audio engine, part 1 (W5): the ONE ducking implementation. Pure, no DOM, no Web Audio.
   Used by Studio live (audio-chain.js), the Audio page (audio-studio.js) and the Editor (EdModel.duckGain, so preview and export agree).
   - step():  live, causal. Voice level in, "is the voice on" + target music gain out (hold time after the voice stops).
   - gate():  live voice detector with hysteresis, for RMS taps.
   - level(): offline / timeline. Looks ahead `attack` s and back `hold + release` s, returns 0..1 (how much of the duck is applied).
   - TC:      the smoothing time constants every live caller uses with setTargetAtTime, so the feel is the same everywhere. */
(function (root) {
  'use strict';
  const TC = { attack: 0.08, release: 0.35 };
  const clampDb = (a) => Math.max(0, Math.min(40, +a || 0));
  const gainFor = (amountDb) => Math.pow(10, -clampDb(amountDb) / 20);

  function step(state, peakDb, nowMs, cfg) {
    cfg = Object.assign({ thresholdDb: -42, holdMs: 500, amountDb: 12 }, cfg || {});
    if (isFinite(peakDb) && peakDb > cfg.thresholdDb) state.lastVoiceAt = nowMs;
    const active = state.lastVoiceAt != null && nowMs - state.lastVoiceAt <= cfg.holdMs;
    return { active, gain: active ? gainFor(cfg.amountDb) : 1 };
  }

  /* Hysteresis: on above `on`, off below `off` (linear RMS), so breaths and plosives do not make it flutter. state = { active }. */
  function gate(state, rms, cfg) {
    cfg = Object.assign({ on: 0.025, off: 0.012 }, cfg || {});
    if (!state.active && rms > cfg.on) state.active = true; else if (state.active && rms < cfg.off) state.active = false;
    return !!state.active;
  }

  /* activeAt(time) -> boolean. Defaults reproduce the Editor's original 0.25 s ramps either side of the speech. */
  function level(activeAt, t, cfg) {
    const c = Object.assign({ attack: 0.25, hold: 0, release: 0.25, samples: 4 }, cfg || {}), n = Math.max(1, c.samples | 0);
    let s = 0;
    if (c.attack > 0) { for (let k = 0; k <= n; k++) { const d = k * c.attack / n; if (activeAt(t + d)) s = Math.max(s, 1 - d / (c.attack + 1e-9)); } }
    else if (activeAt(t)) s = 1;
    const tail = c.hold + c.release;
    if (tail > 0) for (let k = 1; k <= n; k++) {
      const d = k * tail / n; if (!activeAt(t - d)) continue;
      s = Math.max(s, d <= c.hold ? 1 : Math.max(0, 1 - (d - c.hold) / (c.release + 1e-9)));
    }
    return Math.min(1, s);
  }
  /* amount = fraction removed (0..0.9), s = level() */
  const clipGain = (amount, s) => 1 - Math.max(0, Math.min(0.9, amount || 0)) * Math.min(1, s);

  const api = { TC, clampDb, gainFor, step, gate, level, clipGain };
  root.GenesisDuck = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
