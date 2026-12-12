/**
 * Step 1.6 commands: track flags, split-many, group, link, move-many, paste, disable, replace, range.
 * Same rules as timeline.js: whole ticks, deterministic (ids come in the command), CommandError to reject.
 */
import { splitItem, need, fail, clone, KINDS_FOR, minDuration } from './timeline.js';
import { findItem, findTrack, tracksOf, itemEnd, overlapsRange, isMedia, projectDuration } from '../timeline/ops.js';

const isTicks = (n) => Number.isInteger(n);
const FLAGS = { mute: ['Mute track', 'Unmute track'], solo: ['Solo track', 'Unsolo track'], hide: ['Hide track', 'Show track'], lock: ['Lock track', 'Unlock track'], magnet: ['Magnet on', 'Magnet off'] };
const idList = (cmd) => { const ids = cmd.itemIds; if (!Array.isArray(ids) || !ids.length || ids.some((i) => typeof i !== 'string')) fail('BAD_ARGS', 'itemIds must be a list of ids'); return ids; };
const magnetOn = (t) => t.kind === 'main' && t.flags.magnet !== false;
const packTrack = (items) => items.reduce((at, i) => { i.start = at; return at + i.duration; }, 0);

/** Copy items to a clipboard payload (F087). Positions are stored relative to the earliest item. Pure; the UI holds the payload. */
export function copyItems(p, ids) {
  const found = ids.map((id) => findItem(p, id)).filter(Boolean);
  if (!found.length) return null;
  const base = Math.min(...found.map((f) => f.item.start));
  return { v: 1, items: found.map((f) => ({ trackId: f.track.id, kind: f.track.kind, rel: f.item.start - base, item: clone(f.item) })) };
}
/** Cut = copy then delete as one undo step. `ripple` closes the gap. Returns the payload (or null if nothing was cut). */
export function cutItems(bus, ids, opts = {}) {
  const payload = copyItems(bus.state, ids); if (!payload) return null;
  const r = bus.dispatch({ type: 'clip.delete', itemIds: ids, ripple: !!opts.ripple });
  return r.ok ? payload : null;
}

export const editCommands = {
  /** { trackId, flag: 'mute'|'solo'|'hide'|'lock'|'magnet', value? } Toggle (or set) a track flag. Magnet only exists on the main track. */
  'track.flag'(p, cmd) {
    const tr = findTrack(p, cmd.trackId); if (!tr) fail('NOT_FOUND', 'No track ' + cmd.trackId);
    const names = FLAGS[cmd.flag]; if (!names) fail('BAD_FLAG', 'Unknown flag ' + cmd.flag);
    if (cmd.flag === 'magnet' && tr.kind !== 'main') fail('BAD_FLAG', 'Only the main track has a magnet');
    const now = cmd.flag === 'magnet' ? tr.flags.magnet !== false : !!tr.flags[cmd.flag];
    const value = typeof cmd.value === 'boolean' ? cmd.value : !now;
    tr.flags[cmd.flag] = value;
    return value ? names[0] : names[1];
  },

  /** { at, items: [{ itemId, newId }] } Cut several items at one time. Items that cannot be cut there are skipped; nothing cut is an error.
   *  Right halves of linked or grouped clips get a new shared link or group id, so partners stay together. */
  'clip.splitMany'(p, cmd) {
    if (!Array.isArray(cmd.items) || !cmd.items.length) fail('BAD_ARGS', 'items must be a list of { itemId, newId }');
    const newIds = cmd.items.map((x) => x.newId);
    if (new Set(newIds).size !== newIds.length) fail('DUPLICATE_ID', 'newIds must be different');
    const done = [];
    for (const { itemId, newId } of cmd.items) {
      const f = need(p, itemId);
      if (f.track.flags.lock) fail('LOCKED', 'Track is locked');
      const link = f.item.linkId, group = f.item.groupId;
      try { splitItem(p, itemId, cmd.at, newId); } catch (e) { if (e && (e.code === 'OUT_OF_RANGE' || e.code === 'UNSUPPORTED')) continue; throw e; }
      const right = findItem(p, newId).item;
      if (link) right.linkId = link + '~' + cmd.at;
      if (group) right.groupId = group + '~' + cmd.at;
      done.push(newId);
    }
    if (!done.length) fail('NOTHING_TO_SPLIT', 'Nothing can be cut at the playhead');
    return done.length > 1 ? 'Split ' + done.length + ' clips' : 'Split clip';
  },

  /** { itemIds, groupId } Group two or more clips so they select and move together (F101). */
  'clip.group'(p, cmd) {
    const ids = idList(cmd); if (ids.length < 2) fail('BAD_ARGS', 'Group needs at least two clips');
    if (typeof cmd.groupId !== 'string' || !cmd.groupId) fail('MISSING_ID', 'clip.group needs groupId');
    ids.forEach((id) => need(p, id));
    if (tracksOf(p).some((t) => t.items.some((i) => i.groupId === cmd.groupId && !ids.includes(i.id)))) fail('DUPLICATE_ID', 'groupId already in use');
    ids.forEach((id) => { need(p, id).item.groupId = cmd.groupId; });
    return 'Group clips';
  },
  /** { itemIds } Remove the group of every given clip, and of the clips grouped with them. */
  'clip.ungroup'(p, cmd) {
    const ids = idList(cmd), groups = new Set(ids.map((id) => need(p, id).item.groupId).filter(Boolean));
    if (!groups.size) return 'Ungroup clips';
    tracksOf(p).forEach((t, ti) => t.items.forEach((i, ii) => { if (i.groupId && groups.has(i.groupId)) tracksOf(p)[ti].items[ii].groupId = null; }));
    return 'Ungroup clips';
  },
  /** { itemIds, linkId } Link clips (usually a video and its audio) so cuts and moves apply to both (F102). */
  'clip.link'(p, cmd) {
    const ids = idList(cmd); if (ids.length < 2) fail('BAD_ARGS', 'Link needs at least two clips');
    if (typeof cmd.linkId !== 'string' || !cmd.linkId) fail('MISSING_ID', 'clip.link needs linkId');
    ids.forEach((id) => need(p, id));
    if (tracksOf(p).some((t) => t.items.some((i) => i.linkId === cmd.linkId && !ids.includes(i.id)))) fail('DUPLICATE_ID', 'linkId already in use');
    ids.forEach((id) => { need(p, id).item.linkId = cmd.linkId; });
    return 'Link clips';
  },
  /** { itemIds } Break the link of every given clip and its partners. */
  'clip.unlink'(p, cmd) {
    const ids = idList(cmd), links = new Set(ids.map((id) => need(p, id).item.linkId).filter(Boolean));
    if (!links.size) return 'Unlink clips';
    tracksOf(p).forEach((t, ti) => t.items.forEach((i, ii) => { if (i.linkId && links.has(i.linkId)) tracksOf(p)[ti].items[ii].linkId = null; }));
    return 'Unlink clips';
  },

  /** { itemIds, delta } Move clips by the same number of ticks, each staying on its track. Used for groups and links. */
  'clip.moveMany'(p, cmd) {
    const ids = idList(cmd); if (!isTicks(cmd.delta)) fail('BAD_TIME', 'delta must be whole ticks');
    const found = ids.map((id) => need(p, id)), moving = new Set(ids);
    if (found.some((f) => f.track.flags.lock)) fail('LOCKED', 'Track is locked');
    if (found.some((f) => magnetOn(f.track))) fail('MAGNET_ON', 'The main track has the magnet on. Reorder clips there, or turn the magnet off.');
    if (found.some((f) => f.item.start + cmd.delta < 0)) fail('BAD_TIME', 'Cannot move before the start');
    for (const f of found) {
      if (f.track.kind === 'overlay') continue;
      const others = f.track.items.filter((i) => !moving.has(i.id));
      if (others.some((i) => i.start < f.item.start + cmd.delta + f.item.duration && itemEnd(i) > f.item.start + cmd.delta)) fail('OVERLAP', 'Move would overlap another clip');
    }
    const touched = new Set(found.map((f) => f.track.id));
    for (const tid of touched) {
      const tr = findTrack(p, tid), next = clone(tr.items);
      next.forEach((i) => { if (moving.has(i.id)) i.start += cmd.delta; });
      next.sort((a, b) => a.start - b.start);
      tr.items = next;
    }
    return ids.length > 1 ? 'Move ' + ids.length + ' clips' : 'Move clip';
  },

  /** { payload, at, trackId?, newIds, suffix? } Paste what copyItems() returned. With the magnet on, a main-track paste goes in after the clip under `at`. */
  'clip.paste'(p, cmd) {
    const pl = cmd.payload;
    if (!pl || !Array.isArray(pl.items) || !pl.items.length) fail('BAD_ARGS', 'Nothing to paste');
    if (!isTicks(cmd.at) || cmd.at < 0) fail('BAD_TIME', 'at must be whole ticks, not before 0');
    if (!Array.isArray(cmd.newIds) || cmd.newIds.length !== pl.items.length) fail('MISSING_ID', 'newIds must match the pasted items');
    if (new Set(cmd.newIds).size !== cmd.newIds.length || cmd.newIds.some((id) => findItem(p, id))) fail('DUPLICATE_ID', 'newIds already exist');
    const suffix = cmd.suffix || '~p' + cmd.newIds[0], tracks = tracksOf(p), placed = [];
    pl.items.forEach((e, n) => {
      const it = clone(e.item);
      let tr = cmd.trackId ? findTrack(p, cmd.trackId) : (findTrack(p, e.trackId) || tracks.find((t) => (KINDS_FOR[it.type] || []).includes(t.kind)));
      if (!tr) fail('NO_TRACK', 'No track can hold a ' + it.type);
      if (!(KINDS_FOR[it.type] || []).includes(tr.kind)) fail('WRONG_TRACK', it.type + ' cannot go on a ' + tr.kind + ' track');
      if (tr.flags.lock) fail('LOCKED', 'Track is locked');
      it.id = cmd.newIds[n]; it.start = cmd.at + e.rel;
      if (it.linkId) it.linkId += suffix; if (it.groupId) it.groupId += suffix;
      placed.push({ trackId: tr.id, it });
    });
    for (const { trackId, it } of placed) {
      const tr = findTrack(p, trackId);
      if (magnetOn(tr)) {
        const arr = clone(tr.items); let i = arr.length; while (i > 0 && arr[i - 1].start > it.start) i--; arr.splice(i, 0, it);
        packTrack(arr); tr.items = arr;
      } else {
        if (tr.kind !== 'overlay' && overlapsRange(tr, it.start, it.duration)) fail('OVERLAP', 'Paste would overlap another clip. Move the playhead or pick another track.');
        const arr = clone(tr.items); let i = arr.length; while (i > 0 && arr[i - 1].start > it.start) i--; arr.splice(i, 0, it); tr.items = arr;
      }
    }
    return placed.length > 1 ? 'Paste ' + placed.length + ' clips' : 'Paste clip';
  },

  /** { itemIds, disabled } Switch clips off (kept on the timeline, skipped by preview, audio and export) or back on (F125). */
  'clip.disable'(p, cmd) {
    const ids = idList(cmd), off = cmd.disabled !== false;
    ids.forEach((id) => { const f = need(p, id); if (f.track.flags.lock) fail('LOCKED', 'Track is locked'); });
    ids.forEach((id) => { const it = need(p, id).item; if (off) it.disabled = true; else delete it.disabled; });
    return off ? 'Disable clip' : 'Enable clip';
  },

  /** { itemId, assetId } Put another media file in this clip's place, keeping position, size, effects and keyframes (F126).
   *  The clip keeps its length when the new file is long enough; if it is shorter the clip is shortened to fit. */
  'clip.replace'(p, cmd) {
    const { track, item } = need(p, cmd.itemId);
    if (track.flags.lock) fail('LOCKED', 'Track is locked');
    const a = p.assets[cmd.assetId]; if (!a) fail('NOT_FOUND', 'No asset ' + cmd.assetId);
    if (!isMedia(item) && item.type !== 'image') fail('WRONG_KIND', 'Only video, image and audio clips can be replaced');
    if (a.kind !== item.type) fail('WRONG_KIND', 'Replace a ' + item.type + ' with another ' + item.type);
    item.source.assetId = cmd.assetId;
    if (item.type === 'image' || !Number.isInteger(a.duration)) return 'Replace clip';
    const tm = item.source.timeMap, span = Math.round(item.duration * tm.speed), min = minDuration(p);
    if (span > a.duration) {                                         // new file is shorter: shrink the clip to what exists
      const fit = Math.max(min, Math.floor(a.duration / tm.speed));
      if (!tm.curve) item.duration = fit;
      item.source.in = 0;
    } else if (item.source.in + span > a.duration) item.source.in = a.duration - span;
    return 'Replace clip';
  },

  /** { in?, out? } Set the in or out point of the working range (F118). Either may be null to clear that side. */
  'range.set'(p, cmd) {
    const r = Object.assign({}, p.range || {});
    for (const k of ['in', 'out']) if (k in cmd) { if (cmd[k] === null) delete r[k]; else if (!isTicks(cmd[k]) || cmd[k] < 0) fail('BAD_TIME', k + ' must be whole ticks'); else r[k] = cmd[k]; }
    const lo = r.in ?? 0, hi = r.out ?? projectDuration(p);
    if (hi - lo < minDuration(p)) fail('BAD_RANGE', 'The range must be at least one frame long');
    if (Object.keys(r).length) p.range = r; else delete p.range;
    return 'Set range';
  },
  'range.clear'(p) { delete p.range; return 'Clear range'; }
};

