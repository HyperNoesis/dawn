// Pure helpers for the phone shell (Node-tested).
import { toV4, secToTicks } from '../core/index.js';
export const itemAt = (items, t) => items.find(i => t >= i.start && t < i.start + i.duration) || null;
export const sourceSec = (item, t, ticksPerSec = 240000) => (item.source.in + (t - item.start) * item.source.timeMap.speed) / ticksPerSec;
export function projectFromClips(files) {
  let at = 0;
  const assets = {}, clips = files.map((f, n) => {
    const id = 'a' + n, start = at; at += f.dur; assets[id] = { id, kind: 'video', dur: f.dur, w: f.w, h: f.h, name: f.name };
    return { id: 'c' + n, type: 'video', assetId: id, start, dur: f.dur, in: 0, speed: 1, vol: 1, fadeIn: 0, fadeOut: 0, muted: false, tf: { x: 0, y: 0, s: 1, r: 0, o: 1 }, kf: {} };
  });
  return toV4({ v: 2, id: 'shell', name: 'Untitled', ratio: '9:16', fps: 30, assets, tracks: [{ id: 'main', kind: 'main', clips }] });
}
