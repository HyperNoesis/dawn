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
  async function pickVideoCodec(w, h, fps, bitrate) {
    if (!root.VideoEncoder) return null;
    const list = [['avc', avcCodec(w, h, fps)], ['avc', 'avc1.4d0028'], ['vp9', w * h * (fps || 30) > 2088960 * 30 ? 'vp09.00.51.08' : w * h > 2088960 ? 'vp09.00.50.08' : 'vp09.00.40.08']];
    for (const [name, codec] of list) { try { const r = await VideoEncoder.isConfigSupported({ codec, width: w, height: h, bitrate, framerate: fps }); if (r && r.supported) return { name, codec }; } catch (_) { /* try next */ } }
    return null;
  }
  async function pickAudioCodec() {
    if (!root.AudioEncoder) return null;
    for (const [name, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']]) { try { const r = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 }); if (r && r.supported) return { name, codec }; } catch (_) { /* next */ } }
    return null;
  }
  /* Which formats, sizes and frame rates does this device really support? fps60[res] is true when that size also encodes at 60 fps. */
  async function capabilities(ratio) {
    const out = { mp4: false, codec: null, maxRes: 0, audio: null, fps60: {} }; const r = M.ratioOf(ratio || '16:9');
    if (!root.VideoEncoder || !root.Mp4Muxer) return out;
    for (const res of [2160, 1440, 1080, 720]) {
      const L = longSide(res, r), w = (r.w >= r.h ? L : res) & ~1, h = (r.w >= r.h ? res : L) & ~1;
      const c = await pickVideoCodec(w, h, 30, 8e6); if (!c) continue;
      out.mp4 = true; out.maxRes = Math.max(out.maxRes, res); out.codec = out.codec || c.name;
      out.fps60[res] = !!(await pickVideoCodec(w, h, 60, bitrateFor(w, h, 60, 0.16)));
    }
    out.audio = await pickAudioCodec(); return out;
  }

  /* ---------- pitch-preserving time stretch (WSOLA): returns a buffer `speed` times faster/slower with the same pitch ---------- */
  function stretchBuf(oc, buf, speed) {
    const n = buf.length, N = 1024, Hs = 256, Ha = Hs * speed, tol = 256, L = 256, m = Math.ceil(n / speed), nch = buf.numberOfChannels;
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const x = []; for (let c = 0; c < nch; c++) x.push(buf.getChannelData(c)); const out = x.map(() => new Float32Array(m + N)), norm = new Float32Array(m + N);
    let prev = 0;
    for (let k = 0; k * Hs < m; k++) {
      const op = k * Hs, tg = Math.round(k * Ha); let best = Math.min(Math.max(0, tg), Math.max(0, n - N));
      if (k > 0) {
        const ref = prev + Hs; let bs = -Infinity;
        if (ref + L < n) for (let d = -tol; d <= tol; d += 2) {
          const cand = tg + d; if (cand < 0 || cand + L >= n) continue; let sc = 0; const x0 = x[0];
          for (let i = 0; i < L; i += 2) sc += x0[ref + i] * x0[cand + i];
          if (sc > bs) { bs = sc; best = cand; }
        }
      }
      for (let i = 0; i < N; i++) { const si = best + i; if (si >= n) break; const w = win[i]; for (let c = 0; c < nch; c++) out[c][op + i] += w * x[c][si]; norm[op + i] += w; }
      prev = best;
    }
    const rb = oc.createBuffer(nch, m, buf.sampleRate);
    for (let c = 0; c < nch; c++) { const o = rb.getChannelData(c); for (let i = 0; i < m; i++) o[i] = norm[i] > 1e-3 ? out[c][i] / norm[i] : 0; }
    return rb;
  }

  /* ---------- offline audio mix ---------- */
  async function mixAudio(eng, dur, onProgress) {
    const p = eng.p, SR = 48000, frames = Math.max(1, Math.ceil(dur * SR)), oc = new OfflineAudioContext(2, frames, SR), STEP = 0.02, n = Math.ceil(dur / STEP) + 1;
    const clips = []; p.tracks.forEach((tr) => { if (tr.hidden) return; tr.clips.forEach((c) => { if (c.type === 'video' || c.type === 'audio') clips.push(c); }); });
    if (!clips.length) return null;
    const ML = root.GenesisAudio && root.GenesisAudio.master ? root.GenesisAudio.master(oc) : null; if (ML) ML.connect(oc.destination); /* master safety limiter */
    /* per-clip transition crossfade multipliers on the same 20 ms grid */
    const mult = {}; clips.forEach((c) => { mult[c.id] = null; });
    for (let i = 0; i < n; i++) { const pl = M.plan(p, Math.min(dur - 1e-4, i * STEP)); pl.forEach((it) => { if (it.a) { [[it.a, 1 - it.p], [it.b, it.p]].forEach(([c, v]) => { if (mult[c.id] === undefined) return; (mult[c.id] = mult[c.id] || new Float32Array(n).fill(1))[i] = v; }); } }); }
    const bufs = new Map(); let any = false, done = 0; try { await eng._gateInit(oc); } catch (_) { /* no gate */ }
    for (const c of clips) {
      /* Project metadata is authoritative for Audius assets. A stream may have failed
         to resolve while reopening, so do not require eng.assets[id].url to exist. */
      const a = eng.assets[c.assetId] || p.assets && p.assets[c.assetId];
      if (!a) continue;
      const isAudius = !!a.audius;
      if (!isAudius && !a.url) continue;
      if (!bufs.has(c.assetId)) {
        try {
          /* Resolve Audius immediately before export: stream URLs may be short-lived.
             Decode only in memory for this render; never persist catalogue audio. */
          let sourceUrl = a.url;
          if (isAudius) {
            if (!root.EdAudius) throw new Error('Audius integration is not loaded.');
            /* Re-check current catalogue access and licence at export time; project
               metadata can outlive a creator's availability or licence changes. */
            const latest = await root.EdAudius.getTrack(a.audius.trackId);
            if (!latest) throw new Error('Audius no longer returns this track.');
            const rights = root.EdAudius.eligibility(latest.raw || latest);
            if (!rights.allowed) throw new Error(rights.reason || 'This track is not cleared for video export.');
            sourceUrl = await root.EdAudius.getStreamUrl(a.audius.trackId, { preview: false });
          }
          const response = await fetch(sourceUrl, { mode: 'cors', credentials: 'omit' });
          if (!response.ok) throw new Error('Audio stream request failed (' + response.status + ').');
          const ab = await response.arrayBuffer();
          bufs.set(c.assetId, await oc.decodeAudioData(ab));
        } catch (e) {
          if (isAudius) throw new Error('Could not load the Audius stream for “' + (a.audius.title || 'this track') + '”: ' + (e && e.message ? e.message : 'network or audio decoding failed'));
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
      let fixed = false; /* constant speed: stretch without changing pitch, then play at 1x */
      if (!M.hasCurve(c) && c.speed && Math.abs(c.speed - 1) > 0.01 && c.speed >= 0.25 && c.speed <= 4) {
        const sk = (c.rev && c.type === 'video' ? c.assetId + ':r' : c.assetId) + ':s' + c.speed; if (!bufs.has(sk)) bufs.set(sk, stretchBuf(oc, buf, c.speed));
        buf = bufs.get(sk); off /= c.speed; fixed = true;
      }
      const src = oc.createBufferSource(); src.buffer = buf; const g = oc.createGain(); { const ec = eng._eqChain(oc, src, g); eng._eqApply(ec, c); } g.connect(ML || oc.destination);
      const steps = Math.max(2, Math.ceil(c.dur / STEP) + 1), rate = new Float32Array(steps), gain = new Float32Array(steps);
      for (let k = 0; k < steps; k++) { const lt = Math.min(c.dur, k * STEP), t = c.start + lt, gi = Math.min(n - 1, Math.round(t / STEP)); rate[k] = clamp(M.rateAt(c, lt), 0.0625, 16); gain[k] = eng._gain(c, t) * (mult[c.id] ? mult[c.id][gi] : 1); }
      src.playbackRate.setValueAtTime(rate[0], 0); if (fixed) src.playbackRate.value = 1; else if (M.hasCurve(c)) src.playbackRate.setValueCurveAtTime(rate, c.start, c.dur); else src.playbackRate.value = c.speed;
      g.gain.setValueCurveAtTime(gain, c.start, Math.max(STEP * 2, c.dur));
      src.start(c.start, off); src.stop(c.start + c.dur); any = true;
    }
    return any ? normalise(await oc.startRendering()) : null;
  }

  /* Loudness normalisation on export (spec P1): bring the mix to -16 LUFS, at most +9 dB up, never past -0.2 dBFS. Quiet-only mixes are raised, loud ones lowered. */
  const TARGET_LUFS = -16;
  function normalise(buf) {
    try {
      const L = root.GenesisLoudness; if (!L || !buf) return buf;
      const ch = []; for (let i = 0; i < buf.numberOfChannels; i++) ch.push(buf.getChannelData(i));
      const r = L.measure(ch, buf.sampleRate), lufs = typeof r === 'number' ? r : r && (r.lufs != null ? r.lufs : r.integrated);
      if (!isFinite(lufs)) return buf;
      let peak = 0; ch.forEach((d) => { for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; } });
      let g = Math.pow(10, Math.min(9, TARGET_LUFS - lufs) / 20); if (peak > 0) g = Math.min(g, 0.977 / peak);
      if (Math.abs(g - 1) > 0.01) ch.forEach((d) => { for (let i = 0; i < d.length; i++) d[i] *= g; });
      buf.normalisedFrom = lufs; buf.normalisedGainDb = 20 * Math.log10(g);
    } catch (_) { /* keep the mix as is */ }
    return buf;
  }


  /* ---------- export-quality cutout (W3): one full matte per exported frame ---------- */
  /* Opens a MatteBake per cutout asset and installs eng.exportMatte(clip, source) -> alpha canvas. Returns { close(), count }.
     Throws (never swaps in another model) when the engine cannot run; stills are matted once and reused. */
  async function openCutouts(eng, onStatus) {
    const B = root.VS && root.VS.MatteBake, clips = []; eng.p.tracks.forEach((tr) => { if (!tr.hidden) tr.clips.forEach((c) => { if (c.cutout && c.cutout.on && (c.type === 'video' || c.type === 'image')) clips.push(c); }); });
    if (!clips.length) return { close() { /* nothing */ }, count: 0 };
    if (!B) throw new Error('The high-quality cutout engine is not loaded in this build.');
    const tier = B.qualityPlan('auto', B.deviceTier()).export, open = new Map(), stills = new Map();
    const dims = (s) => ({ width: s.videoWidth || s.naturalWidth || s.width, height: s.videoHeight || s.naturalHeight || s.height });
    eng.exportMatte = (c, s) => {
      if (!s) return null; const o = open.get(c.assetId); if (!o) return null;
      if (c.type === 'image') { if (!stills.has(c.assetId)) { const m = o.matte(s), cv = root.document.createElement('canvas'); cv.width = m.width; cv.height = m.height; cv.getContext('2d').drawImage(m, 0, 0); stills.set(c.assetId, cv); } return stills.get(c.assetId); }
      return o.matte(s);
    };
    try {
      for (const c of clips) {
        if (open.has(c.assetId)) continue; const s = eng._src(c, c.start); const d = s ? dims(s) : null;
        if (!d || !d.width) throw new Error('Cannot read the size of a clip with a cutout.');
        if (onStatus) onStatus('Loading the cutout model…');
        open.set(c.assetId, await B.open({ width: d.width, height: d.height, tier }));
      }
    } catch (e) { eng.exportMatte = null; open.forEach((o) => o.dispose()); throw e; }
    return { count: clips.length, tier, close() { eng.exportMatte = null; open.forEach((o) => { try { o.dispose(); } catch (_) { /* ignore */ } }); open.clear(); stills.clear(); } };
  }

  /* ---------- resumable export ----------
     The video is encoded in 2-second segments that each start on a key frame. After every segment its encoded chunks are saved in IndexedDB,
     so a cancel, a crash or a closed tab loses at most 2 seconds. Resuming replays the saved chunks into a fresh muxer and carries on
     from the next frame; audio is mixed again at the end (it is quick and deterministic). */
  const fnv = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); };
  /* identity of "what would be rendered": the edit, the imported LUTs and the canvas */
  const projSig = (p) => fnv(M.snap(p) + '|' + JSON.stringify(p.luts || {}) + '|' + (p.fps || 30));
  const jobIdOf = (p) => 'job_' + p.id;
  const segFramesOf = (fps) => Math.max(1, Math.round(fps * 2));
  /* the unfinished export of this project, if it still matches the edit */
  async function pendingJob(p) {
    const St = root.EdStore; if (!St || !St.getJob) return null; let j = null; try { j = await St.getJob(jobIdOf(p)); } catch (_) { j = null; }
    if (!j) return null; return { job: j, valid: j.sig === projSig(p), pct: Math.min(1, j.nextFrame / Math.max(1, j.total)) };
  }
  const discardJob = (p) => (root.EdStore && root.EdStore.delJob ? root.EdStore.delJob(jobIdOf(p)).catch(() => undefined) : Promise.resolve());
  const abCopy = (b) => { if (!b) return null; const u = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength); return u.slice().buffer; };
  const cfgCopy = (c) => (c ? { codec: c.codec, codedWidth: c.codedWidth, codedHeight: c.codedHeight, description: abCopy(c.description), colorSpace: c.colorSpace ? { primaries: c.colorSpace.primaries, transfer: c.colorSpace.transfer, matrix: c.colorSpace.matrix, fullRange: c.colorSpace.fullRange } : undefined } : undefined);

  /* o: { long, fps, bitrate, onProgress(0..1), resume: job, persist: false to skip saving, cancel(keep) is assigned } -> Blob (video/mp4) or null when cancelled.
     cancel(true) keeps the saved segments so the export can be resumed; cancel(false) (default) discards them. */
  async function exportMp4(eng, o) {
    if (!root.Mp4Muxer || !root.VideoEncoder) throw new Error('This browser cannot encode MP4.');
    const St = root.EdStore, p = eng.p, jid = jobIdOf(p); let persist = o.persist !== false && !!(St && St.putJob);
    eng.pause(); const prevLong = eng.long, dur = M.duration(p), job0 = o.resume || null;
    const fps = job0 ? job0.fps : (o.fps || 30), total = Math.max(1, Math.round(dur * fps)), SEG = segFramesOf(fps);
    eng.setSize(job0 ? job0.long : o.long); const w = eng.w, h = eng.h, bitrate = job0 ? job0.bitrate : (o.bitrate || bitrateFor(w, h, fps, 0.16));
    let vc = await pickVideoCodec(w, h, fps, bitrate); if (!vc) throw new Error('This device cannot encode ' + w + '×' + h + (fps > 30 ? ' at ' + fps + ' fps' : '') + ' video. Try a lower resolution or frame rate.');
    if (job0 && (job0.codec.codec !== vc.codec || job0.w !== w || job0.h !== h || job0.total !== total)) { await discardJob(p); throw new Error('This export cannot be resumed (the device settings changed). Start it again.'); }
    const ac = await pickAudioCodec();
    let cancelled = false, keep = false; o.cancel = (k) => { cancelled = true; keep = !!k; };
    const prog = (v) => o.onProgress && o.onProgress(clamp(v, 0, 1));
    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({ target, fastStart: 'in-memory', video: { codec: vc.name, width: w, height: h, frameRate: fps }, audio: ac ? { codec: ac.name, numberOfChannels: 2, sampleRate: 48000 } : undefined });
    let job = job0 ? Object.assign({}, job0) : { id: jid, pid: p.id, name: p.name, sig: projSig(p), long: eng.long, fps, bitrate, w, h, total, codec: vc, nextFrame: 0, segs: 0, meta: null, created: Date.now() };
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
    try {
      /* audio is mixed up front (offline, quick) and encoded after the frames, so a cancel wastes little */
      cut = await openCutouts(eng, o.onStatus);
      const hasAudiusAudio = p.tracks.some((tr) => !tr.hidden && (tr.clips || []).some((c) => c.type === 'audio' && p.assets[c.assetId] && p.assets[c.assetId].audius));
      if (hasAudiusAudio && !ac) throw new Error('This device cannot encode MP4 audio. Use a browser with AAC or Opus AudioEncoder support.');
      let mix = null;
      try { mix = ac ? await mixAudio(eng, dur, (v) => prog(v * 0.05)) : null; }
      catch (e) {
        if (hasAudiusAudio) throw new Error('Audius music could not be included in this MP4 export: ' + (e && e.message ? e.message : 'audio decoding failed'));
        mix = null;
      }
      if (hasAudiusAudio && !mix) throw new Error('Audius music was not decoded. Export stopped rather than silently producing a video without its music.');
      for (let i = start; i < total && !cancelled; i++) {
        if (encErr) throw new Error('Video encoder failed: ' + (encErr.message || encErr));
        const t = Math.min(dur - 1e-3, i / fps); await eng.renderAt(t);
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
    } finally { try { if (cut) cut.close(); } catch (_) { /* ignore */ } try { if (venc.state !== 'closed') venc.close(); } catch (_) { /* ignore */ } eng.setSize(prevLong); await eng.renderAt(0); }
  }

  root.EdExport = { PRESETS, longSide, bitrateFor, avcCodec, capabilities, exportMp4, mixAudio, stretchBuf, pickVideoCodec, openCutouts, projSig, pendingJob, discardJob, segFramesOf, fnv };
  if (typeof module !== 'undefined') module.exports = root.EdExport;
})(typeof window !== 'undefined' ? window : globalThis);
