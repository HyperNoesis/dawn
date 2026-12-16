/* Step 2.11: fade shapes (F344), 10-band EQ (F363), de-esser (F367), reverb (F368), stereo pan (F369), voice enhance (F373),
   30+ voices (F378) and pitch shift (F379). Preview and export both build their sound with Engine._eqChain/_eqApply/_gain, so wrapping those covers both. */
(function (root) {
  'use strict';
  const M = root.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null), Engine = root.EdEngine;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const EQ10 = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const CURVES = { linear: (u) => u, smooth: (u) => u * u * (3 - 2 * u), slow: (u) => u * u, fast: (u) => 1 - (1 - u) * (1 - u), power: (u) => Math.sin(u * Math.PI / 2) };
  const V = (id, n, o) => [id, n, o];
  const MORE = [
    V('deep', 'Deep', { pitch: -4 }), V('giant', 'Giant', { pitch: -7, rev: 0.25 }), V('monster', 'Monster', { pitch: -9, ring: 30 }), V('chipmunk', 'Chipmunk', { pitch: 8 }), V('helium', 'Helium', { pitch: 12 }),
    V('child', 'Child', { pitch: 4, hp: 150 }), V('elder', 'Elder', { pitch: -2, lp: 4200 }), V('alien', 'Alien', { pitch: 5, ring: 90 }), V('cyborg', 'Cyborg', { pitch: -2, ring: 60, delay: 0.02, fb: 0.5, wet: 0.4 }),
    V('walkie', 'Walkie-talkie', { hp: 600, lp: 2800 }), V('radio', 'Old radio', { hp: 250, lp: 3500 }), V('underwater', 'Underwater', { lp: 500, rev: 0.3 }), V('nextdoor', 'Next room', { lp: 900 }),
    V('hall', 'Hall', { rev: 0.45 }), V('church', 'Church', { rev: 0.8 }), V('bathroom', 'Bathroom', { rev: 0.35, delay: 0.03, fb: 0.3, wet: 0.3 }), V('stadium', 'Stadium', { rev: 0.5, delay: 0.3, fb: 0.3, wet: 0.35 }),
    V('canyon', 'Canyon', { delay: 0.45, fb: 0.5, wet: 0.5 }), V('slap', 'Slapback', { delay: 0.11, fb: 0, wet: 0.6 }), V('ghost', 'Ghost', { pitch: -1, rev: 0.7, hp: 300 }), V('villain', 'Villain', { pitch: -5, rev: 0.2 }),
    V('tiny', 'Tiny', { pitch: 10, hp: 500 }), V('announcer', 'Announcer', { pitch: -2, delay: 0.06, fb: 0.2, wet: 0.2 }), V('tin', 'Tin can', { hp: 800, lp: 3000, delay: 0.012, fb: 0.6, wet: 0.5 }),
    V('dalek', 'Metal robot', { ring: 120 }), V('dream', 'Dream', { pitch: 2, rev: 0.6, lp: 6000 })];
  MORE.forEach((v) => { if (!M.VOICES.some((q) => q[0] === v[0])) M.VOICES.push(v); });

  /* everything this step adds to a clip's sound, after presets are folded in */
  function settings(c) {
    const v = M.voiceOf(c), en = !!c.enhance;
    return { eq10: EQ10.map((_, i) => clamp((c.eq10 && +c.eq10[i]) || 0, -12, 12)), deess: clamp(Math.max(+c.deess || 0, en ? 0.5 : 0), 0, 1), pitch: clamp((+c.pitch || 0) + (v.pitch || 0), -12, 12),
      reverb: clamp(Math.max(+c.reverb || 0, v.rev || 0), 0, 1), pan: clamp(+c.pan || 0, -1, 1) };
  }
  /* voice enhance: cut rumble, lift presence, even out the level. Added on top of the person's own settings. */
  function enhanced(c) {
    if (!c.enhance) return c;
    const q = M.eqOf(c);
    return Object.assign({}, c, { eq: { lc: true, lo: q.lo - 1, mid: q.mid + 3, hi: q.hi + 2 }, comp: c.comp || 'medium' });
  }
  const shape = (c, lt) => {
    const f = CURVES[c.fadeCurve] || CURVES.linear; let g = 1;
    if (c.fadeIn > 0) g *= f(clamp(lt / c.fadeIn, 0, 1));
    if (c.fadeOut > 0) g *= f(clamp((c.dur - lt) / c.fadeOut, 0, 1));
    return g;
  };

  /* de-esser and pitch shifter. Both are exact pass-through at zero. */
  const SRC = "class F extends AudioWorkletProcessor{static get parameterDescriptors(){return['deess','pitch'].map(n=>({name:n,defaultValue:0,automationRate:'k-rate'}))}constructor(){super();this.B=[new Float32Array(8192),new Float32Array(8192)];this.w=0;this.d=0;this.lp=[0,0];this.env=0}"
    + "process(I,O,P){const i=I[0],o=O[0];if(!o)return true;const de=P.deess[0],st=P.pitch[0],N=8192,W=2048,r=Math.pow(2,st/12),a=1-Math.exp(-2*Math.PI*5500/sampleRate),th=0.05*(1-de*0.8);"
    + "for(let s=0;s<o[0].length;s++){let pk=0;const x=[0,0];for(let c=0;c<o.length;c++){let v=i&&i.length?i[Math.min(c,i.length-1)][s]:0;if(st){this.B[c][this.w]=v;let y=0;for(let k=0;k<2;k++){const d=(this.d+k*W/2)%W,p=(this.w-d-1+2*N)%N,j=Math.floor(p),f=p-j,g=Math.sin(Math.PI*d/W);y+=(this.B[c][j]*(1-f)+this.B[c][(j+1)%N]*f)*g*g}v=y}x[c]=v;if(de){this.lp[c]+=a*(v-this.lp[c]);pk=Math.max(pk,Math.abs(v-this.lp[c]))}}"
    + "if(de){this.env=Math.max(pk,this.env*0.995);const cut=this.env>th?de*(1-th/this.env):0;for(let c=0;c<o.length;c++)x[c]-=cut*(x[c]-this.lp[c])}for(let c=0;c<o.length;c++)o[c][s]=x[c];if(st){this.w=(this.w+1)%N;this.d=(this.d+1-r+W)%W}}return true}}registerProcessor('ed-fx',F)";

  function impulse(ac) {
    if (ac._ir) return ac._ir;
    const len = Math.round(ac.sampleRate * 1.8), ir = ac.createBuffer(2, len, ac.sampleRate);
    let seed = 9301;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 1073741823.5 - 1) * Math.pow(1 - i / len, 3); } }
    return (ac._ir = ir);
  }

  function wrapEngine(E) {
    const P = E.prototype; if (P.__s33) return false; P.__s33 = true;
    const chain = P._eqChain, apply = P._eqApply, gain = P._gain, init = P._gateInit;
    const attach = (ac, ch) => {
      if (ch.fx || !ac._fxOK) return;
      try {
        const n = new root.AudioWorkletNode(ac, 'ed-fx', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
        ch.tail.disconnect(ch.out); ch.tail.connect(n); n.connect(ch.out); ch.fx = n; if (ch.want) setFx(ch, ch.want);
      } catch (_) { /* stay pass-through */ }
    };
    const setFx = (ch, s) => { ch.fx.parameters.get('deess').value = s.deess; ch.fx.parameters.get('pitch').value = s.pitch; };
    P._gateInit = function (ac) {
      const gate = init.call(this, ac);
      if (!ac.audioWorklet || typeof root.AudioWorkletNode === 'undefined') return gate;
      if (!ac._fxP) ac._fxP = ac.audioWorklet.addModule(URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' }))).then(() => { ac._fxOK = true; (ac._posts || []).forEach((ch) => attach(ac, ch)); }).catch(() => {});
      return Promise.all([gate, ac._fxP]);
    };
    P._eqChain = function (ac, src, dst) {
      const bands = EQ10.map((f) => { const b = ac.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = Math.min(f, ac.sampleRate * 0.45); b.Q.value = 1.4; b.gain.value = 0; return b; });
      bands.forEach((b, i) => { if (i) bands[i - 1].connect(b); });
      const tail = ac.createGain(), out = ac.createGain(); bands[bands.length - 1].connect(tail); tail.connect(out);
      const pan = ac.createStereoPanner ? ac.createStereoPanner() : null; let end = out;
      if (pan) { out.connect(pan); end = pan; }
      end.connect(dst);
      const post = { bands, tail, out, pan, end, dst, rev: null, fx: null, want: null };
      const base = chain.call(this, ac, src, bands[0]); base.post = post; (ac._posts = ac._posts || []).push(post); attach(ac, post); return base;
    };
    P._eqApply = function (eq, c) {
      apply.call(this, eq, enhanced(c));
      const post = eq.post; if (!post) return; const s = settings(c), ac = post.out.context;
      s.eq10.forEach((g, i) => { post.bands[i].gain.value = g; });
      /* a stereo panner changes a mono source's level even at centre, so it only pans when asked */
      if (post.pan) { const want = !!s.pan; if (want !== !!post.panned) { post.out.disconnect(); post.out.connect(want ? post.pan : post.dst); if (post.rev) post.out.connect(post.rev.conv); post.panned = want; } if (want) post.pan.pan.value = s.pan; }
      if (s.reverb && !post.rev) { const conv = ac.createConvolver(), wet = ac.createGain(); conv.buffer = impulse(ac); post.out.connect(conv); conv.connect(wet); wet.connect(post.dst); post.rev = { conv, wet }; }
      if (post.rev) post.rev.wet.gain.value = s.reverb * 0.8;
      post.want = s; if (post.fx) setFx(post, s);
    };
    P._gain = function (c, t) {
      if (!c.fadeCurve || c.fadeCurve === 'linear') return gain.call(this, c, t);
      return clamp(gain.call(this, Object.assign({}, c, { fadeIn: 0, fadeOut: 0 }), t) * shape(c, t - c.start), 0, 2.5);
    };
    return true;
  }

  root.EdAudioFx = { EQ10, CURVES, settings, enhanced, shape, wrapEngine };
  if (typeof module !== 'undefined') module.exports = root.EdAudioFx;
  if (Engine) wrapEngine(Engine);

  const U = root.EdUI; if (!U || !U.PANELS.volume) return;
  const S = U.S, h = U.h, edit = U.edit, slider = U.ui.slider, sect = U.ui.sect;
  const build = U.PANELS.volume.build;
  U.PANELS.volume.build = function (body) {
    build.call(this, body); const f = U.selClip(); if (!f || (f.c.type !== 'video' && f.c.type !== 'audio')) return; const c = f.c;
    const chip = (label, on, fn, data) => h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(!!on), 'data-a': data, onclick: () => { edit(fn); } }, label);
    const sl = (label, key, a, z, st, fmt) => slider(label, a, z, st, () => c[key] || 0, (v) => { c[key] = v; }, fmt);
    const pct = (v) => Math.round(v * 100) + '%', db = (v) => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB';
    body.append(sect('Fade shape'), h('div', { class: 'chips' }, [['linear', 'Straight'], ['smooth', 'Smooth'], ['slow', 'Slow start'], ['fast', 'Fast start'], ['power', 'Equal power']].map(([v, l]) => chip(l, (c.fadeCurve || 'linear') === v, () => { c.fadeCurve = v; }, 'curve-' + v))),
      sect('Voice'), h('div', { class: 'chips' }, chip('Voice enhance', c.enhance, () => { c.enhance = !c.enhance; }, 'enhance')),
      sl('Pitch', 'pitch', -12, 12, 1, (v) => (v > 0 ? '+' : '') + Math.round(v) + ' semitones'), sl('De-esser', 'deess', 0, 1, 0.05, pct), sl('Reverb', 'reverb', 0, 1, 0.05, pct), sl('Pan', 'pan', -1, 1, 0.05, (v) => (v ? (v < 0 ? 'Left ' : 'Right ') + Math.round(Math.abs(v) * 100) + '%' : 'Centre')),
      sect('10-band EQ'), ...EQ10.map((hz, i) => slider(hz < 1000 ? hz + ' Hz' : hz / 1000 + ' kHz', -12, 12, 0.5, () => (c.eq10 && c.eq10[i]) || 0, (v) => { const q = (c.eq10 || EQ10.map(() => 0)).slice(); q[i] = v; c.eq10 = q; }, db)),
      h('div', { class: 'chips' }, chip('Reset EQ', false, () => { delete c.eq10; }, 'eq-reset')));
  };
})(typeof window !== 'undefined' ? window : globalThis);
