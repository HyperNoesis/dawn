// @ts-check
/* Normalise whatever a demuxer reports into the v4 asset record, and decide what ingest must derive. Pure. (Steps 0.4 / 0.7) */
import { buildFrameTable } from '../../core/time/vfr.js';
import { toFps, secToTicks } from '../../core/time/ticks.js';

/** @param {{kind?:string, name?:string, hash?:string, duration?:number, width?:number, height?:number, rotation?:number, codec?:string, pts?:number[], hasAudio?:boolean, colour?:{primaries?:string, transfer?:string}}} p  duration in seconds, pts in ticks */
export function assetFromProbe(p) {
  const rot = ((p.rotation || 0) % 360 + 360) % 360, swap = rot === 90 || rot === 270;
  const tbl = p.pts && p.pts.length > 2 ? buildFrameTable(p.pts) : null;
  const hdr = !!(p.colour && /^(pq|smpte2084|hlg|arib-std-b67)$/i.test(p.colour.transfer || ''));
  return { kind: p.kind || 'video', hash: p.hash || null, name: p.name || '', duration: secToTicks(p.duration || 0),
    w: swap ? p.height || 0 : p.width || 0, h: swap ? p.width || 0 : p.height || 0, fps: tbl ? toFps(tbl.isVfr ? tbl.avgFps : tbl.nominalFps) : null,
    audio: p.hasAudio ?? null, proxy: null, words: null, legacy: {},
    media: { codec: p.codec || null, rotation: rot, vfr: !!(tbl && tbl.isVfr), hdr, frames: tbl ? tbl.count : null } };
}

/** Which decoder backend to use for an asset (Part 5 section 6: WebCodecs first, <video> fallback). */
export function chooseBackend(caps, asset) {
  const m = asset.media || {};
  if (!caps.videoDecoder) return { backend: 'video-element', reason: 'WebCodecs is not available in this browser' };
  if (caps.codecSupported && caps.codecSupported[m.codec] === false) {
    const hevc = /^(hvc1|hev1|h265)/i.test(m.codec || '');
    return { backend: 'video-element', reason: hevc ? 'This device cannot decode HEVC in the editor; a server transcode can be offered' : 'Codec not supported by WebCodecs here', offerTranscode: hevc };
  }
  return { backend: 'webcodecs', reason: '' };
}

/** What ingest must derive for an asset. Everything here is disposable and resumable. */
export function ingestPlan(asset, opt = {}) {
  const long = asset.kind === 'video', big = (asset.w || 0) * (asset.h || 0) > (opt.proxyAbove || 1280 * 720);
  const m = asset.media || {};
  return { thumbnails: asset.kind !== 'audio', peaks: asset.audio !== false && asset.kind !== 'image', proxy: long && (big || m.vfr || m.hdr), proxyHeight: 720, proxyKeyframeEverySeconds: 1,
    why: { proxy: long && (big ? 'larger than 720p' : m.vfr ? 'variable frame rate' : m.hdr ? 'HDR' : '') } };
}
