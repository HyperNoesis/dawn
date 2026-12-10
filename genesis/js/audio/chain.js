/* Genesis shared audio engine, part 2 (W5): the ONE voice chain. Built the same way for live (AudioContext), preview and offline
   (OfflineAudioContext), so a render and what you heard cannot drift apart. Studio live, the Mix page and tests all call build().
   Chain: [denoise outside] -> high-pass -> 3-band EQ -> compressor -> make-up gain -> voice limiter.  master(): the final safety limiter. */
(function (root) {
  'use strict';
  const PRESETS = {
    off:     { label: 'Off (raw mic)', processed: false },
    voice:   { label: 'Voice (clear speech)', processed: true, hpf: 90,
               eq: [['peaking', 250, -2, 1.0], ['peaking', 3200, 3, 1.0], ['peaking', 7000, -1.5, 2.0]],
               comp: { threshold: -24, knee: 24, ratio: 3, attack: 0.006, release: 0.2 }, makeup: 4 },
    podcast: { label: 'Podcast (warm)', processed: true, hpf: 80,
               eq: [['lowshelf', 140, 2.5, 0.7], ['peaking', 4000, 2, 1.0], ['peaking', 7500, -2.5, 2.0]],
               comp: { threshold: -26, knee: 20, ratio: 3.5, attack: 0.008, release: 0.25 }, makeup: 5 }
  };
  const VOICE_LIMITER = { threshold: -6, knee: 0, ratio: 20, attack: 0.002, release: 0.08 };
  const MASTER_LIMITER = { threshold: -1, knee: 0, ratio: 20, attack: 0.003, release: 0.08 };
  const TARGET_LUFS = { voice: -16, podcast: -16, off: null };
  const NEUTRAL_COMP = { threshold: 0, knee: 0, ratio: 1, attack: 0.003, release: 0.25 };
  const setComp = (n, c) => { n.threshold.value = c.threshold; n.knee.value = c.knee; n.ratio.value = c.ratio; n.attack.value = c.attack; n.release.value = c.release; };

  /* o = { preset:'voice', hp:true, comp:true (EQ + compressor + make-up), limit:true }. Returns { input, output, nodes, configure(o) }. */
  function build(ctx, o) {
    const n = { hpf: ctx.createBiquadFilter(), eq: [0, 1, 2].map(() => ctx.createBiquadFilter()), comp: ctx.createDynamicsCompressor(), makeup: ctx.createGain(), limit: ctx.createDynamicsCompressor() };
    n.hpf.type = 'highpass'; n.hpf.connect(n.eq[0]); n.eq[0].connect(n.eq[1]); n.eq[1].connect(n.eq[2]); n.eq[2].connect(n.comp); n.comp.connect(n.makeup); n.makeup.connect(n.limit);
    function configure(opt) {
      opt = Object.assign({ preset: 'voice', hp: true, comp: true, limit: true }, opt || {});
      const name = PRESETS[opt.preset] ? opt.preset : 'voice', p = PRESETS[name], on = p.processed;
      n.hpf.frequency.value = on && opt.hp ? p.hpf : 10;
      n.eq.forEach((f, i) => { const b = on && opt.comp && p.eq[i]; f.type = b ? b[0] : 'peaking'; f.frequency.value = b ? b[1] : 1000; f.gain.value = b ? b[2] : 0; f.Q.value = b ? b[3] : 1; });
      setComp(n.comp, on && opt.comp ? p.comp : NEUTRAL_COMP);
      n.makeup.gain.value = on && opt.comp ? Math.pow(10, p.makeup / 20) : 1;
      setComp(n.limit, on && opt.limit ? VOICE_LIMITER : NEUTRAL_COMP);
      return name;
    }
    configure(o);
    return { input: n.hpf, output: n.limit, nodes: n, configure };
  }
  /* The last safety limiter on a mix. Returns the node to connect the master into (connect it onward yourself). */
  function master(ctx) { const l = ctx.createDynamicsCompressor(); setComp(l, MASTER_LIMITER); return l; }

  /* Offline render of a mono/stereo buffer through the same chain: used by tests and any "bake" step. channels = Float32Array[] */
  async function renderOffline(channels, sr, o) {
    const OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext, len = channels[0].length, oc = new OAC(channels.length, len, sr);
    const b = oc.createBuffer(channels.length, len, sr); channels.forEach((c, i) => b.getChannelData(i).set(c));
    const s = oc.createBufferSource(); s.buffer = b; const ch = build(oc, o); s.connect(ch.input); let tail = ch.output;
    if (!o || o.master !== false) { const m = master(oc); tail.connect(m); tail = m; }
    tail.connect(oc.destination); s.start(0); const r = await oc.startRendering(); return Array.from({ length: r.numberOfChannels }, (_, i) => r.getChannelData(i));
  }
  /* Linear gain that moves a measured loudness onto a target, capped so it never asks for more than +maxDb. */
  const gainToTarget = (measured, target, maxDb) => (isFinite(measured) && isFinite(target)) ? Math.pow(10, Math.min(maxDb == null ? 12 : maxDb, target - measured) / 20) : 1;

  const api = { PRESETS, VOICE_LIMITER, MASTER_LIMITER, TARGET_LUFS, build, master, renderOffline, gainToTarget };
  root.GenesisAudio = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
