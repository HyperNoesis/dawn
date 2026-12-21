/* Genesis Editor Pro: export. Presets + offline WebCodecs MP4 (H.264 when the device encodes it, VP9 otherwise) muxed with mp4-muxer.
   Renders frame by frame (not real time), mixes audio offline. The MediaRecorder WebM path in engine.js stays as the fallback. */
(function (root) {
  'use strict';
  const M = root.EdModel, clamp = M.clamp;
  /* Presets suit a platform; they never change the project's canvas, the dialog tells you when the ratios differ. */
  const PRESETS = [
    { id: 'tiktok', label: 'TikTok', ratio: '9:16', res: 1080, fps: 30 }, { id: 'reels', label: 'Reels', ratio: '9:16', res: 1080, fps: 30 },
    { id: 'shorts', label: 'YouTube Shorts', ratio: '9:16', res: 1080, fps: 30 }, { id: 'youtube', label: 'YouTube', ratio: '16:9', res: 1080, fps: 30 },
    { id: 'youtube4k', label: 'YouTube 4K', ratio: '16:9', res: 2160, fps: 30 }, { id: 'youtube4k60', label: 'YouTube 4K 60', ratio: '16:9', res: 2160, fps: 60 }
  ];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /* short side (px) -> long side for a ratio */
  const longSide = (short, r) => Math.round(short * Math.max(r.w, r.h) / Math.min(r.w, r.h));
  /* target bitrate (bits/s) for a frame size and rate; `q` 0.1 good .. 0.26 max (bits per pixel per frame at 30 fps scale) */
  const bitrateFor = (w, h, fps, q) => Math.round(clamp(w * h * fps * (q || 0.16) * 0.55, 1.5e6, 80e6));
  /* H.264 High profile level from frame size and macroblock rate (spec table A-1): 4K30 needs 5.1, 4K60 needs 5.2, 1080p60 needs 4.2 */
  const AVC_LEVELS = [[0x1f, 3600, 108000], [0x20, 5120, 216000], [0x28, 8192, 245760], [0x2a, 8704, 522240], [0x32, 22080, 589824], [0x33, 36864, 983040], [0x34, 36864, 2073600]];
  function avcCodec(w, h, fps) {
    const mbs = Math.ceil(w / 16) * Math.ceil(h / 16), rate = mbs * (fps || 30);
    for (const [c, fs, mr] of AVC_LEVELS) if (mbs <= fs && rate <= mr) return 'avc1.6400' + c.toString(16);
    return 'avc1.640034';
  }
  async function pickVideoCodec(w, h, fps, bitrate, want) {
    if (!root.VideoEncoder) return null;
    const list = [['avc', avcCodec(w, h, fps)], ['avc', 'avc1.4d0028'], ['vp9', w * h * (fps || 30) > 2088960 * 30 ? 'vp09.00.51.08' : w * h > 2088960 ? 'vp09.00.50.08' : 'vp09.00.40.08']];
    /* F578/F579: HEVC and AV1 only when asked for, at a level that fits the frame */
    const px = w * h, fast = (fps || 30) > 30;
    if (want === 'hevc') list.splice(0, list.length, ['hevc', 'hvc1.1.6.L' + (px > 2088960 ? (fast ? 153 : 150) : px > 983040 ? (fast ? 123 : 120) : 93) + '.B0']);
    if (want === 'av1') list.splice(0, list.length, ['av1', 'av01.0.' + (px > 2088960 ? (fast ? '13' : '12') : fast ? '09' : '08') + 'M.08']);
    for (const [name, codec] of list.filter((x) => !want || x[0] === want)) { try { const r = await VideoEncoder.isConfigSupported({ codec, width: w, height: h, bitrate, framerate: fps }); if (r && r.supported) return { name, codec }; } catch (_) { /* try next */ } }
    return null;
  }
  async function pickAudioCodec() {
    if (!root.AudioEncoder) return null;
    for (const [name, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']]) { try { const r = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 }); if (r && r.supported) return { name, codec }; } catch (_) { /* next */ } }
    return null;
  }
  /* Which formats, sizes and frame rates does this device really support? fps60[res] is true when that size also encodes at 60 fps. */
  async function capabilities(ratio) {
    const out = { mp4: false, codec: null, maxRes: 0, audio: null, fps60: {}, fps120: {} }; const r = M.ratioOf(ratio || '16:9');
    if (!root.VideoEncoder || !root.Mp4Muxer) return out;
    for (const res of [2160, 1440, 1080, 720]) {
      const L = longSide(res, r), w = (r.w >= r.h ? L : res) & ~1, h = (r.w >= r.h ? res : L) & ~1;
      const c = await pickVideoCodec(w, h, 30, 8e6); if (!c) continue;
      out.mp4 = true; out.maxRes = Math.max(out.maxRes, res); out.codec = out.codec || c.name;
      out.fps60[res] = !!(await pickVideoCodec(w, h, 60, bitrateFor(w, h, 60, 0.16)));
      out.fps120[res] = !!(await pickVideoCodec(w, h, 120, bitrateFor(w, h, 120, 0.12)));
    }
    out.audio = await pickAudioCodec(); return out;
  }

  /* ---------- offline audio mix ---------- */
  async function mixAudio(eng, dur, onProgress, range, rawMix) {
    const p = eng.p, SR = 48000, frames = Math.max(1, Math.ceil(dur * SR)), oc = new OfflineAudioContext(2, frames, SR), STEP = 0.02, n = Math.ceil(dur / STEP) + 1;
    const { clips, views } = root.EdEdit.audible(p);
    if (!clips.length) return null;
    const ML = root.GenesisAudio && root.GenesisAudio.master ? root.GenesisAudio.master(oc) : null; if (ML) ML.connect(oc.destination); /* master safety limiter */
    /* per-clip transition crossfade multipliers on the same 20 ms grid */
    const mult = {}; clips.forEach((c) => { mult[c.id] = null; });
    for (let i = 0; i < n; i++) { const at = Math.min(dur - 1e-4, i * STEP), pl = views.flatMap((v) => M.plan(v, at)); pl.forEach((it) => { if (it.a) { [[it.a, 1 - it.p], [it.b, it.p]].forEach(([c, v]) => { if (mult[c.id] === undefined) return; (mult[c.id] = mult[c.id] || new Float32Array(n).fill(1))[i] = v; }); } }); }
    const bufs = new Map(); let any = false, done = 0; try { await eng._gateInit(oc); } catch (_) { /* no gate */ }
    for (const c of clips) {
      const projectAsset = p.assets && p.assets[c.assetId], a = eng.assets[c.assetId] || projectAsset;
      if (!a || !a.url) {
        continue;
      }
      if (!bufs.has(c.assetId)) {
        try {
          const response = await fetch(a.url, { mode: 'cors', credentials: 'omit' });
          if (!response.ok) throw new Error('stream request returned ' + response.status);
          const ab = await response.arrayBuffer();
          bufs.set(c.assetId, await oc.decodeAudioData(ab));
        } catch (error) {
          bufs.set(c.assetId, null);
        }
      }
      let buf = bufs.get(c.assetId); done++; if (onProgress) onProgress(done / clips.length); if (!buf) continue;
      /* reversed video: play a reversed copy of the sound, starting where the reversed source range begins */
      let off = Math.max(0, c.in);
      if (c.rev && c.type === 'video') {
        const rk = c.assetId + ':r'; if (!bufs.has(rk)) { const rb = oc.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate); for (let ch = 0; ch < buf.numberOfChannels; ch++) rb.getChannelData(ch).set(buf.getChannelData(ch).slice().reverse()); bufs.set(rk, rb); }
        off = Math.max(0, buf.duration - (c.in + c.dur * c.speed)); buf = bufs.get(rk);
      }
      let fixed = false; /* keep pitch: stretch just this clip's part of the source (constant speed or curve), then play at 1x */
      if (c.keepPitch !== false && (M.hasCurve(c) || Math.abs(c.speed - 1) > 0.01)) {
        const sr = buf.sampleRate, m = Math.max(1, Math.ceil(c.dur * sr)), chs = [];
        for (let ch = 0; ch < buf.numberOfChannels; ch++) chs.push(buf.getChannelData(ch));
        const rb = oc.createBuffer(chs.length, m, sr);
        M.stretch(chs, Math.round(off * sr), m, (i) => clamp(M.rateAt(c, i / sr), 0.0625, M.MAX_PLAY_RATE)).forEach((d, ch) => rb.getChannelData(ch).set(d));
        buf = rb; off = 0; fixed = true;
      }
      const src = oc.createBufferSource(); src.buffer = buf; const g = oc.createGain(); { const ec = eng._eqChain(oc, src, g); eng._eqApply(ec, c); } g.connect(ML || oc.destination);
      const steps = Math.max(2, Math.ceil(c.dur / STEP) + 1), rate = new Float32Array(steps), gain = new Float32Array(steps);
      for (let k = 0; k < steps; k++) { const lt = Math.min(c.dur, k * STEP), t = c.start + lt, gi = Math.min(n - 1, Math.round(t / STEP)); const r = M.rateAt(c, lt); rate[k] = clamp(r, 0.0625, M.MAX_PLAY_RATE); gain[k] = r > M.MAX_PLAY_RATE ? 0 : eng._gain(c, t) * (mult[c.id] ? mult[c.id][gi] : 1); }
      src.playbackRate.setValueAtTime(rate[0], 0); if (fixed) src.playbackRate.value = 1; else if (M.hasCurve(c)) src.playbackRate.setValueCurveAtTime(rate, c.start, c.dur); else src.playbackRate.value = c.speed;
      g.gain.setValueCurveAtTime(gain, c.start, Math.max(STEP * 2, c.dur));
      src.start(c.start, off); src.stop(c.start + c.dur); any = true;
    }
    if (!any) return null;
    let out = await oc.startRendering();
    if (range) { /* keep only [start, end): timestamps in the file then start at 0 */
      const a = Math.max(0, Math.round(range.start * SR)), b = Math.min(out.length, Math.round(range.end * SR)), len = Math.max(1, b - a);
      const cut = new AudioBuffer({ numberOfChannels: out.numberOfChannels, length: len, sampleRate: SR });
      for (let ch = 0; ch < out.numberOfChannels; ch++) cut.copyToChannel(out.getChannelData(ch).subarray(a, a + len), ch);
      out = cut;
    }
    if (rawMix) return out;
    return normalise(out, M.lufsOf(p), M.masterOf(p), p.tp);
  }

  /* Loudness normalisation on export (spec P1): bring the mix to -16 LUFS, at most +9 dB up, never past -0.2 dBFS. Quiet-only mixes are raised, loud ones lowered. */
  function normalise(buf, target, master, tp) {
    if (tp != null && target != null && buf && root.GenesisTruePeak) {
      /* B24: a platform was chosen. Reach its loudness and keep the true peak under its ceiling. */
      const ch = []; for (let i = 0; i < buf.numberOfChannels; i++) ch.push(buf.getChannelData(i));
      try { const r = root.GenesisTruePeak.matchLoudness(ch, buf.sampleRate, target, tp); buf.normalisedFrom = r.before; buf.normalisedGainDb = r.gainDb; buf.loudnessResult = r; return buf; } catch (_) { /* fall through to the plain gain */ }
    }
    normaliseTo(buf, target);
    if (buf && master !== 1) for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.max(-0.977, Math.min(0.977, d[i] * master)); }
    return buf;
  }
  function normaliseTo(buf, target) {
    if (target == null) return buf;
    try {
      const L = root.GenesisLoudness; if (!L || !buf) return buf;
      const ch = []; for (let i = 0; i < buf.numberOfChannels; i++) ch.push(buf.getChannelData(i));
      const r = L.measure(ch, buf.sampleRate), lufs = typeof r === 'number' ? r : r && (r.lufs != null ? r.lufs : r.integrated);
      if (!isFinite(lufs)) return buf;
      let peak = 0; ch.forEach((d) => { for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; } });
      let g = Math.pow(10, Math.min(9, target - lufs) / 20); if (peak > 0) g = Math.min(g, 0.977 / peak);
      if (Math.abs(g - 1) > 0.01) ch.forEach((d) => { for (let i = 0; i < d.length; i++) d[i] *= g; });
      buf.normalisedFrom = lufs; buf.normalisedGainDb = 20 * Math.log10(g);
    } catch (_) { /* keep the mix as is */ }
    return buf;
  }


  /* ---------- export-quality cutout (W3): one full matte per exported frame ---------- */
  /* Opens a MatteBake per cutout asset and installs eng.exportMatte(clip, source) -> alpha canvas. Returns { close(), count }.
     Throws (never swaps in another model) when the engine cannot run; stills are matted once and reused. */
  async function openCutouts(eng, onStatus) {
    const B = root.VS && root.VS.MatteBake, clips = []; root.EdEdit.walk(eng.p, (c, tr) => { if (!tr.hidden && c.cutout && c.cutout.on && (c.type === 'video' || c.type === 'image')) clips.push(c); });
    if (!clips.length) return { close() { /* nothing */ }, count: 0 };
    const G = root.EdGpuCutout, gpuRec = (c) => { const r = root.EdCutout && root.EdCutout.get(c.assetId); return !!(r && r.gpu && c.type === 'video' && G); };
    if (!B && clips.some((c) => !gpuRec(c))) throw new Error('The high-quality cutout engine is not loaded in this build.');
    const tier = B ? B.qualityPlan('auto', B.deviceTier()).export : null, open = new Map(), stills = new Map(), gpu = new Map();   /* gpu: clips cut out on the GPU service read their kept alpha video, frame by frame */
    const dims = (s) => ({ width: s.videoWidth || s.naturalWidth || s.width, height: s.videoHeight || s.naturalHeight || s.height });
    eng.exportMatte = (c, s) => {
      if (!s) return null; const gm = gpu.get(c.assetId); if (gm) return gm.canvas(); const o = open.get(c.assetId); if (!o) return null;
      if (c.type === 'image') { if (!stills.has(c.assetId)) { const m = o.matte(s), cv = root.document.createElement('canvas'); cv.width = m.width; cv.height = m.height; cv.getContext('2d').drawImage(m, 0, 0); stills.set(c.assetId, cv); } return stills.get(c.assetId); }
      return o.matte(s);
    };
    try {
      for (const c of clips) {
        if (open.has(c.assetId) || gpu.has(c.assetId)) continue;
        if (gpuRec(c)) { if (onStatus) onStatus('Opening the GPU cutout…'); const gm = await G.openMatte(c.assetId); if (gm) { gpu.set(c.assetId, gm); continue; } if (onStatus) onStatus('The GPU cutout file is gone, using the saved preview cutout for one clip. Redo it for full detail.'); continue; }
        const s = eng._src(c, c.start); const d = s ? dims(s) : null;
        if (!d || !d.width) throw new Error('Cannot read the size of a clip with a cutout.');
        if (onStatus) onStatus('Loading the cutout model…');
        open.set(c.assetId, await B.open({ width: d.width, height: d.height, tier }));
      }
    } catch (e) { eng.exportMatte = null; open.forEach((o) => o.dispose()); gpu.forEach((g) => g.close()); throw e; }
    /* before(t): seek each GPU alpha video to the source time shown at timeline time t, so the synchronous matte lookup is frame-exact */
    const before = async (t) => { for (const c of clips) { const g = gpu.get(c.assetId); if (!g) continue; const lt = t - c.start; if (lt < 0 || lt > c.dur) continue; await g.before(M.srcAt(c, Math.min(c.dur, Math.max(0, lt)))); } };
    return { count: clips.length, tier, before, gpuClips: gpu.size, close() { eng.exportMatte = null; open.forEach((o) => { try { o.dispose(); } catch (_) { /* ignore */ } }); gpu.forEach((g) => { try { g.close(); } catch (_) { /* ignore */ } }); open.clear(); gpu.clear(); stills.clear(); } };
  }

  function drawMusicCreditsCard(canvas, credits, alpha) {
    if (!canvas || !credits || !String(credits).trim()) return false;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return false;
    const blocks = String(credits).split(/\n\s*\n/).map((part) => {
      const lines = part.split(/\n/).map((line) => line.trim()).filter(Boolean);
      const pick = (prefix) => (lines.find((line) => line.toLowerCase().startsWith(prefix)) || '').replace(/^[^:]+:\s*/, '');
      return { title: pick('music:'), source: pick('source:'), licence: pick('licensed under:') };
    }).filter((b) => b.title || b.source);
    if (!blocks.length) return false;

    const w = canvas.width, h = canvas.height, a = clamp(alpha == null ? 1 : alpha, 0, 1);
    const margin = Math.round(Math.min(w, h) * 0.055);
    const panelTop = Math.round(h * 0.12), panelBottom = Math.round(h * 0.88);
    const panelH = panelBottom - panelTop;
    const titleSize = Math.max(18, Math.min(52, Math.round(h * 0.052)));
    const available = Math.max(1, panelH - titleSize * 2.1 - margin);
    const perTrack = Math.max(1, blocks.length);
    const font = Math.max(12, Math.min(Math.round(h * 0.026), Math.floor(available / (perTrack * 2.2))));
    const metaFont = Math.max(10, Math.round(font * 0.68));
    const rowH = Math.round(font * 1.25 + metaFont * 1.45);
    const totalH = titleSize * 1.7 + rowH * blocks.length;
    const startY = Math.max(panelTop + titleSize * 2, panelTop + (panelH - totalH) / 2 + titleSize * 1.4);
    const maxW = w - margin * 2;

    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(4, 8, 14, 0.92)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(margin * 0.6, panelTop, w - margin * 1.2, panelH);
    ctx.strokeStyle = 'rgba(224, 193, 137, 0.72)';
    ctx.lineWidth = Math.max(1, h / 900);
    ctx.strokeRect(margin * 0.6, panelTop, w - margin * 1.2, panelH);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#e6cda5';
    ctx.font = '700 ' + titleSize + 'px system-ui, sans-serif';
    ctx.fillText('MUSIC CREDITS', margin, startY - titleSize * 0.3, maxW);
    ctx.fillStyle = '#f4f5f7';
    ctx.font = '600 ' + font + 'px system-ui, sans-serif';
    let y = startY + titleSize * 0.65;
    blocks.forEach((block) => {
      const title = block.title || 'Music by credited ccMixter artist';
      ctx.fillStyle = '#f4f5f7';
      ctx.font = '600 ' + font + 'px system-ui, sans-serif';
      ctx.fillText(title, margin, y, maxW);
      y += font * 1.3;
      ctx.fillStyle = '#cbd1d9';
      ctx.font = '400 ' + metaFont + 'px system-ui, sans-serif';
      const source = (block.source || 'https://ccmixter.org/').replace(/^https?:\/\//, '');
      const licence = block.licence.replace(/^https?:\/\//, '');
      ctx.fillText(licence + (source ? '  ·  ' + source : ''), margin, y, maxW);
      y += metaFont * 1.65 + font * 0.15;
    });
    ctx.restore();
    return true;
  }

  /* ---------- resumable export ----------
     The video is encoded in 2-second segments that each start on a key frame. After every segment its encoded chunks are saved in IndexedDB,
     so a cancel, a crash or a closed tab loses at most 2 seconds. Resuming replays the saved chunks into a fresh muxer and carries on
     from the next frame; audio is mixed again at the end (it is quick and deterministic). */
  const fnv = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); };
  /* identity of "what would be rendered": the edit, the imported LUTs and the canvas */
  const projSig = (p) => fnv(M.snap(p) + '|' + JSON.stringify(p.luts || {}) + '|' + (p.fps || 30));
  const rangeSig = (r) => (r ? '|r' + r.start.toFixed(3) + '-' + r.end.toFixed(3) : '');
  const sigOf = (p, r) => projSig(p) + rangeSig(r);
  const jobIdOf = (p) => 'job_' + p.id;
  const segFramesOf = (fps) => Math.max(1, Math.round(fps * 2));
  /* the unfinished export of this project, if it still matches the edit */
  async function pendingJob(p) {
    const St = root.EdStore; if (!St || !St.getJob) return null; let j = null; try { j = await St.getJob(jobIdOf(p)); } catch (_) { j = null; }
    if (!j) return null; return { job: j, valid: j.sig === sigOf(p, j.range), pct: Math.min(1, j.nextFrame / Math.max(1, j.total)) };
  }
  const discardJob = (p) => (root.EdStore && root.EdStore.delJob ? root.EdStore.delJob(jobIdOf(p)).catch(() => undefined) : Promise.resolve());
  const abCopy = (b) => { if (!b) return null; const u = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength); return u.slice().buffer; };
  const cfgCopy = (c) => (c ? { codec: c.codec, codedWidth: c.codedWidth, codedHeight: c.codedHeight, description: abCopy(c.description), colorSpace: c.colorSpace ? { primaries: c.colorSpace.primaries, transfer: c.colorSpace.transfer, matrix: c.colorSpace.matrix, fullRange: c.colorSpace.fullRange } : undefined } : undefined);

  /* o: { long, fps, bitrate, onProgress(0..1), resume: job, persist: false to skip saving, cancel(keep) is assigned } -> Blob (video/mp4) or null when cancelled.
     cancel(true) keeps the saved segments so the export can be resumed; cancel(false) (default) discards them. */
  async function exportMp4(eng, o) {
    if (!root.Mp4Muxer || !root.VideoEncoder) throw new Error('This browser cannot encode MP4.');
    const St = root.EdStore, p = eng.p, jid = jobIdOf(p); let persist = o.persist !== false && !!(St && St.putJob);
    eng.pause();
    const prevLong = eng.long, dur = M.duration(p), job0 = o.resume || null;
    const OPT = root.EdExportOpts, rr = job0 ? job0.range : o.range, rng = rr && OPT ? OPT.clampRange(rr.start, rr.end, dur) : null, edur = rng ? rng.duration : dur;
    const fps = job0 ? job0.fps : (o.fps || 30), total = Math.max(1, Math.round(edur * fps)), SEG = segFramesOf(fps);
    const musicCredits = o.includeMusicCredits !== false && root.EdMusicLogic && root.EdMusicLogic.creditsForProject
      ? root.EdMusicLogic.creditsForProject(p) : '';
    const creditCardSeconds = Math.min(5, edur);
    const creditCardStart = Math.max(0, edur - creditCardSeconds);
    eng.setSize(job0 ? job0.long : o.long); const w = eng.w, h = eng.h, bitrate = job0 ? job0.bitrate : (o.bitrate || bitrateFor(w, h, fps, 0.16));
    let vc = await pickVideoCodec(w, h, fps, bitrate, job0 ? job0.codec.name : o.codecName); if (!vc) throw new Error('This device cannot encode ' + w + '×' + h + (fps > 30 ? ' at ' + fps + ' fps' : '') + ' video. Try a lower resolution or frame rate.');
    if (job0 && (job0.codec.codec !== vc.codec || job0.w !== w || job0.h !== h || job0.total !== total)) { await discardJob(p); throw new Error('This export cannot be resumed (the device settings changed). Start it again.'); }
    const ac = await pickAudioCodec();
    let cancelled = false, keep = false; o.cancel = (k) => { cancelled = true; keep = !!k; };
    const prog = (v) => o.onProgress && o.onProgress(clamp(v, 0, 1));
    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({ target, fastStart: 'in-memory', video: { codec: vc.name, width: w, height: h, frameRate: fps }, audio: ac ? { codec: ac.name, numberOfChannels: 2, sampleRate: 48000 } : undefined });
    let job = job0 ? Object.assign({}, job0) : { id: jid, pid: p.id, name: p.name, sig: sigOf(p, rng), range: rng ? { start: rng.start, end: rng.end } : null, long: eng.long, fps, bitrate, w, h, total, codec: vc, nextFrame: 0, segs: 0, meta: null, created: Date.now() };
    /* resume: replay what is already encoded */
    let start = 0;
    if (job0) {
      for (let sidx = 0; sidx < job0.segs; sidx++) {
        const rows = await St.getJobChunk(jid + ':' + sidx); if (!rows) { await discardJob(p); throw new Error('The saved part of this export is damaged. Start it again.'); }
        rows.forEach((r, k) => { const ch = new EncodedVideoChunk({ type: r.type, timestamp: r.ts, duration: r.dur, data: r.data }); muxer.addVideoChunk(ch, sidx === 0 && k === 0 && job0.meta ? { decoderConfig: job0.meta } : undefined); });
      }
      start = Math.min(total, job0.segs * SEG); prog(0.05 + 0.9 * start / total);
    }
    let encErr = null, seg = [], cut = null;
    const venc = new VideoEncoder({ output: (chunk, meta) => {
      const buf = new Uint8Array(chunk.byteLength); chunk.copyTo(buf);
      if (persist && !job.meta && meta && meta.decoderConfig) job.meta = cfgCopy(meta.decoderConfig);
      seg.push({ type: chunk.type, ts: chunk.timestamp, dur: chunk.duration, data: buf.buffer });
      muxer.addVideoChunk(chunk, meta);
    }, error: (e) => { encErr = e; } });
    venc.configure({ codec: vc.codec, width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality' });
    const save = async (nextFrame) => {
      if (!persist || !seg.length) { seg = []; return; }
      try { await St.putJobChunk(jid + ':' + job.segs, seg); job.segs++; job.nextFrame = nextFrame; job.updated = Date.now(); await St.putJob(job); } catch (_) { /* storage full: the export still finishes, it just cannot be resumed */ persist = false; }
      seg = [];
    };
    eng.exact = true;
    try {
      /* audio is mixed up front (offline, quick) and encoded after the frames, so a cancel wastes little */
      cut = await openCutouts(eng, o.onStatus);
      let mix = null;
      try {
        mix = ac ? await mixAudio(eng, rng ? rng.end : dur, (v) => prog(v * 0.05), rng) : null;
      } catch (error) {
        mix = null;
      }
      for (let i = start; i < total && !cancelled; i++) {
        if (encErr) throw new Error('Video encoder failed: ' + (encErr.message || encErr));
        const relTime = i / fps;
        const t = Math.min(dur - 1e-3, (rng ? rng.start : 0) + relTime); if (cut && cut.before) await cut.before(t); await eng.renderAt(t);
        if (musicCredits && relTime >= creditCardStart) {
          const fade = clamp((relTime - creditCardStart) / 0.35, 0, 1);
          drawMusicCreditsCard(eng.cv, musicCredits, fade);
        }
        const frame = new VideoFrame(eng.cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        venc.encode(frame, { keyFrame: i % SEG === 0 }); frame.close();
        while (venc.encodeQueueSize > 6) await sleep(4);
        if ((i + 1) % SEG === 0 && i + 1 < total) { await venc.flush(); if (encErr) throw new Error('Video encoder failed: ' + (encErr.message || encErr)); if (!cancelled) await save(i + 1); }
        if (i % 4 === 0) { prog(0.05 + 0.9 * i / total); await sleep(0); }
      }
      if (cancelled) { try { venc.close(); } catch (_) { /* closed */ } if (!keep) await discardJob(p); return null; }
      await venc.flush(); if (encErr) throw new Error('Video encoder failed: ' + (encErr.message || encErr));
      if (mix && ac) {
        let aerr = null; const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { aerr = e; } });
        aenc.configure({ codec: ac.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 });
        const L = mix.getChannelData(0), R = mix.numberOfChannels > 1 ? mix.getChannelData(1) : L, CH = 48000;
        for (let s2 = 0; s2 < L.length; s2 += CH) { const nn = Math.min(CH, L.length - s2), d = new Float32Array(nn * 2); d.set(L.subarray(s2, s2 + nn), 0); d.set(R.subarray(s2, s2 + nn), nn); const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: nn, numberOfChannels: 2, timestamp: Math.round(s2 * 1e6 / 48000), data: d }); aenc.encode(ad); ad.close(); }
        await aenc.flush(); aenc.close(); if (aerr) throw new Error('Audio encoder failed: ' + (aerr.message || aerr));
      }
      venc.close(); muxer.finalize(); prog(1); await discardJob(p);
      return new Blob([target.buffer], { type: 'video/mp4' });
    } finally { eng.exact = false; try { if (cut) cut.close(); } catch (_) { /* ignore */ } try { if (venc.state !== 'closed') venc.close(); } catch (_) { /* ignore */ } eng.setSize(prevLong); await eng.renderAt(0); }
  }

  root.EdExport = { PRESETS, longSide, bitrateFor, avcCodec, capabilities, exportMp4, mixAudio, pickVideoCodec, openCutouts, drawMusicCreditsCard, projSig, sigOf, pendingJob, discardJob, segFramesOf, fnv };
  if (typeof module !== 'undefined') module.exports = root.EdExport;
})(typeof window !== 'undefined' ? window : globalThis);
