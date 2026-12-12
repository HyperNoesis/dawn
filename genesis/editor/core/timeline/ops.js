/** Read-only helpers over a v4 project. Pure. */
export const sequenceOf = (p, id = 'main') => p.sequences[id];
export const tracksOf = (p, seq = 'main') => p.sequences[seq].tracks;
export function findItem(p, itemId, seq = 'main') {
  const tracks = tracksOf(p, seq);
  for (let ti = 0; ti < tracks.length; ti++) { const ii = tracks[ti].items.findIndex((i) => i.id === itemId); if (ii >= 0) return { track: tracks[ti], trackIndex: ti, item: tracks[ti].items[ii], index: ii }; }
  return null;
}
export const findTrack = (p, trackId, seq = 'main') => tracksOf(p, seq).find((t) => t.id === trackId) || null;
export const itemEnd = (it) => it.start + it.duration;
export const overlapsRange = (track, start, duration, ignoreId) => track.items.some((i) => i.id !== ignoreId && i.start < start + duration && i.start + i.duration > start);
export function projectDuration(p, seq = 'main') { let d = 0; tracksOf(p, seq).forEach((t) => t.items.forEach((i) => { d = Math.max(d, itemEnd(i)); })); return d; }
/** Source ticks consumed per timeline tick for an item with a constant speed. */
export const speedOf = (item) => item.source.timeMap.speed;
export const isMedia = (item) => item.type === 'video' || item.type === 'audio';
