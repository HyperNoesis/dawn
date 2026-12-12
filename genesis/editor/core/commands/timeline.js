/**
 * Timeline commands on a v4 project: split, trim, delete, move, plus the small edits that go with them.
 * All times are integer ticks. Handlers are deterministic (new ids come in the command).
 * Handlers receive the recording draft from the bus; they throw CommandError to reject a command.
 *
 * Not yet covered (arrive with Step 0.8 and the steps that own them): split of a clip with a speed curve,
 * ripple trim, roll/slip/slide, link and group moves, magnet. Existing editor behaviour is unchanged until the UI is switched over.
 */
import { CommandError } from './bus.js';
import { splitAnimatable, shiftAnimatable } from '../anim/evaluate.js';
import { ticksPerFrame } from '../time/ticks.js';
import { findItem, findTrack, tracksOf, overlapsRange, itemEnd, isMedia } from '../timeline/ops.js';

export const fail = (code, msg) => { throw new CommandError(code, msg); };
const isTicks = (n) => Number.isInteger(n);
export const clone = (o) => JSON.parse(JSON.stringify(o));
const TRANSFORM_KEYS = ['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity'];
export const KINDS_FOR = { video: ['main', 'overlay'], image: ['main', 'overlay'], audio: ['audio'], text: ['text'], sticker: ['text'], adjustment: ['fx'] };

export const minDuration = (p) => Math.max(1, Math.round(ticksPerFrame(p.fps)));
export function insertSorted(items, item) {
  let i = items.length;
  while (i > 0 && items[i - 1].start > item.start) i--;
  items.splice(i, 0, item);
}
export function need(p, id) { const f = findItem(p, id); if (!f) fail('NOT_FOUND', 'No item ' + id); return f; }
function assetDuration(p, item) { const a = item.source.assetId && p.assets[item.source.assetId]; return a && Number.isInteger(a.duration) && item.type !== 'image' ? a.duration : Infinity; }

/** How far each edge of an item may move. Use it to clamp drags; the trim command itself rejects out-of-range requests. */
export function trimBounds(p, itemId) {
  const { item, track } = need(p, itemId), tm = item.source.timeMap, s = tm.speed, lim = assetDuration(p, item), min = minDuration(p);
  const prev = track.items.filter((i) => i.id !== itemId && itemEnd(i) <= item.start).reduce((m, i) => Math.max(m, itemEnd(i)), 0);
  const next = track.items.filter((i) => i.id !== itemId && i.start >= itemEnd(item)).reduce((m, i) => Math.min(m, i.start), Infinity);
  let minStart = prev, maxEnd = next;
  if (isMedia(item) && !tm.curve) {                      // limited by how much source exists
    if (!tm.reverse) { minStart = Math.max(minStart, item.start - Math.floor(item.source.in / s)); if (lim !== Infinity) maxEnd = Math.min(maxEnd, item.start + Math.floor((lim - item.source.in) / s)); }
    else { if (lim !== Infinity) minStart = Math.max(minStart, itemEnd(item) - Math.floor((lim - item.source.in) / s)); maxEnd = Math.min(maxEnd, itemEnd(item) + Math.floor(item.source.in / s)); }
  }
  return { minStart, maxStart: itemEnd(item) - min, minEnd: item.start + min, maxEnd };
}


/** Cut one item at `at`. The right half gets `newId`. A link to another clip stays with the left half only. Throws CommandError. */
export function splitItem(p, itemId, at, newId) {
  const { track, item, index } = need(p, itemId);
  if (typeof newId !== 'string' || !newId) fail('MISSING_ID', 'clip.split needs newId');
  if (findItem(p, newId)) fail('DUPLICATE_ID', 'newId already exists');
  if (!isTicks(at)) fail('BAD_TIME', 'at must be whole ticks');
  const min = minDuration(p);
  if (at - item.start < min || itemEnd(item) - at < min) fail('OUT_OF_RANGE', 'Cut must leave at least one frame on each side');
  if (item.source.timeMap.curve) fail('UNSUPPORTED', 'Splitting a clip with a speed curve arrives with Step 0.8');

  const right = clone(item), local = at - item.start, leftDur = local, rightDur = item.duration - local;
  const s = item.source.timeMap.speed, rev = item.source.timeMap.reverse;
  right.id = newId; right.start = at; right.duration = rightDur;
  if (isMedia(item)) {
    if (!rev) right.source.in = item.source.in + Math.round(leftDur * s);
    else item.source.in = item.source.in + Math.round(rightDur * s);       // reversed: the left half plays the later source
  }
  for (const k of TRANSFORM_KEYS) {
    const [a, b] = splitAnimatable(item.transform[k], local);
    item.transform[k] = a; right.transform[k] = b;
  }
  item.audio.fades.out = 0; right.audio.fades.in = 0;
  if (right.legacy && 'tr' in right.legacy) right.legacy.tr = null;       // an entry transition belongs to the left half only
  if (right.linkId) right.linkId = null;
  item.duration = leftDur;
  track.items.splice(index + 1, 0, right);
  return 'Split clip';
}

export const timelineCommands = {
  /** { itemId, at, newId } Cut one item in two at timeline tick `at`. The right half gets `newId`. */
  'clip.split'(p, cmd) {
    const { track } = need(p, cmd.itemId);
    if (track.flags.lock) fail('LOCKED', 'Track is locked');
    return splitItem(p, cmd.itemId, cmd.at, cmd.newId);
  },

  /** { itemId, edge: 'start'|'end', to } Move one edge to timeline tick `to`. Rejects anything outside trimBounds(). */
  'clip.trim'(p, cmd) {
    const { track, item } = need(p, cmd.itemId);
    if (cmd.edge !== 'start' && cmd.edge !== 'end') fail('BAD_EDGE', "edge must be 'start' or 'end'");
    if (!isTicks(cmd.to)) fail('BAD_TIME', 'to must be whole ticks');
    const b = trimBounds(p, cmd.itemId), media = isMedia(item), s = item.source.timeMap.speed, rev = item.source.timeMap.reverse;
    if (media && item.source.timeMap.curve) fail('UNSUPPORTED', 'Trimming a clip with a speed curve arrives with Step 0.8');
    if (cmd.edge === 'start') {
      if (cmd.to < b.minStart || cmd.to > b.maxStart) fail('OUT_OF_RANGE', 'Start edge is outside ' + b.minStart + '..' + b.maxStart);
      const d = cmd.to - item.start;
      if (media && !rev) item.source.in = item.source.in + Math.round(d * s);
      for (const k of TRANSFORM_KEYS) item.transform[k] = shiftAnimatable(item.transform[k], d);
      item.start = cmd.to; item.duration = item.duration - d;
    } else {
      if (cmd.to < b.minEnd || cmd.to > b.maxEnd) fail('OUT_OF_RANGE', 'End edge is outside ' + b.minEnd + '..' + b.maxEnd);
      const d = cmd.to - itemEnd(item);                      // negative when shortening
      if (media && rev) item.source.in = item.source.in - Math.round(d * s);
      item.duration = item.duration + d;
    }
    if (overlapsRange(track, item.start, item.duration, item.id) && track.kind !== 'overlay') fail('OVERLAP', 'Trim would overlap a neighbour');
    const f = item.audio.fades;
    if (f.in + f.out > item.duration) { f.in = Math.min(f.in, item.duration); f.out = Math.min(f.out, item.duration - f.in); }
    return 'Trim clip';
  },

  /** { itemIds, ripple?, rippleAll? } Remove items. `ripple` closes the gap on the same track; `rippleAll` closes it on every unlocked track. */
  'clip.delete'(p, cmd) {
    const ids = Array.isArray(cmd.itemIds) ? cmd.itemIds : [cmd.itemId];
    if (!ids.length || ids.some((i) => typeof i !== 'string')) fail('BAD_ARGS', 'itemIds must be a list of ids');
    const found = ids.map((id) => need(p, id));
    if (found.some((f) => f.track.flags.lock)) fail('LOCKED', 'Track is locked');
    const removed = found.map((f) => ({ trackId: f.track.id, start: f.item.start, end: itemEnd(f.item), id: f.item.id }))
      .sort((a, b) => b.start - a.start);                    // last first so earlier positions stay valid
    for (const r of removed) {
      const tr = findTrack(p, r.trackId), i = tr.items.findIndex((x) => x.id === r.id);
      tr.items.splice(i, 1);
      const gap = r.end - r.start;
      if (cmd.rippleAll) tracksOf(p).forEach((t) => { if (!t.flags.lock) t.items.forEach((x) => { if (x.start >= r.end) x.start -= gap; }); });
      else if (cmd.ripple) tr.items.forEach((x) => { if (x.start >= r.end) x.start -= gap; });
    }
    return ids.length > 1 ? 'Delete ' + ids.length + ' clips' : 'Delete clip';
  },

  /** { itemId, start, trackId? } Move an item in time and optionally onto another track of a compatible kind. */
  'clip.move'(p, cmd) {
    const { track, item, index } = need(p, cmd.itemId);
    if (!isTicks(cmd.start) || cmd.start < 0) fail('BAD_TIME', 'start must be whole ticks, not before 0');
    const target = cmd.trackId ? findTrack(p, cmd.trackId) : track;
    if (!target) fail('NOT_FOUND', 'No track ' + cmd.trackId);
    if (!(KINDS_FOR[item.type] || []).includes(target.kind)) fail('WRONG_TRACK', item.type + ' cannot go on a ' + target.kind + ' track');
    if (target.flags.lock || track.flags.lock) fail('LOCKED', 'Track is locked');
    if (target.kind !== 'overlay' && overlapsRange(target, cmd.start, item.duration, item.id)) fail('OVERLAP', 'Move would overlap another item');
    if (target === track) {
      item.start = cmd.start;
      const arr = track.items; arr.splice(index, 1); const moved = clone(item); insertSorted(arr, moved);
    } else {
      const moved = clone(item); moved.start = cmd.start;
      track.items.splice(index, 1); insertSorted(target.items, moved);
    }
    return 'Move clip';
  },

  /** { itemId, path: ['transform','opacity'], value } Set one property. Slider drags pass `coalesce`. */
  'item.set'(p, cmd) {
    const { item } = need(p, cmd.itemId);
    const path = cmd.path;
    if (!Array.isArray(path) || path.length < 1 || path.some((k) => typeof k !== 'string' && typeof k !== 'number')) fail('BAD_PATH', 'path must be a list of keys');
    if (!['transform', 'audio', 'blend', 'effects', 'masks'].includes(path[0])) fail('BAD_PATH', 'Cannot set ' + path[0] + ' with item.set');
    if (path.some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype')) fail('BAD_PATH', 'Forbidden key');
    let o = item;
    for (let i = 0; i < path.length - 1; i++) { o = o[path[i]]; if (o === undefined || o === null) fail('BAD_PATH', 'No such property'); }
    o[path[path.length - 1]] = cmd.value;
    return cmd.label || 'Change ' + path.join('.');
  },

  /** { t } Add a marker at tick t (no-op if one is already there). */
  'marker.add'(p, cmd) {
    if (!isTicks(cmd.t) || cmd.t < 0) fail('BAD_TIME', 't must be whole ticks');
    if (p.markers.some((m) => m.t === cmd.t)) return 'Add marker';
    let i = p.markers.length; while (i > 0 && p.markers[i - 1].t > cmd.t) i--;
    p.markers.splice(i, 0, { t: cmd.t });
    return 'Add marker';
  },
  /** { t } Remove the marker at tick t. */
  'marker.remove'(p, cmd) {
    const i = p.markers.findIndex((m) => m.t === cmd.t);
    if (i < 0) fail('NOT_FOUND', 'No marker at that time');
    p.markers.splice(i, 1);
    return 'Remove marker';
  },
  /** { name } */
  'project.rename'(p, cmd) {
    if (typeof cmd.name !== 'string' || !cmd.name.trim()) fail('BAD_ARGS', 'name must not be empty');
    p.name = cmd.name.trim();
    return 'Rename project';
  }
};

export { tracksOf };
