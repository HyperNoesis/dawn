// Pure helpers for the phone shell (Node-tested).
import { toV4, secToTicks, trimBounds, timelineCommands, CommandError } from '../core/index.js';
export const itemAt = (items, t) => items.find(i => !i.disabled && t >= i.start && t < i.start + i.duration) || null;
export const sourceSec = (item, t, ticksPerSec = 240000) => (item.source.in + (t - item.start) * item.source.timeMap.speed) / ticksPerSec;
export function projectFromClips(files) {
  let at = 0;
  const assets = {}, clips = files.map((f, n) => {
    const id = 'a' + n, start = at; at += f.dur; assets[id] = { id, kind: 'video', dur: f.dur, w: f.w, h: f.h, name: f.name };
    return { id: 'c' + n, type: 'video', assetId: id, start, dur: f.dur, in: 0, speed: 1, vol: 1, fadeIn: 0, fadeOut: 0, muted: false, tf: { x: 0, y: 0, s: 1, r: 0, o: 1 }, kf: {} };
  });
  return toV4({ v: 2, id: 'shell', name: 'Untitled', ratio: '9:16', fps: 30, assets, tracks: [{ id: 'main', kind: 'main', clips }] });
}

// Main-track commands with the magnet on: clips always sit end to end.
const OFF = 1e12;
const pack = items => items.reduce((at, i) => { i.start = at; return at + i.duration; }, 0);
const magnet = p => p.sequences.main.tracks[0].flags.magnet !== false;   // F066: on unless turned off
export const shellCommands = {
  'main.append'(p, cmd) {
    const items = p.sequences.main.tracks[0].items;
    Object.assign(p.assets, cmd.assets);
    const end = items.reduce((m, i) => Math.max(m, i.start + i.duration), 0), add = structuredClone(cmd.items);
    if (magnet(p)) { items.push(...add); pack(items); } else { let at = end; add.forEach(i => { i.start = at; at += i.duration; }); items.push(...add); }   // magnet off: new clips go after the last one
    return 'Import clips';
  },
  // { itemId, to } new position in the clip order.
  'main.move'(p, cmd) {
    if (!magnet(p)) throw new CommandError('MAGNET_OFF', 'Turn the magnet on to reorder clips, or drag the clip freely.');
    const items = p.sequences.main.tracks[0].items, from = items.findIndex(i => i.id === cmd.itemId);
    const to = Math.max(0, Math.min(items.length - 1, cmd.to));
    if (from < 0 || from === to) return 'Move clip';
    items.splice(to, 0, ...items.splice(from, 1).map(i => JSON.parse(JSON.stringify(i)))); pack(items); return 'Move clip';
  },
  // { itemId, edge, delta } in ticks; clamped to what the source allows.
  'main.trim'(p, cmd) {
    const items = p.sequences.main.tracks[0].items, n = items.findIndex(i => i.id === cmd.itemId), item = items[n];
    if (!magnet(p)) {                                              // free trim: the neighbours stay where they are
      const b = trimBounds(p, cmd.itemId), start = cmd.edge === 'start';
      const to = Math.round(Math.min(start ? b.maxStart : b.maxEnd, Math.max(start ? b.minStart : b.minEnd, (start ? item.start : item.start + item.duration) + cmd.delta)));
      timelineCommands['clip.trim'](p, { itemId: cmd.itemId, edge: cmd.edge, to }); return 'Trim clip';
    }
    items.slice(cmd.edge === 'start' ? n : n + 1).forEach(i => { i.start += OFF; });
    const b = trimBounds(p, cmd.itemId), start = cmd.edge === 'start';
    const to = Math.round(Math.min(start ? b.maxStart : b.maxEnd, Math.max(start ? b.minStart : b.minEnd, (start ? item.start : item.start + item.duration) + cmd.delta)));
    timelineCommands['clip.trim'](p, { itemId: cmd.itemId, edge: cmd.edge, to }); pack(items); return 'Trim clip';
  },
};
export function appendCommand(files, stamp) {
  const p = projectFromClips(files), assets = {};
  const items = p.sequences.main.tracks[0].items.map((i, n) => {
    const id = `${stamp}-${n}`; assets[id] = { ...p.assets[i.source.assetId], id };
    return { ...i, id: 'c' + id, source: { ...i.source, assetId: id } };
  });
  return { type: 'main.append', items, assets };
}
