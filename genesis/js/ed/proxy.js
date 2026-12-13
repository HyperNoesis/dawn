/* Genesis Editor Pro: proxy media. Clips larger than 1080p are re-encoded in the background to a light 720p-class MP4 that the preview plays,
   so scrubbing stays smooth on phones. Export always uses the original file. Needs WebCodecs + requestVideoFrameCallback; otherwise it does nothing. */
(function (root) {
  'use strict';
  const PROXY_LONG = 1280, THRESH = 1920;
  const needs = (info) => !!info && info.kind === 'video' && Math.max(info.w || 0, info.h || 0) > THRESH;
  const supported = () => !!(root.VideoEncoder && root.Mp4Muxer && root.HTMLVideoElement && 'requestVideoFrameCallback' in root.HTMLVideoElement.prototype);
  async function pick(w, h, bitrate) {
    for (const [name, codec] of [['avc', 'avc1.4d0028'], ['vp9', 'vp09.00.40.08']]) { try { const r = await VideoEncoder.isConfigSupported({ codec, width: w, height: h, bitrate, framerate: 30 }); if (r && r.supported) return { name, codec }; } catch (_) { /* next */ } }
    return null;
  }
  async function pickAudio() {
    if (!root.AudioEncoder) return null;
    for (const [name, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']]) { try { const r = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }); if (r && r.supported) return { name, codec }; } catch (_) { /* next */ } }
    return null;
  }
  /* -> Blob (video/mp4), or null when unsupported / failed / cancelled. ctl.cancel() stops it. */
  async function make(blob, info, onProgress, ctl) {
    if (!supported() || !needs(info)) return null;
    ctl = ctl || {}; let cancelled = false; ctl.cancel = () => { cancelled = true; };
    const k = Math.min(1, ((root.EdBin && root.EdBin.proxyLong()) || PROXY_LONG) / Math.max(info.w, info.h)), w = Math.round(info.w * k) & ~1, h = Math.round(info.h * k) & ~1, bitrate = Math.round(w * h * 30 * 0.08);
    const vc = await pick(w, h, bitrate); if (!vc) return null; const ac = await pickAudio();
    let mix = null;
    if (ac) { try { const oc = new OfflineAudioContext(2, 1, 48000); mix = await oc.decodeAudioData(await blob.arrayBuffer()); } catch (_) { mix = null; } }
    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({ target, fastStart: 'in-memory', firstTimestampBehavior: 'offset', video: { codec: vc.name, width: w, height: h, frameRate: 30 }, audio: mix && ac ? { codec: ac.name, numberOfChannels: 2, sampleRate: 48000 } : undefined });
    let err = null; const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { err = e; } });
    venc.configure({ codec: vc.codec, width: w, height: h, bitrate, framerate: 30 });
    const url = URL.createObjectURL(blob), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d');
    try {
      await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('proxy: unreadable')); setTimeout(() => rej(new Error('proxy: timeout')), 20000); });
      v.playbackRate = 2; let last = -1, n = 0;
      await new Promise((res, rej) => {
        const step = (now, m) => {
          if (cancelled || err) { v.pause(); res(); return; }
          const t = Math.round(m.mediaTime * 1e6);
          if (t > last) { cx.drawImage(v, 0, 0, w, h); const f = new VideoFrame(cv, { timestamp: t, duration: 33333 }); venc.encode(f, { keyFrame: n % 60 === 0 }); f.close(); last = t; n++; }
          if (onProgress && v.duration) onProgress(Math.min(1, v.currentTime / v.duration));
          if (venc.encodeQueueSize > 8) { v.pause(); venc.ondequeue = () => { if (venc.encodeQueueSize <= 3) { venc.ondequeue = null; v.play().catch(() => {}); } }; }
          if (!v.ended) v.requestVideoFrameCallback(step);
        };
        v.onended = res; v.onerror = () => rej(new Error('proxy: playback failed'));
        v.requestVideoFrameCallback(step); v.play().catch(rej);
      });
      if (cancelled) return null;
      await venc.flush(); if (err) return null;
      if (mix && ac) {
        let aerr = null; const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { aerr = e; } });
        aenc.configure({ codec: ac.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });
        const L = mix.getChannelData(0), R = mix.numberOfChannels > 1 ? mix.getChannelData(1) : L, CH = 48000;
        for (let s = 0; s < L.length; s += CH) { const nn = Math.min(CH, L.length - s), d = new Float32Array(nn * 2); d.set(L.subarray(s, s + nn), 0); d.set(R.subarray(s, s + nn), nn); const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: nn, numberOfChannels: 2, timestamp: Math.round(s * 1e6 / 48000), data: d }); aenc.encode(ad); ad.close(); }
        await aenc.flush(); aenc.close(); if (aerr) return null;
      }
      venc.close(); muxer.finalize(); if (onProgress) onProgress(1);
      return new Blob([target.buffer], { type: 'video/mp4' });
    } catch (_) { return null; } finally { URL.revokeObjectURL(url); try { v.removeAttribute('src'); v.load(); } catch (_) { /* ignore */ } try { if (venc.state !== 'closed') venc.close(); } catch (_) { /* ignore */ } }
  }
  root.EdProxy = { needs, supported, make, THRESH };
})(typeof window !== 'undefined' ? window : globalThis);
