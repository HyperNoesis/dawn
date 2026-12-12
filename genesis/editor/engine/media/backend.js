// @ts-check
/* Pick the decode backend with an honest reason. caps comes from probeCaps() in a browser; tests pass plain objects. */
export function probeCaps(g = globalThis) {
  return { webcodecs: typeof g.VideoDecoder === 'function' && typeof g.EncodedVideoChunk === 'function', videoElement: typeof g.document !== 'undefined', offscreenCanvas: typeof g.OffscreenCanvas === 'function' };
}
export function chooseBackend(caps, codec) {
  if (caps.webcodecs && codec && codec.supported) return { backend: 'webcodecs', exact: true, reason: '' };
  if (caps.webcodecs && codec && codec.supported === false) {
    const hevc = /^(hev1|hvc1|hevc)/i.test(codec.codec || '');
    return caps.videoElement ? { backend: 'video-element', exact: false, reason: hevc ? 'This device cannot decode HEVC in the editor. Seeking may be off by a frame; a server transcode is available.' : 'This codec is not supported by the fast decoder; using the compatible player.' } : { backend: 'none', exact: false, reason: 'No way to decode this file on this device.' };
  }
  return caps.videoElement ? { backend: 'video-element', exact: false, reason: 'Frame-exact decoding is not available in this browser; using the compatible player.' } : { backend: 'none', exact: false, reason: 'No video decoding available.' };
}
