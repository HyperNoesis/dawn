/** Read-only questions about a v4 project that the timeline UI and the commands share. Pure. */
import { tracksOf, itemEnd, findItem } from './ops.js';
import { ticksPerFrame } from '../time/ticks.js';

const minFrame = (p) => Math.max(1, Math.round(ticksPerFrame(p.fps)));

/** An item that is switched off (F125) is skipped by preview, audio and export. */
export const isActive = (item) => !item.disabled;

/** Sorted, unique times where an item starts or ends (F120). `tracks`: optionally limit to these track ids. */
export function cutPoints(p, tracks = null) {
  const set = new Set();
  tracksOf(p).forEach((t) => { if (tracks && !tracks.includes(t.id)) return; t.items.forEach((i) => { set.add(i.start); set.add(itemEnd(i)); }); });
  return [...set].sort((a, b) => a - b);
}
export const prevCut = (p, t, tracks) => { const c = cutPoints(p, tracks).filter((x) => x < t); return c.length ? c[c.length - 1] : 0; };
export const nextCut = (p, t, tracks) => { const c = cutPoints(p, tracks); return c.find((x) => x > t) ?? (c.length ? c[c.length - 1] : 0); };

/** Add every clip that is grouped or linked with the given ones (F101, F102). Result keeps the first ids first. */
export function expandSelection(p, ids) {
  const out = [], seen = new Set();
  const all = tracksOf(p).flatMap((t) => t.items);
  const add = (id) => { if (!seen.has(id)) { seen.add(id); out.push(id); } };
  ids.forEach(add);
  for (let grew = true; grew;) {
    grew = false;
    const groups = new Set(), links = new Set();
    all.forEach((i) => { if (seen.has(i.id)) { if (i.groupId) groups.add(i.groupId); if (i.linkId) links.add(i.linkId); } });
    all.forEach((i) => { if (!seen.has(i.id) && ((i.groupId && groups.has(i.groupId)) || (i.linkId && links.has(i.linkId)))) { add(i.id); grew = true; } });
  }
  return out;
}

/** Marquee select (F099). Rectangle in time (ticks) and track rows (indexes, inclusive). Locked tracks are skipped. */
export function itemsInRect(p, { t0, t1, track0, track1 }) {
  const [a, b] = t0 <= t1 ? [t0, t1] : [t1, t0], [r0, r1] = track0 <= track1 ? [track0, track1] : [track1, track0];
  const ids = [];
  tracksOf(p).forEach((t, ti) => { if (ti < r0 || ti > r1 || t.flags.lock) return; t.items.forEach((i) => { if (i.start < b && itemEnd(i) > a) ids.push(i.id); }); });
  return ids;
}

/** Is this track heard? Solo wins over mute: while any track is soloed only soloed tracks play (F094, F095). */
export function trackAudible(p, track) {
  const any = tracksOf(p).some((t) => t.flags.solo);
  return !track.flags.mute && (!any || !!track.flags.solo);
}
/** Is this item heard? Combines track mute and solo, a disabled clip and a muted clip. */
export function itemAudible(p, itemId) {
  const f = findItem(p, itemId);
  return !!f && trackAudible(p, f.track) && isActive(f.item) && !f.item.audio.muted && f.item.audio.gain > 0;
}

/** Items that a "split all tracks" at `at` would cut, as [{ itemId, newId }]. Locked tracks and clips with a speed curve are left alone. */
export function planSplitAll(p, at, makeId) {
  const min = minFrame(p), out = [];
  tracksOf(p).forEach((t) => {
    if (t.flags.lock) return;
    t.items.forEach((i) => {
      if (at - i.start < min || itemEnd(i) - at < min || (i.source && i.source.timeMap && i.source.timeMap.curve)) return;
      out.push({ itemId: i.id, newId: makeId(i.id, out.length) });
    });
  });
  return out;
}

/** In/out range (F118). With none set, the whole project. */
export function rangeOf(p, duration) {
  const r = p.range || {};
  const inT = Number.isInteger(r.in) ? r.in : 0, out = Number.isInteger(r.out) ? r.out : duration;
  return { in: inT, out, active: Number.isInteger(r.in) || Number.isInteger(r.out) };
}
