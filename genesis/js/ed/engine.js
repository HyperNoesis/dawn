/* Genesis Editor Pro: engine. Canvas compositor + playback clock + audio graph + real-time export. */
(function (root) {
  'use strict';
  const M = root.EdModel, clamp = M.clamp, TAU = Math.PI * 2;
  // F438: wide colour, opt-in. Every picture canvas must agree, or colours are clipped on the way through.
  const C2D = (() => { try { return localStorage.getItem('genesis.ed.p3') === '1' && window.matchMedia('(color-gamut: p3)').matches ? { colorSpace: 'display-p3' } : {}; } catch (e) { return {}; } })();
  const mk = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return { cv, x: cv.getContext('2d', C2D), has: false }; };
  /* mask outlines, drawn around (0,0) with half-width hw and half-height hh */
  function maskPath(x, shape, hw, hh) {
    const m = Math.min(hw, hh); x.beginPath();
    if (shape === 'circle') x.arc(0, 0, m, 0, Math.PI * 2);
    else if (shape === 'rect') { const r = m * 0.22; x.moveTo(-hw + r, -hh); x.arcTo(hw, -hh, hw, hh, r); x.arcTo(hw, hh, -hw, hh, r); x.arcTo(-hw, hh, -hw, -hh, r); x.arcTo(-hw, -hh, hw, -hh, r); x.closePath(); }
    else if (shape === 'diamond') { x.moveTo(0, -hh); x.lineTo(hw, 0); x.lineTo(0, hh); x.lineTo(-hw, 0); x.closePath(); }
    else if (shape === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? m * 0.42 : m; if (i) x.lineTo(Math.cos(a) * r, Math.sin(a) * r); else x.moveTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); }
    else if (shape === 'heart') { const k = m / 16.5; for (let i = 0; i <= 64; i++) { const t = i / 64 * Math.PI * 2, px = 16 * Math.pow(Math.sin(t), 3) * k, py = (-(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) - 2.5) * k; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.closePath(); }
    else x.rect(-hw, -hh, hw * 2, hh * 2);
  }
  const tri = (v) => 2 * Math.abs(2 * (v - Math.floor(v + 0.5))) - 1;
  const back = (p) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function Engine(canvas) {
    this.cv = canvas; this.x = canvas.getContext('2d', C2D); this.p = null; this.assets = {}; this.pool = new Map();
    this.t = 0; this.dur = 0; this.playing = false; this.tok = 0; this.w = 720; this.h = 1280; this.long = 1280; this.boxes = {};
    this.onTick = null; this.onEnd = null; this.onDrew = null; this.ac = null; this.L = []; this.T = null; this.S = null; this.G = null; this.grainTile = null;
  }
  const P = Engine.prototype;
  /* B21: "random" effects are seeded by timeline time, so preview and export draw the same pixels. Pixel sizes follow the frame size. */
  const seeded = (t, k) => (root.Ed121 ? root.Ed121.rng(t, k) : Math.random);
  P._u = function () { return Math.max(this.w, this.h) / 1280; };

  P.setProject = function (p) { this.p = p; this.setSize(this.long); this.refresh(); };
  P.setSize = function (long) {
    this.long = long; this._ratio = this.p.ratio; const r = M.ratioOf(this.p.ratio); let w, h;
    if (r.w >= r.h) { w = long; h = Math.round(long * r.h / r.w); } else { h = long; w = Math.round(long * r.w / r.h); }
    w = Math.max(2, w & ~1); h = Math.max(2, h & ~1); this.w = this.cv.width = w; this.h = this.cv.height = h;
    this.L = [mk(w, h), mk(w, h)]; this.T = mk(w, h); this.S = mk(w, h); this.G = mk(w, h); this.K = mk(w, h);
  };
  P.addAsset = function (id, info) { this.assets[id] = info; };
  P.refresh = function () { if (this._ratio !== this.p.ratio) this.setSize(this.long); this.dur = M.duration(this.p); this.gc(); return this.renderAt(clamp(this.t, 0, Math.max(0, this.dur - 0.001))); };
  P.gc = function () {
    const ids = new Set(), add = (tracks) => tracks.forEach((tr) => tr.clips.forEach((c) => { ids.add(c.id); if (c.type === 'compound') add(root.EdEdit.inner(c)); })); add(this.p.tracks);
    this.pool.forEach((e, id) => { if (!ids.has(id)) this._drop(id, e); });
  };
  P._drop = function (id, e) {
    try { e.el.pause(); e.el.removeAttribute('src'); e.el.load(); } catch (_) { /* ignore */ }
    try { if (e.node) e.node.disconnect(); if (e.gain) e.gain.disconnect(); } catch (_) { /* ignore */ }
    this.pool.delete(id);
  };
  /* Cap on live <video>/<audio> elements: phones decode only a few at once. Least recently used, not-needed elements go first. */
  P.maxEls = function () { const n = root.navigator || {}; return (n.deviceMemory && n.deviceMemory <= 2) || (n.hardwareConcurrency && n.hardwareConcurrency <= 4) ? 4 : 8; };
  P._evict = function () {
    const cap = this.maxEls();
    while (this.pool.size >= cap) {
      let vid = null, best = Infinity;
      this.pool.forEach((e, id) => { if (this._need && this._need.has(id)) return; if (e.used < best) { best = e.used; vid = id; } });
      if (vid == null) return; this._drop(vid, this.pool.get(vid));
    }
  };

  /* ---------- audio ---------- */
  P.initAudio = function () {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
    this.ac = new AC(); this.bus = this.ac.createGain(); this.mon = this.ac.createGain(); this.dest = this.ac.createMediaStreamDestination();
    this.bus.connect(this.mon); this.mon.connect(this.ac.destination); this.bus.connect(this.dest);
    this.an = this.ac.createAnalyser(); this.an.fftSize = 1024; this.anBuf = new Float32Array(1024); this.bus.connect(this.an);
    this.pool.forEach((e) => this._wire(e)); this._gateInit(this.ac);
  };
  /* noise gate as an AudioWorklet; chains are built with a pass-through and upgraded once the module is loaded (also used by the offline mix) */
  const GATE_SRC = "class G extends AudioWorkletProcessor{static get parameterDescriptors(){return[{name:'thr',defaultValue:0,automationRate:'k-rate'},{name:'floor',defaultValue:1,automationRate:'k-rate'}]}constructor(){super();this.env=0;this.g=1;this.open=true}process(I,O,P){const i=I[0],o=O[0];if(!i||!i.length||!o)return true;const thr=P.thr[0],fl=P.floor[0],n=i[0].length;for(let s=0;s<n;s++){let pk=0;for(let c=0;c<i.length;c++){const v=Math.abs(i[c][s]);if(v>pk)pk=v}this.env=Math.max(pk,this.env*0.9998);if(thr<=0||this.env>thr)this.open=true;else if(this.env<thr*0.6)this.open=false;const tg=this.open?1:fl;this.g+=(tg-this.g)*(tg>this.g?0.01:0.0006);for(let c=0;c<o.length;c++){const x=i[Math.min(c,i.length-1)];o[c][s]=x[s]*this.g}}return true}}registerProcessor('ed-gate',G)";
  P._gateInit = function (ac) {
    if (!ac.audioWorklet || typeof AudioWorkletNode === 'undefined') return Promise.resolve(false);
    if (ac._gateP) return ac._gateP;
    return (ac._gateP = ac.audioWorklet.addModule(URL.createObjectURL(new Blob([GATE_SRC], { type: 'text/javascript' }))).then(() => { ac._gateOK = true; (ac._chains || []).forEach((ch) => this._gateAttach(ac, ch)); return true; }).catch(() => false));
  };
  P._gateAttach = function (ac, ch) {
    if (ch.gate || !ac._gateOK) return;
    try { const nd = new root.AudioWorkletNode(ac, 'ed-gate', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' }); ch.gpre.disconnect(ch.gpost); ch.gpre.connect(nd); nd.connect(ch.gpost); ch.gate = nd; } catch (_) { /* stay pass-through */ }
  };
  P._wire = function (e) {
    if (!this.ac || e.node) return;
    try { e.node = this.ac.createMediaElementSource(e.el); e.gain = this.ac.createGain(); e.eq = this._eqChain(this.ac, e.node, e.gain); e.gain.connect(this.bus); } catch (_) { e.node = null; }
  };
  /* source -> low-cut -> low shelf -> mid peak -> high shelf -> dst. Flat by default (0 dB, low-cut at 1 Hz). */
  P._eqChain = function (ac, src, dst) {
    const lc = ac.createBiquadFilter(); lc.type = 'highpass'; lc.frequency.value = 1; lc.Q.value = 0.707;
    const bands = M.EQ_BANDS.map((b) => { const f = ac.createBiquadFilter(); f.type = b[0]; f.frequency.value = b[1]; f.Q.value = b[2]; f.gain.value = 0; return f; });
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1; hp.Q.value = 0.707; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = 0.707;
    const ring = ac.createGain(); ring.gain.value = 1; const osc = ac.createOscillator(); osc.frequency.value = 48; const depth = ac.createGain(); depth.gain.value = 0; osc.connect(depth); depth.connect(ring.gain); osc.start();
    const dl = ac.createDelay(1); dl.delayTime.value = 0.1; const fb = ac.createGain(); fb.gain.value = 0; const wet = ac.createGain(); wet.gain.value = 0; const mix = ac.createGain();
    const gpre = ac.createGain(), gpost = ac.createGain(); src.connect(gpre); gpre.connect(gpost);
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = 0; comp.knee.value = 6; comp.ratio.value = 1; comp.attack.value = 0.008; comp.release.value = 0.2; gpost.connect(comp);
    let n = comp; n.connect(lc); n = lc; bands.forEach((f) => { n.connect(f); n = f; }); n.connect(hp); hp.connect(lp); lp.connect(ring); ring.connect(mix); ring.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(mix); mix.connect(dst);
    const ch = { comp, lc, bands, hp, lp, ring, depth, osc, dl, fb, wet, gpre, gpost, gate: null }; (ac._chains = ac._chains || []).push(ch); this._gateAttach(ac, ch); return ch;
  };
  P._eqApply = function (eq, c) {
    if (this.bus && this.p) this.bus.gain.value = M.masterOf(this.p);
    const k = M.COMPS[c.comp]; eq.comp.threshold.value = k ? k.threshold : 0; eq.comp.ratio.value = k ? k.ratio : 1;
    const q = M.eqOf(c); eq.lc.frequency.value = q.lc ? 90 : 1; M.EQ_BANDS.forEach((b, i) => { eq.bands[i].gain.value = q[b[3]] || 0; });
    if (eq.gate) { const d = M.denoiseOf(c); eq.gate.parameters.get('thr').value = d.thr || 0; eq.gate.parameters.get('floor').value = d.floor || 1; }
    const v = M.voiceOf(c); eq.hp.frequency.value = v.hp || 1; eq.lp.frequency.value = v.lp || 20000; eq.ring.gain.value = v.ring ? 0 : 1; eq.depth.gain.value = v.ring ? 1 : 0; if (v.ring) eq.osc.frequency.value = v.ring; eq.dl.delayTime.value = v.delay || 0.1; eq.fb.gain.value = v.fb || 0; eq.wet.gain.value = v.wet || 0;
  };
  P.level = function () {
    if (!this.ac || !this.bus) return -Infinity; if (!this.an) return -Infinity;
    this.an.getFloatTimeDomainData(this.anBuf); let s = 0; for (let i = 0; i < this.anBuf.length; i++) s += this.anBuf[i] * this.anBuf[i]; const r = Math.sqrt(s / this.anBuf.length); return r > 1e-5 ? 20 * Math.log10(r) : -Infinity;
  };
  P._el = function (c) {
    let e = this.pool.get(c.id); if (e && e.aid !== c.assetId) { this._drop(c.id, e); e = null; } /* replaced media */ if (e) { e.used = performance.now(); return e; }
    const a = this.assets[c.assetId]; if (!a || !a.url) return null; this._evict();
    const el = document.createElement(c.type === 'audio' ? 'audio' : 'video'); el.preload = 'auto'; el.playsInline = true;
    const src = (this.useProxy !== false && a.purl) || a.url; if (/^https?:/i.test(src)) el.crossOrigin = 'anonymous';
    el.src = src;
    e = { el, node: null, gain: null, video: c.type !== 'audio', used: performance.now(), shown: false, aid: c.assetId }; this.pool.set(c.id, e); this._wire(e); return e;
  };
  /* Proxy media: preview plays the light copy (a.purl); export switches it off and always reads the original. */
  P.setProxy = function (on) { on = !!on; if (this.useProxy === on) return; this.useProxy = on; this.pool.forEach((e, id) => { const c = M.findClip(this.p, id); if (c && this.assets[c.c ? c.c.assetId : c.assetId] && this.assets[c.c ? c.c.assetId : c.assetId].purl) this._drop(id, e); }); };
  P.setProxyUrl = function (aid, url) { const a = this.assets[aid]; if (!a) return; a.purl = url; this.pool.forEach((e, id) => { const f = M.findClip(this.p, id); const cc = f && (f.c || f); if (cc && cc.assetId === aid) this._drop(id, e); }); };
  P._gain = function (c, t) {
    const lt = t - c.start; let g = c.muted || !M.audible(this.p, c) ? 0 : M.propAt(c, 'v', lt);
    if (c.fadeIn > 0) g *= clamp(lt / c.fadeIn, 0, 1);
    if (c.fadeOut > 0) g *= clamp((c.dur - lt) / c.fadeOut, 0, 1);
    if (c.duck > 0) g *= M.duckGain(this.p, c, t);
    if (c.par) g *= root.EdEdit.parentGain(c, t);
    return Number.isFinite(g) ? clamp(g, 0, 2.5) : 0;
  };

  /* reversed video: play a reversed copy of the sound through the clip's own gain/EQ/voice chain, re-anchored if it drifts */
  P._revStop = function (e) {
    const r = e.rev; if (!r) return; e.rev = null;
    try { r.src.stop(); } catch (_) { /* ended */ } try { r.chain.osc.stop(); } catch (_) { /* ignore */ } try { r.src.disconnect(); } catch (_) { /* ignore */ }
    if (this.ac._chains) this.ac._chains = this.ac._chains.filter((x) => x !== r.chain);
  };
  P._revAudio = function (e, c, a, lt, st) {
    const ac = this.ac; if (!ac || !e.gain || !a || !a.url || lt < 0 || lt > c.dur) { this._revStop(e); return; }
    const now = ac.currentTime;
    if (e.rev && e.rev.key === c.id) { if (Math.abs((now - e.rev.at) - lt) < 0.25) return; this._revStop(e); } else if (e.rev) this._revStop(e);
    if (!a.revBuf) {
      if (!a.revLoad) a.revLoad = fetch(a.url).then((r) => r.arrayBuffer()).then((ab) => ac.decodeAudioData(ab)).then((b) => { const rb = ac.createBuffer(b.numberOfChannels, b.length, b.sampleRate); for (let k = 0; k < b.numberOfChannels; k++) rb.getChannelData(k).set(b.getChannelData(k).slice().reverse()); a.revBuf = rb; }).catch(() => { a.revBuf = null; });
      return;
    }
    const src = ac.createBufferSource(); src.buffer = a.revBuf; src.playbackRate.value = clamp(M.rateAt(c, lt), 0.0625, 16);
    const chain = this._eqChain(ac, src, e.gain); this._eqApply(chain, c); src.start(0, clamp(a.revBuf.duration - st, 0, a.revBuf.duration));
    e.rev = { key: c.id, src, chain, at: now - lt };
  };

  /* ---------- sync media elements to the timeline ---------- */
  P._sync = function (t, playing, pl) {
    const need = new Map(), mult = {};
    pl.forEach((it) => { if (it.c) need.set(it.c.id, it.c); else { need.set(it.a.id, it.a); need.set(it.b.id, it.b); mult[it.a.id] = 1 - it.p; mult[it.b.id] = it.p; } });
    M.activeOf(this.p, ['audio'], t).forEach((c) => need.set(c.id, c));
    /* compounds: their own clips play through media elements of their own (ids are "compound/child") */
    const open = (c) => {
      if (c.type !== 'compound') return; const v = root.EdEdit.view(this.p, c);
      const add = (k, g) => { need.set(k.id, k); mult[k.id] = (mult[c.id] == null ? 1 : mult[c.id]) * g; open(k); };
      M.plan(v, t).forEach((it) => { if (it.c) add(it.c, 1); else { add(it.a, 1 - it.p); add(it.b, it.p); } });
      M.activeOf(v, ['audio'], t).forEach((k) => add(k, 1));
    };
    Array.from(need.values()).forEach(open);
    this._need = need; const ents = [];
    need.forEach((c) => {
      if (c.type !== 'video' && c.type !== 'audio') return; const e = this._el(c); if (!e) return; ents.push(e); const el = e.el, a = this.assets[c.assetId];
      const lt = t - c.start, lim = Math.max(0, ((a && a.dur) || 1e9) - 0.04), st = clamp(M.srcAt(c, clamp(lt, 0, c.dur)), 0, lim);
      const back = (c.rev || !!c.remap) && c.type === 'video'; /* reversed video is driven by seeking each frame; its sound is muted */
      const rate = M.rateAt(c, Math.max(0, lt)), fast = rate > M.MAX_PLAY_RATE; /* too fast to play: seek frame by frame, no sound */
      try { el.playbackRate = back || fast ? 1 : clamp(rate, 0.0625, M.MAX_PLAY_RATE); el.preservesPitch = el.webkitPreservesPitch = c.keepPitch !== false; } catch (_) { /* ignore */ }
      const g = fast || c.remap || (back && !e.gain) ? 0 : this._gain(c, t) * (mult[c.id] == null ? 1 : mult[c.id]);
      if (e.gain) { e.gain.gain.value = g; if (e.eq) this._eqApply(e.eq, c); } else el.volume = clamp(g, 0, 1);
      if (playing && lt >= 0) {
        if (back || fast) { if (!el.paused) el.pause(); if (!el.seeking && Math.abs(el.currentTime - st) > 0.012) el.currentTime = st; if (fast || c.remap) this._revStop(e); else this._revAudio(e, c, a, lt, st); }
        else {
          const off = Math.abs(el.currentTime - st), now = performance.now(); if (el.paused ? off > 0.05 : off > (M.hasCurve(c) ? 0.15 : 0.6) && !el.seeking && now - (e.jumped || -1e9) > 2000) { el.currentTime = st; e.jumped = now; }
          if (el.paused) el.play().catch(() => {});
        }
      } else { if (!el.paused) el.pause(); if (e.rev) this._revStop(e); if (Math.abs(el.currentTime - st) > 0.004) el.currentTime = st; } /* B21: within 4 ms, or 50 and 60 fps repeat frames */
    });
    this.pool.forEach((e, id) => { if (!need.has(id)) { if (!e.el.paused) e.el.pause(); if (e.rev) this._revStop(e); } });
    this.p.tracks.forEach((tr) => {
      if (tr.kind === 'text' || tr.kind === 'fx' || tr.kind === 'adjust') return;
      tr.clips.forEach((c) => {
        if ((c.type !== 'video' && c.type !== 'audio') || need.has(c.id)) return; const d = c.start - t;
        if (d > 0 && d < 1.5) { const e = this._el(c), s0 = M.srcAt(c, 0); if (e && e.el.paused && Math.abs(e.el.currentTime - s0) > 0.05) e.el.currentTime = s0; }
      });
    });
    return ents;
  };
  P._ready = async function (ents, tok) {
    const t0 = performance.now();
    while (performance.now() - t0 < (this.exact ? 5000 : 450)) { /* export waits for the real frame */
      if (tok !== this.tok) return false;
      if (ents.every((e) => !e.el.seeking && e.el.readyState >= 2)) return true;
      await sleep(16);
    }
    return true;
  };

  /* ---------- transport ---------- */
  P.renderAt = async function (t) {
    this.t = t; const tok = ++this.tok; await root.EdText.ready(this.p); if (root.EdGL) await root.EdGL.ready(this.p); if (tok !== this.tok) return; const pl = M.plan(this.p, t);
    const ents = this._sync(t, false, pl); this._draw(pl, t);
    const vids = ents.filter((e) => e.video); if (!vids.length) return;
    const ok = await this._ready(vids, tok); if (!ok || tok !== this.tok || this.playing) return;
    this._draw(M.plan(this.p, t), t);
  };
  P.play = function () {
    if (this.playing) return; this.initAudio(); this.dur = M.duration(this.p); if (this.dur <= 0) return;
    if (this.t >= this.dur - 0.05) this.t = 0; this.tok++; this.playing = true; this._t0 = performance.now(); this._tb = this.t;
    const loop = () => {
      if (!this.playing) return;
      this.t = this._tb + (performance.now() - this._t0) / 1000;
      if (this.t >= this.dur) { this.t = this.dur; this._frame(Math.max(0, this.dur - 0.001), false); this.pause(); this.onTick && this.onTick(this.t, true); this.onEnd && this.onEnd(); return; }
      const now = performance.now(); if (!this.maxFps || now - (this._drawn || 0) >= 1000 / this.maxFps - 4) { this._drawn = now; try { this._frame(this.t, true); } catch (err) { if (!this._warned) { this._warned = true; console.warn('Frame skipped', err); } } } this.onTick && this.onTick(this.t, false); this.raf = requestAnimationFrame(loop);
    };
    loop();
  };
  P._frame = function (t, playing) { const pl = M.plan(this.p, t); this._sync(t, playing, pl); this._draw(pl, t); };
  /* Frames stop in a hidden tab but sound would carry on unchecked. An export in progress (monitor muted) is left alone. */
  P.silence = function () {
    if (this.playing && this.mon && this.mon.gain.value === 0) return;
    this.pause(); if (this.ac && this.ac.state === 'running') this.ac.suspend().catch(() => {});
  };
  P.pause = function () {
    this.playing = false; cancelAnimationFrame(this.raf); this.pool.forEach((e) => { if (!e.el.paused) e.el.pause(); if (e.rev) this._revStop(e); });
  };
  P.seek = function (t) { this.t = clamp(t, 0, this.dur); return this.renderAt(this.t); };

  /* ---------- drawing ---------- */
  P._draw = function (pl, t) {
    pl.forEach((it) => (it.c ? [it.c] : [it.a, it.b]).forEach((c) => { if (c.type === 'compound') this._nest(c, t); }));
    const x = this.x, w = this.w, h = this.h; this.boxes = {}; this._dt = t;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none';
    this._bgFill(x, w, h);
    pl.forEach((it) => {
      if (it.c) {
        if (it.main && this.p.bg.type === 'blur') this._blurBg(it.c);
        if (this._layer(it.c, t, this.L[0])) { this._tfx(it.c, t, this.L[0]); this._comp(this.L[0], it.c, t); }
      } else {
        if (this.p.bg.type === 'blur' && !it.ov) this._blurBg(it.p < 0.5 ? it.a : it.b);
        const okA = this._layer(it.a, t, this.L[0]), okB = this._layer(it.b, t, this.L[1]);
        if (okA) this._tfx(it.a, t, this.L[0]); if (okB) this._tfx(it.b, t, this.L[1]);
        if (okA && okB) this._trans(it.type, it.p, this.L[0], this.L[1], it.tr, it.ov); else if (okA) this._comp(this.L[0], it.a, t); else if (okB) this._comp(this.L[1], it.b, t);
      }
    });
    M.activeOf(this.p, ['adjust'], t).forEach((c) => this._adjust(c, t));
    M.activeOf(this.p, ['fx'], t).forEach((f) => { if (!f.target) this._fx(f, t); }); /* an effect pinned to one clip is drawn on that clip's layer above */
    M.activeOf(this.p, ['text'], t).forEach((c) => { if (c.type === 'text') this._text(c, t); else this._sticker(c, t); });
    if (this.p.bar && root.EdBar) root.EdBar.draw(x, this.p.bar, t / (this.dur || M.duration(this.p)), w, h);
    { const o = this.p.outro; if (o && o.on && root.EdOutro) { const ce = M.contentEnd(this.p); if (t >= ce) root.EdOutro.draw(this.x, o, t - ce, this.w, this.h); } } /* optional Genesis end card, under the person's own watermark */
    { const wm = this.p.watermark, wa = wm && wm.enabled && this.assets[wm.assetId]; if (wa && wa.img && root.EdGraphics) root.EdGraphics.drawWatermark(this.x, wa.img, wm, this.w, this.h); } /* F508: always last, so it sits above everything */
    this.onDrew && this.onDrew();
  };
  P._nest = function (c, t) {
    this._nests = this._nests || new Map(); let n = this._nests.get(c.id);
    if (!n || n.out.cv.width !== this.w || n.out.cv.height !== this.h) { const w = this.w, h = this.h; n = { out: mk(w, h), L: [mk(w, h), mk(w, h)], T: mk(w, h), S: mk(w, h), G: mk(w, h), K: mk(w, h), A: null }; this._nests.set(c.id, n); }
    const keep = { p: this.p, cv: this.cv, x: this.x, L: this.L, T: this.T, S: this.S, G: this.G, K: this.K, A: this.A, boxes: this.boxes, onDrew: this.onDrew };
    const v = root.EdEdit.view(this.p, c); delete v.bar; /* one bar per video, not per compound clip */
    Object.assign(this, { p: v, cv: n.out.cv, x: n.out.x, L: n.L, T: n.T, S: n.S, G: n.G, K: n.K, A: n.A, onDrew: null });
    try { this._draw(M.plan(v, t), t); } finally { n.A = this.A; Object.assign(this, keep); }
  };
  /* F071: an adjustment layer re-draws what is already on screen through its own colour settings */
  P._adjust = function (c, t) {
    if (c.spot) return this._spot(c, t);
    const w = this.w, h = this.h; if (!this.A || this.A.cv.width !== w || this.A.cv.height !== h) this.A = mk(w, h);
    this.A.x.clearRect(0, 0, w, h); this.A.x.drawImage(this.cv, 0, 0);
    if (!this._layer(c, t, this.L[0])) return; this._tfx(c, t, this.L[0]); delete this.boxes[c.id];
    const x = this.x; x.save(); x.globalAlpha = clamp(M.propAt(c, 'o', t - c.start), 0, 1); x.globalCompositeOperation = 'source-atop'; x.drawImage(this.L[0].cv, 0, 0); x.restore();
  };
  /* Step 3.19 F536/F537: a blur or pixelate patch that sits where tf.x and tf.y put it (so tracking and keyframes move it) and hides what is under it */
  P._spot = function (c, t) {
    const w = this.w, h = this.h, sp = c.spot, lt = t - c.start; if (!this.A || this.A.cv.width !== w || this.A.cv.height !== h) this.A = mk(w, h);
    const A = this.A; A.x.clearRect(0, 0, w, h); A.x.drawImage(this.cv, 0, 0);
    const cx = w / 2 + M.propAt(c, 'x', lt) * w, cy = h / 2 + M.propAt(c, 'y', lt) * h, k = M.propAt(c, 's', lt), rx = Math.max(2, (sp.w || 0.2) * k * w / 2), ry = Math.max(2, rx * (sp.ar || 1)), amt = clamp((sp.amt == null ? 60 : sp.amt) / 100, 0, 1);
    const K = this.K, kx = K.x; kx.setTransform(1, 0, 0, 1, 0, 0); kx.globalCompositeOperation = 'source-over'; kx.globalAlpha = 1; kx.filter = 'none'; kx.clearRect(0, 0, w, h);
    if (sp.kind === 'pixel') {
      const cell = Math.max(2, (4 + amt * 40) * this._u()), sw = Math.max(1, Math.ceil(2 * rx / cell)), sh = Math.max(1, Math.ceil(2 * ry / cell));
      if (!this._P) this._P = mk(64, 64); const Pp = this._P; Pp.cv.width = sw; Pp.cv.height = sh; Pp.x.imageSmoothingEnabled = true; Pp.x.clearRect(0, 0, sw, sh);
      Pp.x.drawImage(A.cv, cx - rx, cy - ry, rx * 2, ry * 2, 0, 0, sw, sh); kx.imageSmoothingEnabled = false; kx.drawImage(Pp.cv, 0, 0, sw, sh, cx - rx, cy - ry, rx * 2, ry * 2); kx.imageSmoothingEnabled = true;
    } else { kx.filter = 'blur(' + (4 + amt * 36) * this._u() + 'px)'; kx.drawImage(A.cv, 0, 0); kx.filter = 'none'; }
    const fe = clamp((sp.feather == null ? 25 : sp.feather) / 100, 0, 1) * Math.min(rx, ry) * 0.6;
    kx.globalCompositeOperation = 'destination-in'; if (fe >= 0.5) kx.filter = 'blur(' + fe.toFixed(1) + 'px)'; kx.fillStyle = '#000'; kx.beginPath();
    if (sp.shape === 'rect') kx.rect(cx - rx, cy - ry, rx * 2, ry * 2); else kx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); kx.fill(); kx.filter = 'none'; kx.globalCompositeOperation = 'source-over';
    const x = this.x; x.save(); x.globalAlpha = clamp(M.propAt(c, 'o', lt), 0, 1); x.drawImage(K.cv, 0, 0); x.restore(); delete this.boxes[c.id];
  };
  P._src = function (c, t) {
    if (c.type === 'compound') { const n = this._nests && this._nests.get(c.id); return n ? n.out.cv : null; }
    if (c.type === 'adjust') return this.A ? this.A.cv : null;
    const a = this.assets[c.assetId]; if (!a) return null;
    if (c.type === 'image') { if (a.anim) return root.EdAnim.frameAt(a.anim, (t == null ? this.t : t) - c.start); return a.img && a.img.complete ? a.img : null; }
    const e = this._el(c); if (!e) return null; if (e.el.readyState >= 2) { e.shown = true; return e.el; } return e.shown && e.el.seeking && e.el.videoWidth ? e.el : null;
  };
  P._blurBg = function (c) {
    if (this.transparent) return;
    const s = this._src(c); if (!s) return; const sw = s.videoWidth || s.naturalWidth, sh = s.videoHeight || s.naturalHeight; if (!sw) return;
    const k = Math.max(this.w / sw, this.h / sh) * 1.2, x = this.x, amt = this.p.bg.blur == null ? 22 : this.p.bg.blur; /* F159: 0 to 60 */
    /* Blurring the full frame every time was most of the cost of playback, so blur a tiny copy and stretch it. */
    const small = Math.max(1, amt * this._u() / 4), bw = Math.max(2, Math.round(this.w / small)), bh = Math.max(2, Math.round(this.h / small));
    const B = this._bg || (this._bg = document.createElement('canvas')); if (B.width !== bw || B.height !== bh) { B.width = bw; B.height = bh; }
    /* Preview only: a soft backdrop can lag a few frames behind. Exports (monitor muted) redraw it every frame. */
    const live = this.playing && !(this.mon && this.mon.gain.value === 0), now = performance.now(), key = c.id + ':' + amt + ':' + bw + 'x' + bh;
    if (live && this._bgKey === key && now - this._bgAt < 150) { x.save(); x.drawImage(B, 0, 0, this.w, this.h); x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, this.w, this.h); x.restore(); return; }
    this._bgKey = key; this._bgAt = now;
    const b = B.getContext('2d'); b.filter = amt > 0 ? 'blur(' + (amt * this._u() * bw / this.w).toFixed(2) + 'px)' : 'none';
    b.drawImage(s, (this.w - sw * k) / 2 * bw / this.w, (this.h - sh * k) / 2 * bh / this.h, sw * k * bw / this.w, sh * k * bh / this.h);
    x.save(); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'medium'; x.drawImage(B, 0, 0, this.w, this.h); x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, this.w, this.h); x.restore();
  };
  /* chroma key / cutout: work on a (possibly downscaled) copy of the frame so the original element stays untouched */
  P._prep = function (c, lt, s, sw, sh) {
    const C = root.EdCutout, ck = c.ck && c.ck.on && C ? M.ckOf(c) : null; let mt = null;
    let hq = null; /* export only: a full-quality matte for exactly this frame (js/providers/matte-bake.js), never the small recorded one */
    if (c.cutout && c.cutout.on && C) {
      if (this.exportMatte) hq = this.exportMatte(c, s);
      if (!hq) { mt = C.matteAt(c.assetId, M.srcAt(c, Math.max(0, lt))); if (!mt) C.ensure(c.assetId).then((ok) => { if (ok && this.onMatte) this.onMatte(); }); }
    }
    if (!ck && !mt && !hq) return { s, sw, sh };
    const k = Math.min(1, (ck ? 640 : 1280) / Math.max(sw, sh)), w = Math.max(2, Math.round(sw * k)), h = Math.max(2, Math.round(sh * k));
    if (!this._W) { const cv = document.createElement('canvas'); this._W = { cv, x: cv.getContext('2d', C2D) }; }   /* no willReadFrequently: it would move cut-out and green-screen clips off the graphics chip */
    const W = this._W; if (W.cv.width !== w || W.cv.height !== h) { W.cv.width = w; W.cv.height = h; }
    const x = W.x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.filter = 'none'; x.clearRect(0, 0, w, h); x.drawImage(s, 0, 0, w, h);
    if (ck && !(root.EdGpu && root.EdGpu.keyToContext(x, w, h, ck))) C.applyKey(x, w, h, ck);
    if (mt || hq) { x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'high'; let matte = hq || C.matteCanvas(mt);
      if (c.refine && c.refine.length && root.EdMaskGeom) { /* F211: the person's brush fixes go on the matte, so preview and export agree */
        if (!this._R) this._R = document.createElement('canvas'); const R = this._R; if (R.width !== w || R.height !== h) { R.width = w; R.height = h; }
        const r = R.getContext('2d'); r.setTransform(1, 0, 0, 1, 0, 0); r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, w, h); r.drawImage(matte, 0, 0, w, h);
        root.EdMaskGeom.paintStrokes(r, c.refine, w, h); matte = R;
      }
      x.drawImage(matte, 0, 0, w, h); x.globalCompositeOperation = 'source-over'; }
    return { s: W.cv, sw: w, sh: h };
  };
  P._layer = function (c, t, L) {
    const x = L.x, w = this.w, h = this.h; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.filter = 'none'; x.clearRect(0, 0, w, h);
    let s = this._src(c, t); if (!s) return false; let sw = s.videoWidth || s.naturalWidth || s.width, sh = s.videoHeight || s.naturalHeight || s.height; if (!sw || !sh) return false;
    const lt = t - c.start, pre = this._prep(c, lt, s, sw, sh); s = pre.s; sw = pre.sw; sh = pre.sh;
    if (c.p3d && c.type === 'image' && root.EdMotion) { const q = root.EdMotion.warp(c, s, sw, sh, lt); s = q.s; sw = q.sw; sh = q.sh; } /* F264 */
    const an = this._anim(c, lt), px = M.propAt(c, 'x', lt) + an.dx, py = M.propAt(c, 'y', lt) + an.dy, ps = M.propAt(c, 's', lt) * an.s, pr = M.propAt(c, 'r', lt) + an.rot;
    const qx = M.propAt(c, 'sx', lt), qy = M.propAt(c, 'sy', lt);
    const cr = M.cropOf(c), ms = M.maskOf(c), cw = sw * (1 - cr.l - cr.r), ch = sh * (1 - cr.t - cr.b); if (cw < 2 || ch < 2) return false;
    const k = c.fit === 'fill' ? Math.max(w / cw, h / ch) : Math.min(w / cw, h / ch), dw = cw * k * ps, dh = ch * k * ps, a = M.effAdj(c), src = [cr.l * sw, cr.t * sh, cw, ch];
    /* anchor (F172): the point that stays put while the clip scales and turns */
    const ax = M.propAt(c, 'ax', lt) * cw * k, ay = M.propAt(c, 'ay', lt) * ch * k, ox = w / 2 + px * w + ax, oy = h / 2 + py * h + ay;
    const place = (cx) => { cx.translate(ox, oy); cx.rotate(pr * Math.PI / 180); cx.scale(qx, qy); cx.translate(-ax * ps, -ay * ps); cx.scale(c.tf.fx ? -1 : 1, c.tf.fy ? -1 : 1); };
    if (ms.shape === 'none') {
      const fr = c.frame, fm = fr && (fr.r > 0 || fr.w > 0) ? Math.min(dw, dh) : 0, rr = fr ? clamp(fr.r || 0, 0, 0.5) * fm / 2 : 0; /* F184: corner radius and border, fractions of the shorter side */
      const rect = (cx) => { cx.beginPath(); cx.moveTo(-dw / 2 + rr, -dh / 2); cx.arcTo(dw / 2, -dh / 2, dw / 2, dh / 2, rr); cx.arcTo(dw / 2, dh / 2, -dw / 2, dh / 2, rr); cx.arcTo(-dw / 2, dh / 2, -dw / 2, -dh / 2, rr); cx.arcTo(-dw / 2, -dh / 2, dw / 2, -dh / 2, rr); cx.closePath(); };
      if (fm) { x.save(); place(x); rect(x); x.clip(); x.filter = M.cssFilter(a); x.drawImage(s, src[0], src[1], src[2], src[3], -dw / 2, -dh / 2, dw, dh); x.restore(); }
      else { x.save(); place(x); x.filter = M.cssFilter(a); x.drawImage(s, src[0], src[1], src[2], src[3], -dw / 2, -dh / 2, dw, dh); x.restore(); }
      if (fr && fr.w > 0) { x.save(); place(x); rect(x); x.lineWidth = clamp(fr.w, 0, 0.1) * fm; x.strokeStyle = fr.color || '#fff'; x.stroke(); x.restore(); }
    }
    else {
      const hw = dw / 2 * ms.size, hh = dh / 2 * ms.size, fe = ms.feather / 100 * Math.min(hw, hh) * 0.5, big = Math.max(w, h) * 4;
      const path = (cx) => { maskPath(cx, ms.shape, hw, hh); if (ms.inv) cx.rect(-big, -big, big * 2, big * 2); };
      if (fe < 0.5) { x.save(); place(x); path(x); x.clip(ms.inv ? 'evenodd' : 'nonzero'); x.filter = M.cssFilter(a); x.drawImage(s, src[0], src[1], src[2], src[3], -dw / 2, -dh / 2, dw, dh); x.restore(); }
      else {
        const K = this.K, kx = K.x; kx.setTransform(1, 0, 0, 1, 0, 0); kx.globalCompositeOperation = 'source-over'; kx.globalAlpha = 1; kx.filter = 'none'; kx.clearRect(0, 0, w, h);
        kx.save(); place(kx); kx.drawImage(s, src[0], src[1], src[2], src[3], -dw / 2, -dh / 2, dw, dh); kx.restore();
        kx.save(); place(kx); kx.globalCompositeOperation = ms.inv ? 'destination-out' : 'destination-in'; kx.filter = 'blur(' + fe.toFixed(1) + 'px)'; kx.fillStyle = '#000';
        maskPath(kx, ms.shape, hw, hh); kx.fill(); kx.restore();
        x.save(); x.filter = M.cssFilter(a); x.drawImage(K.cv, 0, 0); x.restore();
      }
    }
    x.filter = 'none';
    if (c.body && root.EdBody) { x.save(); place(x); root.EdBody.draw(x, c, lt, dw, dh, cr); x.restore(); } /* F467 */
    if (c.lut && c.lut.id && root.EdGpu) this._lut(x, c);
    this._tone(x, a);
    if (c.grade && root.EdColour) root.EdColour.apply(x, c.grade, root.EdGpu);
    this._grade(x, a, w, h);
    this._deco(L, c);
    const rd = pr * Math.PI / 180, vx = -ax * ps * qx, vy = -ay * ps * qy;
    this.boxes[c.id] = { cx: ox + vx * Math.cos(rd) - vy * Math.sin(rd), cy: oy + vx * Math.sin(rd) + vy * Math.cos(rd), w: dw * qx, h: dh * qy, r: pr };
    return true;
  };
  /* 3D LUT colour look (GPU shader, CPU fallback). Built-in 'b:<id>' or an imported .cube stored in the project as 'u:<id>'. */
  P._lutOf = function (id) {
    const G = root.EdGpu; if (!G) return null; if (id.indexOf('b:') === 0) return G.builtin(id);
    this._lutCache = this._lutCache || new Map(); const raw = this.p.luts && this.p.luts[id]; if (!raw) return null;
    let e = this._lutCache.get(id); if (!e || e.raw !== raw) { e = { raw, lut: G.unpack(raw) }; this._lutCache.set(id, e); } return e.lut;
  };
  P._lut = function (x, c) {
    const lut = this._lutOf(c.lut.id), k = (c.lut.k == null ? 100 : c.lut.k) / 100; if (!lut || k <= 0) return;
    try { this.lutPath = root.EdGpu.applyToContext(x, lut, k); } catch (e) { this.lutPath = 'error'; }
  };
  P._tone = function (x, a) {
    const G = root.EdGpu; if (!G) return;
    try {
      const key = [a.hl, a.sh, a.wh, a.bk, a.vb].map((v) => v || 0).join(',');
      if (key !== '0,0,0,0,0') { if (!this._toneCache || this._toneCache.key !== key) this._toneCache = { key, lut: G.toneLut(a) }; G.applyToContext(x, this._toneCache.lut, 1); }
      if (a.shp > 0) G.sharpenContext(x, a.shp);
    } catch (_) { /* keep the frame ungraded */ }
  };
  P._grade = function (x, a, w, h) {
    if (!(a.te || a.ti || a.fa > 0 || a.vi > 0 || a.gr > 0)) return;
    x.save(); x.globalCompositeOperation = 'source-atop';
    if (a.ti) { x.fillStyle = a.ti > 0 ? 'rgba(255,40,200,' + Math.min(0.3, a.ti / 100 * 0.25) + ')' : 'rgba(40,220,90,' + Math.min(0.3, -a.ti / 100 * 0.25) + ')'; x.fillRect(0, 0, w, h); } /* tint: green (-) to magenta (+) */
    if (a.te) { x.fillStyle = a.te > 0 ? 'rgba(255,150,40,' + Math.min(0.35, a.te / 100 * 0.3) + ')' : 'rgba(60,140,255,' + Math.min(0.35, -a.te / 100 * 0.3) + ')'; x.fillRect(0, 0, w, h); }
    if (a.fa > 0) { x.fillStyle = 'rgba(200,200,206,' + (a.fa / 100 * 0.35) + ')'; x.fillRect(0, 0, w, h); }
    if (a.vi > 0) { const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,' + (a.vi / 100 * 0.85) + ')'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    if (a.gr > 0) {
      if (!this.grainTile) { const G = seeded(0, 'grain'); const g = mk(64, 64), d = g.x.createImageData(64, 64); for (let i = 0; i < d.data.length; i += 4) { const v = G() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.x.putImageData(d, 0, 0); this.grainTile = g.cv; }
      x.globalAlpha = a.gr / 100 * 0.4; x.fillStyle = x.createPattern(this.grainTile, 'repeat'); const R = seeded(this._dt, 'grainpos'), u = this._u(); x.scale(u, u); x.translate(R() * 64, R() * 64); x.fillRect(-64, -64, w / u + 64, h / u + 64);
    }
    x.restore();
  };
  /* F185 drop shadow, F186 outline and glow: all follow the layer's alpha, so on a cutout they hug the person */
  P._deco = function (L, c) {
    const d = c.deco; if (!d || !(d.shadow || d.outline || d.glow)) return;
    const w = this.w, h = this.h, u = w / 360, S = this._decoCv || (this._decoCv = mk(w, h)), s = S.x;
    if (S.cv.width !== w || S.cv.height !== h) { S.cv.width = w; S.cv.height = h; }
    s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, w, h);
    /* draw only the shadow of the layer: the source sits off-canvas and the offset brings its shadow back */
    const cast = (color, blur, dx, dy) => { s.save(); s.shadowColor = color; s.shadowBlur = blur; s.shadowOffsetX = w * 2 + dx; s.shadowOffsetY = dy; s.drawImage(L.cv, -w * 2, 0); s.restore(); };
    if (d.shadow) cast('rgba(0,0,0,0.65)', d.shadow * u * 0.6, d.shadow * u * 0.4, d.shadow * u * 0.4);
    if (d.glow) { cast(d.color || '#ffffff', d.glow * u, 0, 0); cast(d.color || '#ffffff', d.glow * u, 0, 0); }
    const ring = (color, r) => { for (let i = 0; i < 24; i++) { const g = i / 24 * Math.PI * 2; cast(color, 0, Math.cos(g) * r, Math.sin(g) * r); } };
    if (d.outline) { /* F215 styles */
      const col = d.color || '#ffffff', r = d.outline * u;
      if (d.ostyle === 'echo') { cast(col, 0, r * 2, 0); cast(col, 0, -r * 2, 0); }
      else if (d.ostyle === 'double') { ring(col, r * 1.8); ring('black', r); }
      else ring(col, r);
    }
    s.drawImage(L.cv, 0, 0);
    L.x.save(); L.x.setTransform(1, 0, 0, 1, 0, 0); L.x.clearRect(0, 0, w, h); L.x.drawImage(S.cv, 0, 0); L.x.restore();
  };
  P._comp = function (L, c, t) {
    const x = this.x; x.save(); x.globalAlpha = clamp(M.propAt(c, 'o', t - c.start) * this._anim(c, t - c.start).a, 0, 1); x.globalCompositeOperation = c.blend || 'source-over'; x.drawImage(L.cv, 0, 0); x.restore();
  };

  /* ---------- transitions ---------- */
  /* tr = the clip's transition object (easing, direction); ov = on an overlay track, so the layers are see-through and must cross-fade */
  P._trans = function (type, p, A, B, tr, ov) {
    const x = this.x, w = this.w, h = this.h, T = root.EdTrans, sm = p * p * (3 - 2 * p), q = T ? T.prog(tr, p) : { e: sm, ea: sm, pp: p }, e = q.e, ea = q.ea; p = q.pp; x.save();
    if (T && T.drawDir(x, type, tr, A.cv, B.cv, w, h, e, ea)) { x.restore(); return; }
    switch (type) {
      case 'black': if (p < 0.5) { x.globalAlpha = 1 - p * 2; x.drawImage(A.cv, 0, 0); } else { x.globalAlpha = (p - 0.5) * 2; x.drawImage(B.cv, 0, 0); } break;
      case 'white': if (p < 0.5) { x.drawImage(A.cv, 0, 0); x.fillStyle = '#fff'; x.globalAlpha = p * 2; x.fillRect(0, 0, w, h); } else { x.drawImage(B.cv, 0, 0); x.fillStyle = '#fff'; x.globalAlpha = (1 - p) * 2; x.fillRect(0, 0, w, h); } break;
      case 'slideL': x.drawImage(A.cv, -e * w, 0); x.drawImage(B.cv, (1 - e) * w, 0); break;
      case 'slideR': x.drawImage(A.cv, e * w, 0); x.drawImage(B.cv, -(1 - e) * w, 0); break;
      case 'slideD': EdSlideDown.slideDown(x, A.cv, B.cv, e, h); break;
      case 'slideU': x.drawImage(A.cv, 0, -e * h); x.drawImage(B.cv, 0, (1 - e) * h); break;
      case 'zoom': { x.drawImage(B.cv, 0, 0); const s = 1 + e * 0.9; x.globalAlpha = 1 - ea; x.translate(w / 2, h / 2); x.scale(s, s); x.drawImage(A.cv, -w / 2, -h / 2); break; }
      case 'zoomout': { x.drawImage(A.cv, 0, 0); const s = 1.7 - 0.7 * e; x.globalAlpha = ea; x.translate(w / 2, h / 2); x.scale(s, s); x.drawImage(B.cv, -w / 2, -h / 2); break; }
      case 'spin': { x.drawImage(B.cv, 0, 0); x.globalAlpha = 1 - ea; x.translate(w / 2, h / 2); x.rotate(e * Math.PI); x.scale(1 - e * 0.5, 1 - e * 0.5); x.drawImage(A.cv, -w / 2, -h / 2); break; }
      case 'wipe': x.drawImage(A.cv, 0, 0); x.beginPath(); x.rect(0, 0, ea * w, h); x.clip(); x.drawImage(B.cv, 0, 0); break;
      case 'zigzag': {
        x.drawImage(A.cv, 0, 0); const amp = w * 0.07, n = 12, edge = ea * (w + amp * 4) - amp * 2; x.beginPath(); x.moveTo(0, 0);
        for (let i = 0; i <= n; i++) x.lineTo(edge + (i % 2 ? amp : -amp), i * h / n);
        x.lineTo(0, h); x.closePath(); x.clip(); x.drawImage(B.cv, 0, 0); break;
      }
      case 'circle': x.drawImage(A.cv, 0, 0); x.beginPath(); x.arc(w / 2, h / 2, ea * Math.hypot(w, h) / 2, 0, TAU); x.clip(); x.drawImage(B.cv, 0, 0); break;
      case 'glitch': {
        const R = seeded(this._dt, 'trglitch'), base = p < 0.5 ? A : B, other = p < 0.5 ? B : A; x.drawImage(base.cv, 0, 0); const k = Math.sin(p * Math.PI);
        for (let i = 0; i < 9; i++) { const y = R() * h, sh = h * (0.02 + R() * 0.07), dx = (R() - 0.5) * w * 0.3 * k; x.drawImage(other.cv, 0, y, w, sh, dx, y, w, sh); }
        break;
      }
      case 'blur': x.filter = 'blur(' + (Math.sin(p * Math.PI) * 16 * this._u()).toFixed(2) + 'px)'; x.drawImage(A.cv, 0, 0); x.globalAlpha = ea; x.drawImage(B.cv, 0, 0); break;
      default:
        if (root.EdGL && String(type).startsWith('gl.') && root.EdGL.draw(x, type, p, A.cv, B.cv, w, h)) break;
        if (ov && this.S) { /* see-through layers: add (1-e)*A and e*B on a scratch layer, then lay that over the picture, so the result does not depend on what is underneath */
          const Sx = this.S.x; Sx.save(); Sx.setTransform(1, 0, 0, 1, 0, 0); Sx.filter = 'none'; Sx.globalCompositeOperation = 'source-over'; Sx.globalAlpha = 1; Sx.clearRect(0, 0, w, h);
          Sx.globalAlpha = 1 - ea; Sx.drawImage(A.cv, 0, 0); Sx.globalCompositeOperation = 'lighter'; Sx.globalAlpha = ea; Sx.drawImage(B.cv, 0, 0); Sx.restore(); x.globalAlpha = 1; x.drawImage(this.S.cv, 0, 0); break;
        }
        x.drawImage(A.cv, 0, 0); x.globalAlpha = ea; x.drawImage(B.cv, 0, 0);
    }
    x.restore();
  };

  /* ---------- global effects ---------- */
  P._rgb = function (src, off) {
    const x = this.x, S = this.S, w = this.w, h = this.h; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; if (this._tgt) x.clearRect(0, 0, w, h); else { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); } x.globalCompositeOperation = 'lighter';
    [['#f00', -off], ['#0f0', 0], ['#00f', off]].forEach((q) => {
      S.x.setTransform(1, 0, 0, 1, 0, 0); S.x.globalCompositeOperation = 'source-over'; S.x.clearRect(0, 0, w, h); S.x.drawImage(src, q[1], 0);
      S.x.globalCompositeOperation = 'multiply'; S.x.fillStyle = q[0]; S.x.fillRect(0, 0, w, h); x.drawImage(S.cv, 0, 0);
    });
    x.restore();
  };
  /* what an effect that needs a plain background paints first: the project colour, or nothing when it runs on one layer (F457) */
  P._fxBase = function (x) { if (this._tgt) x.clearRect(0, 0, this.w, this.h); else this._bgFill(x, this.w, this.h); };
  /* solid colour, or a two-colour linear gradient at an angle (F161) */
  P._bgFill = function (x, w, h) {
    if (this.transparent) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); return; } /* F599: transparent export keeps empty areas clear */
    const b = this.p.bg || {}; let f = b.color || '#000';
    if (b.type === 'image' && this.bgImg && this.bgImg.naturalWidth) { /* F160: background photo, cover-fit */ const iw = this.bgImg.naturalWidth, ih = this.bgImg.naturalHeight, k = Math.max(w / iw, h / ih); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.drawImage(this.bgImg, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k); return; }
    if (b.type === 'gradient') { const a = ((b.angle === undefined ? 180 : b.angle) - 90) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), r = (Math.abs(dx) * w + Math.abs(dy) * h) / 2, cx = w / 2, cy = h / 2, g = x.createLinearGradient(cx - dx * r, cy - dy * r, cx + dx * r, cy + dy * r); g.addColorStop(0, b.color || '#000'); g.addColorStop(1, b.color2 || '#fff'); f = g; }
    x.fillStyle = f; x.fillRect(0, 0, w, h);
  };
  /* F457: run effect f on one layer's canvas instead of the finished picture */
  P._fxOn = function (L, f, t) {
    const sx = this.x, sc = this.cv; this.x = L.x; this.cv = L.cv; this._tgt = true;
    try { this._fx(f, t); } finally { this.x = sx; this.cv = sc; this._tgt = false; }
  };
  P._tfx = function (c, t, L) { M.activeOf(this.p, ['fx'], t).forEach((f) => { if (f.target === c.id) this._fxOn(L, f, t); }); };
  P._fx = function (f, t) {
    const x = this.x, w = this.w, h = this.h, i = clamp((f.fxi == null ? 65 : f.fxi) / 100, 0, 1), T = this.T, lt = t - f.start, pv = (k) => M.fxVal(f, k), R = seeded(t, f.id);
    T.x.setTransform(1, 0, 0, 1, 0, 0); T.x.globalAlpha = 1; T.x.globalCompositeOperation = 'source-over'; T.x.filter = 'none'; T.x.clearRect(0, 0, w, h); T.x.drawImage(this.cv, 0, 0);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    switch (f.fx) {
      case 'shake': this._fxBase(x); x.translate(w / 2, h / 2); x.rotate((R() - 0.5) * 0.03 * i); x.scale(pv('zoom'), pv('zoom')); x.drawImage(T.cv, -w / 2 + (R() - 0.5) * w * 0.05 * i, -h / 2 + (R() - 0.5) * h * 0.03 * i); break;
      case 'pulse': { const k = 1 + 0.14 * i * pv('strength') * Math.pow(Math.abs(Math.sin(lt * Math.PI * 2 * pv('rate'))), 6); x.translate(w / 2, h / 2); x.scale(k, k); x.drawImage(T.cv, -w / 2, -h / 2); break; }
      case 'wave': case 'zigzag': {
        this._fxBase(x); const n = Math.max(24, Math.round(h / 14)), sh = h / n, amp = w * 0.055 * i;
        for (let k = 0; k < n; k++) { const ph = k / n * pv('cycles') + lt * pv('speed'), o = f.fx === 'wave' ? Math.sin(ph * TAU) : tri(ph); x.drawImage(T.cv, 0, k * sh, w, sh + 1, o * amp - amp, k * sh, w + amp * 2, sh + 1); }
        break;
      }
      case 'glitch': {
        x.drawImage(T.cv, 0, 0); const n = Math.round((5 + 9 * i) * pv('count'));
        for (let k = 0; k < n; k++) { const y = R() * h, sh = h * (0.01 + R() * pv('slice')); x.drawImage(T.cv, 0, y, w, sh, (R() - 0.5) * w * 0.28 * i, y, w, sh); }
        if (R() < pv('split')) { T.x.clearRect(0, 0, w, h); T.x.drawImage(this.cv, 0, 0); this._rgb(T.cv, w * 0.012 * i); }
        break;
      }
      case 'rgb': this._rgb(T.cv, w * 0.01 * i * pv('spread') + w * 0.008 * i * pv('wobble') * Math.sin(lt * 18)); break;
      case 'vhs': { this._rgb(T.cv, w * 0.007 * i + 1); x.fillStyle = 'rgba(0,0,0,' + 0.22 * i * pv('lines') + ')'; for (let y = 0, g4 = Math.max(2, 4 * this._u()); y < h; y += g4) x.fillRect(0, y, w, g4 * 0.375); x.fillStyle = 'rgba(255,255,255,' + 0.1 * i + ')'; x.fillRect(0, ((lt * 0.35) % 1) * h, w, h * 0.035); break; }
      case 'glow': x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.6 * i; x.filter = 'blur(' + Math.round(w / 50 * pv('radius')) + 'px) brightness(1.25)'; x.drawImage(T.cv, 0, 0); break;
      case 'ghost': { if (this.G.at == null || t < this.G.at - 0.001 || t - this.G.at > 0.25) this.G.has = false; this.G.at = t; /* a jump must not drag an old trail along */ if (this.G.has) { x.globalAlpha = Math.min(0.95, (0.18 + 0.5 * i) * pv('trail')); x.drawImage(this.G.cv, 0, 0); } this.G.x.globalAlpha = 1; this.G.x.drawImage(this.cv, 0, 0); this.G.has = true; break; }
      case 'mirror': {
        const side = pv('side');
        if (side === 'left') { x.translate(w, 0); x.scale(-1, 1); x.drawImage(T.cv, 0, 0, w / 2, h, 0, 0, w / 2, h); }
        else if (side === 'right') { x.translate(w, 0); x.scale(-1, 1); x.drawImage(T.cv, w / 2, 0, w / 2, h, w / 2, 0, w / 2, h); }
        else if (side === 'top') { x.translate(0, h); x.scale(1, -1); x.drawImage(T.cv, 0, 0, w, h / 2, 0, 0, w, h / 2); }
        else { x.translate(0, h); x.scale(1, -1); x.drawImage(T.cv, 0, h / 2, w, h / 2, 0, h / 2, w, h / 2); }
        break;
      }
      case 'pixel': {
        const ps = Math.max(2, Math.round((4 + 40 * i) * pv('size') * this._u())), sw = Math.ceil(w / ps), sh = Math.ceil(h / ps); this.S.x.setTransform(1, 0, 0, 1, 0, 0); this.S.x.clearRect(0, 0, w, h); this.S.x.drawImage(T.cv, 0, 0, w, h, 0, 0, sw, sh);
        x.imageSmoothingEnabled = false; x.drawImage(this.S.cv, 0, 0, sw, sh, 0, 0, sw * ps, sh * ps); break;
      }
      case 'blur': x.filter = 'blur(' + (i * 12 * pv('radius') * this._u()).toFixed(2) + 'px)'; x.drawImage(T.cv, 0, 0); break;
      case 'flash': x.fillStyle = '#fff'; x.globalAlpha = i * Math.pow(Math.max(0, Math.sin(lt * pv('rate'))), 12); x.fillRect(0, 0, w, h); break;
      case 'bars': { const bh = Math.min(h * 0.45, h * 0.14 * i * pv('height')); x.fillStyle = '#000'; x.fillRect(0, 0, w, bh); x.fillRect(0, h - bh, w, bh); break; }
      default: if (root.EdGLFx && root.EdGLFx.has(f.fx)) { this._fxBase(x); if (!root.EdGLFx.draw(x, T.cv, f.fx, { i, t: lt, a: pv('a'), b: pv('b') }, w, h)) x.drawImage(T.cv, 0, 0); } break;
    }
    x.restore();
  };

  /* ---------- text + stickers ---------- */
  P._anim = function (c, lt) {
    const R = seeded(lt, c.id);
    const d = c.aDur || 0.45, r = { a: 1, s: 1, dx: 0, dy: 0, rot: 0, chars: 1, glitch: false, stag: '', pin: 1 }, pin = clamp(lt / d, 0, 1), pout = clamp((c.dur - lt) / d, 0, 1), e = M.ease;
    switch (c.aIn) {
      case 'fade': r.a *= e(pin); break;
      case 'pop': r.s *= 0.4 + 0.6 * back(pin); r.a *= clamp(pin * 2.5, 0, 1); break;
      case 'slide': r.dy += (1 - e(pin)) * 0.08; r.a *= e(pin); break;
      case 'type': r.chars = pin; break;
      case 'bounce': r.dy -= (1 - pin) * 0.14 * Math.abs(Math.cos(pin * Math.PI * 3)); r.a *= clamp(pin * 3, 0, 1); break;
      case 'rise': case 'cascade': case 'words': r.stag = c.aIn; r.pin = pin; break;
      case 'glitch': if (pin < 1) { r.glitch = true; r.jit = R(); r.dx += (R() - 0.5) * 0.05 * (1 - pin); } break;
      case 'zoom': r.s *= 1.6 - 0.6 * e(pin); r.a *= e(pin); break;
      case 'left': r.dx -= 1 - e(pin); break;
      case 'right': r.dx += 1 - e(pin); break;
      case 'spin': r.rot -= (1 - e(pin)) * 180; r.s *= 0.3 + 0.7 * e(pin); r.a *= e(pin); break;
      default: break;
    }
    switch (c.aOut) {
      case 'fade': r.a *= e(pout); break;
      case 'pop': r.s *= 0.5 + 0.5 * e(pout); r.a *= e(pout); break;
      case 'slide': r.dy += (1 - e(pout)) * 0.08; r.a *= e(pout); break;
      case 'zoom': r.s *= 1.6 - 0.6 * e(pout); r.a *= e(pout); break;
      case 'left': r.dx -= 1 - e(pout); break;
      case 'right': r.dx += 1 - e(pout); break;
      case 'spin': r.rot += (1 - e(pout)) * 180; r.s *= 0.3 + 0.7 * e(pout); r.a *= e(pout); break;
      default: break;
    }
    switch (c.aCombo) { /* one move over the whole clip */
      case 'breathe': r.s *= 1 + 0.08 * (1 - Math.cos(lt * 2.4)) / 2; break;
      case 'rock': r.rot += 4 * Math.sin(lt * 3); r.s *= 1.08; break;
      case 'float': r.dy += 0.025 * Math.sin(lt * 2); r.s *= 1.06; break;
      case 'fly': r.dx += (1 - e(pin)) - (1 - e(pout)); break;
      case 'twirl': r.rot += (1 - e(pout)) * 120 - (1 - e(pin)) * 120; r.s *= (0.4 + 0.6 * e(pin)) * (0.4 + 0.6 * e(pout)); r.a *= e(pin) * e(pout); break;
      default: break;
    }
    switch (c.aLoop) {
      case 'pulse': r.s *= 1 + 0.06 * Math.sin(lt * 6); break;
      case 'shake': r.dx += (R() - 0.5) * 0.012; r.dy += (R() - 0.5) * 0.012; break;
      case 'blink': if (Math.floor(lt * 2.5) % 2) r.a *= 0.25; break;
      case 'swing': r.rot += 6 * Math.sin(lt * 4); break;
      case 'bob': r.dy += 0.02 * Math.sin(lt * 5); break;
      default: break;
    }
    return r;
  };
  P._text = function (c, t) {
    const lt = t - c.start, an = this._anim(c, lt), T = root.EdText;
    if (!T.isLoaded(c.text.font)) T.load(T.bundledName(c.text.font)).then((ok) => { if (ok && !this.playing) this._draw(M.plan(this.p, this.t), this.t); });
    this.boxes[c.id] = T.draw(this.x, c, { w: this.w, h: this.h, an, lt, ease: M.ease, back, tri, px: M.propAt(c, 'x', lt), py: M.propAt(c, 'y', lt), rot: M.propAt(c, 'r', lt), scale: M.propAt(c, 's', lt) * an.s, alpha: M.propAt(c, 'o', lt) * an.a });
  };
  P._sticker = function (c, t) {
    const x = this.x, w = this.w, h = this.h, lt = t - c.start, an = this._anim(c, lt);
    const px = M.propAt(c, 'x', lt), py = M.propAt(c, 'y', lt), ps = M.propAt(c, 's', lt) * an.s, pr = M.propAt(c, 'r', lt), po = M.propAt(c, 'o', lt) * an.a;
    if (c.shape && c.shape.kind === 'lottie') { /* F501 */
      const lw = (c.shape.w || 0.5) * w, cx1 = w / 2 + px * w + an.dx * w, cy1 = h / 2 + py * h + an.dy * h; let lh = 0;
      x.save(); x.translate(cx1, cy1); x.rotate((pr + an.rot) * Math.PI / 180); x.scale(ps, ps); x.globalAlpha = clamp(po, 0, 1);
      try { lh = root.EdLottie.draw(x, c.shape.data, lt, lw); } catch (_) { /* damaged animation: draw nothing */ }
      x.restore(); this.boxes[c.id] = { cx: cx1, cy: cy1, w: lw * ps, h: (lh || lw) * ps, r: pr + an.rot }; return;
    }
    if (c.shape && root.EdGraphics) { /* F499 shapes */
      const sh = c.shape, sw0 = (sh.w || 0.36) * w, sh0 = (sh.h || 0.36) * w, cx0 = w / 2 + px * w + an.dx * w, cy0 = h / 2 + py * h + an.dy * h;
      x.save(); x.translate(cx0, cy0); x.rotate((pr + an.rot) * Math.PI / 180); x.scale(ps, ps); x.globalAlpha = clamp(po, 0, 1);
      try { root.EdGraphics.drawShape(x, sh.kind, sw0, sh0, { fill: sh.fill, stroke: sh.stroke || undefined, progress: lt / c.dur, left: c.dur - lt, text: sh.text, pts: sh.pts, strokeWidth: (sh.strokeW || 0) * w / 360 }); } catch (_) { /* unknown shape: draw nothing */ }
      x.restore(); this.boxes[c.id] = { cx: cx0, cy: cy0, w: Math.max(sw0, 24) * ps, h: Math.max(sh0, 24) * ps, r: pr + an.rot }; return;
    }
    const fs = 72 * w / 360, cx = w / 2 + px * w + an.dx * w, cy = h / 2 + py * h + an.dy * h;
    x.save(); x.translate(cx, cy); x.rotate((pr + an.rot) * Math.PI / 180); x.scale(ps, ps); x.globalAlpha = clamp(po, 0, 1); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = fs + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.fillText(c.sticker, 0, 0); x.restore();
    this.boxes[c.id] = { cx, cy, w: fs * 1.3 * ps, h: fs * 1.3 * ps, r: pr + an.rot };
  };

  /* ---------- export (real time, honest) ---------- */
  function pickMime() {
    if (root.VS && root.VS.pickRecorderMime) { const m = root.VS.pickRecorderMime(); if (m) return m; }
    const l = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']; return l.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch (_) { return false; } }) || '';
  }
  P.exportVideo = async function (o) {
    this.pause();
    this.pause();
    this.initAudio(); if (!this.ac) throw new Error('Audio engine unavailable in this browser');
    await this.ac.resume(); this.mon.gain.value = 0; const prev = this.long; this.setSize(o.long); this.t = 0; await this.renderAt(0);
    const stream = this.cv.captureStream(o.fps || 30); this.dest.stream.getAudioTracks().forEach((tk) => stream.addTrack(tk));
    const mime = pickMime(), rec = new MediaRecorder(stream, Object.assign({ videoBitsPerSecond: o.bitrate || 8e6, audioBitsPerSecond: 160000 }, mime ? { mimeType: mime } : {}));
    const chunks = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); }; const stopped = new Promise((r) => { rec.onstop = r; });
    let cancelled = false, finish; rec.start(500);
    o.cancel = () => { cancelled = true; this.pause(); if (finish) finish(); };
    const prevTick = this.onTick; this.onTick = (t) => { o.onProgress && o.onProgress(clamp(t / this.dur, 0, 1)); };
    await new Promise((res) => { finish = res; this.onEnd = res; this.t = 0; this.play(); });
    await sleep(250); try { rec.stop(); } catch (_) { /* ignore */ } await stopped;
    this.onEnd = null; this.onTick = prevTick; this.mon.gain.value = 1; this.setSize(prev); await this.renderAt(0);
    return cancelled ? null : new Blob(chunks, { type: (mime || 'video/webm').split(';')[0] });
  };

  root.EdEngine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
