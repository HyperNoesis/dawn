/* Genesis Editor Pro: export. Presets + offline WebCodecs MP4 (H.264 when the device encodes it, VP9 otherwise) muxed with mp4-muxer.
   Renders frame by frame (not real time), mixes audio offline. The MediaRecorder WebM path in engine.js stays as the fallback. */
(function (root) {
  'use strict';
  const M = root.EdModel, clamp = M.clamp;
  /* Presets suit a platform; they never change the project's canvas, the dialog tells you when the ratios differ. */
  const PRESETS = [
    { id: 'tiktok', label: 'TikTok', ratio: '9:16', res: 1080, fps: 30 }, { id: 'reels', label: 'Reels', ratio: '9:16', res: 1080, fps: 30 },
    { id: 'shorts', label: 'YouTube Shorts', ratio: '9:16', res: 1080, fps: 30 }, { id: 'youtube', label: 'YouTube', ratio: '16:9', res: 1080, fps: 30 },
    { id: 'youtube4k', label: 'YouTube 4K', ratio: '16:9', res: 2160, fps: 30 }
  ];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /* short side (px) -> long side for a ratio */
  const longSide = (short, r) => Math.round(short * Math.max(r.w, r.h) / Math.min(r.w, r.h));
  /* target bitrate (bits/s) for a frame size and rate; `q` 0.1 good .. 0.26 max (bits per pixel per frame at 30 fps scale) */
  const bitrateFor = (w, h, fps, q) => Math.round(clamp(w * h * fps * (q || 0.16) * 0.55, 1.5e6, 80e6));
  function avcCodec(w, h) { const px = w * h; return px <= 921600 ? 'avc1.64001f' : px <= 2088960 ? 'avc1.640028' : px <= 4194304 ? 'avc1.640032' : 'avc1.640033'; }
  async function pickVideoCodec(w, h, fps, bitrate) {
    if (!root.VideoEncoder) return null;
    const list = [['avc', avcCodec(w, h)], ['avc', 'avc1.4d0028'], ['vp9', w * h > 2088960 ? 'vp09.00.50.08' : 'vp09.00.40.08']];
    for (const [name, codec] of list) { try { const r = await VideoEncoder.isConfigSupported({ codec, width: w, height: h, bitrate, framerate: fps }); if (r && r.supported) return { name, codec }; } catch (_) { /* try next */ } }
    return null;
  }
  async function pickAudioCodec() {
    if (!root.AudioEncoder) return null;
    for (const [name, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']]) { try { const r = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 }); if (r && r.supported) return { name, codec }; } catch (_) { /* next */ } }
    return null;
  }
  /* Which formats and sizes does this device really support? */
  async function capabilities(ratio) {
    const out = { mp4: false, codec: null, maxRes: 0, audio: null }; const r = M.ratioOf(ratio || '16:9');
    if (!root.VideoEncoder || !root.Mp4Muxer) return out;
    for (const res of [2160, 1440, 1080, 720]) { const L = longSide(res, r), w = r.w >= r.h ? L : res, h = r.w >= r.h ? res : L; const c = await pickVideoCodec(w & ~1, h & ~1, 30, 8e6); if (c) { out.mp4 = true; out.maxRes = Math.max(out.maxRes, res); out.codec = out.codec || c.name; break; } }
    out.audio = await pickAudioCodec(); return out;
  }

  /* ---------- offline audio mix ---------- */
  async function mixAudio(eng, dur, onProgress) {
    const p = eng.p, SR = 48000, frames = Math.max(1, Math.ceil(dur * SR)), oc = new OfflineAudioContext(2, frames, SR), STEP = 0.02, n = Math.ceil(dur / STEP) + 1;
    const clips = []; p.tracks.forEach((tr) => { if (tr.hidden) return; tr.clips.forEach((c) => { if ((c.type === 'video' || c.type === 'audio') && !(c.rev && c.type === 'video')) clips.push(c); }); });
    if (!clips.length) return null;
    /* per-clip transition crossfade multipliers on the same 20 ms grid */
    const mult = {}; clips.forEach((c) => { mult[c.id] = null; });
    for (let i = 0; i < n; i++) { const pl = M.plan(p, Math.min(dur - 1e-4, i * STEP)); pl.forEach((it) => { if (it.a) { [[it.a, 1 - it.p], [it.b, it.p]].forEach(([c, v]) => { if (mult[c.id] === undefined) return; (mult[c.id] = mult[c.id] || new Float32Array(n).fill(1))[i] = v; }); } }); }
    const bufs = new Map(); let any = false, done = 0;
    for (const c of clips) {
      const a = eng.assets[c.assetId]; if (!a || !a.url) continue;
      if (!bufs.has(c.assetId)) { try { const ab = await (await fetch(a.url)).arrayBuffer(); bufs.set(c.assetId, await oc.decodeAudioData(ab)); } catch (_) { bufs.set(c.assetId, null); } }
      const buf = bufs.get(c.assetId); done++; if (onProgress) onProgress(done / clips.length); if (!buf) continue;
      const src = oc.createBufferSource(); src.buffer = buf; const g = oc.createGain(); { const ec = eng._eqChain(oc, src, g); eng._eqApply(ec, c); } g.connect(oc.destination);
      const steps = Math.max(2, Math.ceil(c.dur / STEP) + 1), rate = new Float32Array(steps), gain = new Float32Array(steps);
      for (let k = 0; k < steps; k++) { const lt = Math.min(c.dur, k * STEP), t = c.start + lt, gi = Math.min(n - 1, Math.round(t / STEP)); rate[k] = clamp(M.rateAt(c, lt), 0.0625, 16); gain[k] = eng._gain(c, t) * (mult[c.id] ? mult[c.id][gi] : 1); }
      src.playbackRate.setValueAtTime(rate[0], 0); if (M.hasCurve(c)) src.playbackRate.setValueCurveAtTime(rate, c.start, c.dur); else src.playbackRate.value = c.speed;
      g.gain.setValueCurveAtTime(gain, c.start, Math.max(STEP * 2, c.dur));
      src.start(c.start, Math.max(0, c.in)); src.stop(c.start + c.dur); any = true;
    }
    return any ? oc.startRendering() : null;
  }

  /* o: { long, fps, bitrate, onProgress(0..1), cancel() is assigned } -> Blob (video/mp4) or null when cancelled */
  async function exportMp4(eng, o) {
    if (!root.Mp4Muxer || !root.VideoEncoder) throw new Error('This browser cannot encode MP4.');
    eng.pause(); const prevLong = eng.long, dur = M.duration(eng.p), fps = o.fps || 30, total = Math.max(1, Math.round(dur * fps));
    eng.setSize(o.long); const w = eng.w, h = eng.h, bitrate = o.bitrate || bitrateFor(w, h, fps, 0.16);
    const vc = await pickVideoCodec(w, h, fps, bitrate); if (!vc) throw new Error('This device cannot encode ' + w + '×' + h + ' video. Try a lower resolution.');
    const ac = await pickAudioCodec();
    let cancelled = false; o.cancel = () => { cancelled = true; };
    const prog = (v) => o.onProgress && o.onProgress(clamp(v, 0, 1));
    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({ target, fastStart: 'in-memory', video: { codec: vc.name, width: w, height: h, frameRate: fps }, audio: ac ? { codec: ac.name, numberOfChannels: 2, sampleRate: 48000 } : undefined });
    let encErr = null;
    const venc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { encErr = e; } });
    venc.configure({ codec: vc.codec, width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality' });
    try {
      /* audio first (offline, quick), encoded after the frames so a cancel wastes little */
      let mix = null; try { mix = ac ? await mixAudio(eng, dur, (v) => prog(v * 0.05)) : null; } catch (_) { mix = null; }
      for (let i = 0; i < total && !cancelled; i++) {
        if (encErr) throw new Error('Video encoder failed: ' + (encErr.message || encErr));
        const t = Math.min(dur - 1e-3, i / fps); await eng.renderAt(t);
        const frame = new VideoFrame(eng.cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        venc.encode(frame, { keyFrame: i % (fps * 2) === 0 }); frame.close();
        while (venc.encodeQueueSize > 6) await sleep(4);
        if (i % 4 === 0) { prog(0.05 + 0.9 * i / total); await sleep(0); }
      }
      if (cancelled) { try { venc.close(); } catch (_) { /* closed */ } return null; }
      await venc.flush(); if (encErr) throw new Error('Video encoder failed: ' + (encErr.message || encErr));
      if (mix && ac) {
        let aerr = null; const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { aerr = e; } });
        aenc.configure({ codec: ac.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 });
        const L = mix.getChannelData(0), R = mix.numberOfChannels > 1 ? mix.getChannelData(1) : L, CH = 48000;
        for (let s = 0; s < L.length; s += CH) { const nn = Math.min(CH, L.length - s), d = new Float32Array(nn * 2); d.set(L.subarray(s, s + nn), 0); d.set(R.subarray(s, s + nn), nn); const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: nn, numberOfChannels: 2, timestamp: Math.round(s * 1e6 / 48000), data: d }); aenc.encode(ad); ad.close(); }
        await aenc.flush(); aenc.close(); if (aerr) throw new Error('Audio encoder failed: ' + (aerr.message || aerr));
      }
      venc.close(); muxer.finalize(); prog(1);
      return new Blob([target.buffer], { type: 'video/mp4' });
    } finally { try { if (venc.state !== 'closed') venc.close(); } catch (_) { /* ignore */ } eng.setSize(prevLong); await eng.renderAt(0); }
  }

  root.EdExport = { PRESETS, longSide, bitrateFor, avcCodec, capabilities, exportMp4, mixAudio, pickVideoCodec };
  if (typeof module !== 'undefined') module.exports = root.EdExport;
})(typeof window !== 'undefined' ? window : globalThis);
