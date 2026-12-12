// @ts-check
/* Pure timeline editing on a v4 project DRAFT (a deep copy the command bus hands in; ops mutate it).
 * No DOM, no clock, no randomness: ids come from the caller. Times are integer ticks. (Steps 0.3 / 0.8.) */
import * as Anim from '../anim/evaluate.js';
import { TICKS_PER_SECOND as TPS } from '../time/ticks.js';

export class CommandError extends Error { constructor(msg, code) { super(msg); this.name = 'CommandError'; this.code = code || 'invalid'; } }
const fail = (m, c) => { throw new CommandError(m, c); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MIN_DUR = 1; // ticks; callers snap to frames

export const tracksOf = (p) => p.sequences.main.tracks;
export const itemEnd = (it) => it.start + it.duration;
export const isMagnetic = (t) => t.kind === 'main' && t.flags.magnet !== false;
const MEDIA = new Set(['video', 'audio']);
const KINDS = { video: ['main', 'overlay'], image: ['main', 'overlay'], sequence: ['main', 'overlay'], audio: ['audio'], text: ['text'], sticker: ['text'], shape: ['text'], adjustment: ['fx'] };
export const compatible = (type, trackKind) => (KINDS[type] || ['overlay']).includes(trackKind);

export function find(p, id) {
  for (const track of tracksOf(p)) { const index = track.items.findIndex((x) => x.id === id); if (index >= 0) return { item: track.items[index], track, index }; }
  return null;
}
export function need(p, id) { const f = find(p, id); if (!f) fail('No such clip: ' + id, 'missing'); return f; }
export function needTrack(p, id) { const t = tracksOf(p).find((x) => x.id === id); if (!t) fail('No such track: ' + id, 'missing'); return t; }
const clone = (o) => JSON.parse(JSON.stringify(o));

/* ---------- speed curve maths (port of the shipped model.js, in ticks) ---------- */
const hasCurve = (tm) => !!(tm && tm.curve && tm.curve.length > 1);
function mAt(sc, u) {
  u = clamp(u, 0, 1); if (u <= sc[0][0]) return sc[0][1];
  for (let i = 1; i < sc.length; i++) if (u <= sc[i][0]) { const a = sc[i - 1], b = sc[i], d = b[0] - a[0]; return d < 1e-9 ? b[1] : a[1] + ((b[1] - a[1]) * (u - a[0])) / d; }
  return sc[sc.length - 1][1];
}
function cum(sc, u) {
  let s = 0, pu = 0, pv = mAt(sc, 0);
  const pts = sc.filter((q) => q[0] > 0 && q[0] < u).concat([[u, mAt(sc, u)]]);
  for (const q of pts) { s += ((q[0] - pu) * (q[1] + pv)) / 2; pu = q[0]; pv = q[1]; }
  return s;
}
const fracOf = (tm, u) => { u = clamp(u, 0, 1); if (!hasCurve(tm)) return u; const tot = cum(tm.curve, 1); return tot > 1e-9 ? cum(tm.curve, u) / tot : u; };

/** Source tick shown at local item tick lt. */
export function sourceAt(item, lt) {
  const tm = item.source.timeMap, S = item.duration * tm.speed, f = fracOf(tm, item.duration > 0 ? lt / item.duration : 0);
  return tm.reverse ? item.source.in + S * (1 - f) : item.source.in + S * f;
}
const sourceLimit = (p, item) => { const a = item.source && p.assets[item.source.assetId]; return a && (a.kind === 'video' || a.kind === 'audio') && a.duration > 0 ? a.duration : Infinity; };

/** Animatable properties of an item: every transform value, effect params and audio gain. */
function mapAnimatables(item, fn) {
  const t = item.transform; for (const k of Object.keys(t)) t[k] = fn(t[k]);
  for (const e of item.effects || []) for (const k of Object.keys(e.params || {})) e.params[k] = fn(e.params[k]);
  for (const g of [item.crop, item.style]) if (g) for (const k of Object.keys(g)) g[k] = fn(g[k]);
  if (item.audio && Anim.isAnimated(item.audio.gain)) item.audio.gain = fn(item.audio.gain);
}

/** Keep only the local-tick window [a, b] of an item (mutates). Mirrors the shipped model.js cut() semantics. */
export function cutWindow(item, a, b) {
  const d0 = item.duration, nd = b - a;
  if (item.source && MEDIA.has(item.type)) {
    const tm = item.source.timeMap, S = d0 * tm.speed, u0 = a / d0, u1 = b / d0, f0 = fracOf(tm, u0), f1 = fracOf(tm, u1);
    const lo = tm.reverse ? item.source.in + S * (1 - f1) : item.source.in + S * f0, S2 = S * (f1 - f0);
    if (hasCurve(tm)) {
      const m0 = mAt(tm.curve, u0), m1 = mAt(tm.curve, u1), du = Math.max(1e-9, u1 - u0);
      tm.curve = [[0, m0]].concat(tm.curve.filter((q) => q[0] > u0 + 1e-6 && q[0] < u1 - 1e-6).map((q) => [(q[0] - u0) / du, q[1]]), [[1, m1]]);
    }
    item.source.in = Math.round(lo); tm.speed = Math.max(0.02, nd > 0 ? S2 / nd : tm.speed);
  }
  mapAnimatables(item, (v) => Anim.window(v, a, b));
  item.duration = nd;
}

/* ---------- track helpers ---------- */
export function repack(track) {
  track.items.sort((x, y) => x.start - y.start);
  let t = 0; for (const it of track.items) { it.start = t; t += it.duration; }
}
export const overlaps = (track, start, dur, ignoreId) => track.items.some((c) => c.id !== ignoreId && c.start < start + dur && c.start + c.duration > start);
export function normalize(p) { for (const t of tracksOf(p)) { if (isMagnetic(t)) repack(t); else t.items.sort((x, y) => x.start - y.start); } }

/* ---------- operations ---------- */

/** Split at absolute tick `at`; the right half gets `newId`. Returns the new id. */
export function split(p, id, at, newId) {
  const { item, track } = need(p, id);
  if (track.flags.lock) fail('Track is locked', 'locked');
  const lt = at - item.start;
  if (!(lt >= MIN_DUR && lt <= item.duration - MIN_DUR)) fail('Playhead must be inside the clip', 'range');
  if (find(p, newId)) fail('Duplicate id ' + newId, 'duplicate');
  const right = clone(item);
  right.id = newId; right.start = at;
  right.audio.fades.in = 0; item.audio.fades.out = 0;
  if (right.legacy && 'tr' in right.legacy) right.legacy.tr = null;
  right.linkId = null; right.groupId = item.groupId;
  const d0 = item.duration;
  cutWindow(right, lt, d0); cutWindow(item, 0, lt);
  track.items.push(right);
  normalize(p);
  return newId;
}

/** Move one edge of a clip to absolute tick `to`. Clamps to source limits and neighbours' minimum length. */
export function trim(p, id, edge, to, opt) {
  const { item, track } = need(p, id); if (track.flags.lock) fail('Track is locked', 'locked');
  const media = !!item.source && MEDIA.has(item.type), tm = item.source && item.source.timeMap, oldStart = item.start, oldEnd = itemEnd(item);
  if (edge === 'start') {
    let dd = to - item.start; dd = Math.min(dd, item.duration - MIN_DUR);
    if (media) {
      let ext;
      if (hasCurve(tm)) ext = 0;
      else if (tm.reverse) { const lim = sourceLimit(p, item); ext = lim === Infinity ? Infinity : Math.max(0, (lim - (item.source.in + item.duration * tm.speed)) / tm.speed); }
      else ext = item.source.in / tm.speed;
      dd = Math.max(dd, -Math.min(item.start, ext));
    } else dd = Math.max(dd, -item.start);
    dd = Math.round(dd);
    if (dd === 0) return;
    if (dd > 0) { cutWindow(item, dd, item.duration); item.start += dd; }
    else {
      const ext = -dd; item.start -= ext; item.duration += ext;
      if (media && !tm.reverse) item.source.in = Math.round(item.source.in - ext * tm.speed);
      mapAnimatables(item, (v) => Anim.shift(v, ext));
    }
  } else if (edge === 'end') {
    let nd = Math.max(MIN_DUR, Math.round(to - item.start));
    if (nd < item.duration) cutWindow(item, 0, nd);
    else if (nd > item.duration) {
      if (media) {
        if (hasCurve(tm)) nd = item.duration;
        else if (tm.reverse) { const e = Math.min(nd - item.duration, item.source.in / tm.speed); item.duration += e; item.source.in = Math.round(item.source.in - e * tm.speed); }
        else { const lim = sourceLimit(p, item), max = lim === Infinity ? 600 * TPS : Math.max(MIN_DUR, (lim - item.source.in) / tm.speed); item.duration = Math.round(Math.min(nd, max)); }
      } else item.duration = Math.min(nd, 600 * TPS);
    }
  } else fail('edge must be start or end');
  const deltaEnd = itemEnd(item) - oldEnd;
  if (opt && opt.ripple && deltaEnd !== 0) for (const o of track.items) if (o.id !== id && o.start >= oldEnd) o.start += deltaEnd;
  if (!isMagnetic(track) && overlapsAny(track, item)) fail('Trim would overlap a neighbouring clip', 'overlap');
  normalize(p);
}
const overlapsAny = (track, it) => track.items.some((c) => c.id !== it.id && c.start < itemEnd(it) && itemEnd(c) > it.start);

/** Remove a clip. With ripple (default on a magnetic track) later clips on that track close the gap. */
export function remove(p, id, opt) {
  const { item, track } = need(p, id); if (track.flags.lock) fail('Track is locked', 'locked');
  track.items = track.items.filter((x) => x.id !== id);
  const ripple = opt && opt.ripple !== undefined ? opt.ripple : false;
  if (ripple && !isMagnetic(track)) for (const o of track.items) if (o.start >= itemEnd(item)) o.start -= item.duration;
  normalize(p);
  if (opt && opt.withLinked && item.linkId) for (const t of tracksOf(p)) t.items = t.items.filter((x) => x.linkId !== item.linkId);
}

/** Move a clip to `start` (absolute tick) on `trackId` (default: same track). `laneId` is used if an overlay lane must be created. */
export function move(p, id, o) {
  const f = need(p, id), item = f.item; if (f.track.flags.lock) fail('Track is locked', 'locked');
  let dest = o.trackId ? needTrack(p, o.trackId) : f.track;
  if (dest.flags.lock) fail('Destination track is locked', 'locked');
  if (!compatible(item.type, dest.kind)) fail(`A ${item.type} clip cannot go on a ${dest.kind} track`, 'incompatible');
  const start = Math.max(0, Math.round(o.start));
  f.track.items.splice(f.index, 1);
  item.start = start;
  if (!isMagnetic(dest) && overlaps(dest, start, item.duration, id)) {
    if (!o.laneId) { f.track.items.splice(f.index, 0, item); fail('Overlaps another clip', 'overlap'); }
    dest = { id: o.laneId, kind: dest.kind, flags: { mute: false, solo: false, hide: false, lock: false }, bus: null, items: [], legacy: {} };
    tracksOf(p).push(dest);
  }
  if (isMagnetic(dest)) item.start = Math.max(0, start) - 0.5; // sorts just before a clip that starts at `start`
  dest.items.push(item);
  normalize(p);
  if (!isMagnetic(dest)) item.start = Math.round(item.start);
  pruneEmptyLanes(p);
}
export function pruneEmptyLanes(p) {
  const s = p.sequences.main; s.tracks = s.tracks.filter((t) => t.kind === 'main' || t.items.length || t.keep);
}

export function addItem(p, trackId, item) {
  const track = needTrack(p, trackId); if (track.flags.lock) fail('Track is locked', 'locked');
  if (find(p, item.id)) fail('Duplicate id ' + item.id, 'duplicate');
  if (!compatible(item.type, track.kind)) fail(`A ${item.type} clip cannot go on a ${track.kind} track`, 'incompatible');
  if (!isMagnetic(track) && overlaps(track, item.start, item.duration, item.id)) fail('Overlaps another clip', 'overlap');
  track.items.push(item); normalize(p);
}

/** Change speed keeping the source span (clip length changes). Mirrors model.setSpeed (0.1x to 8x; larger via opt.max). */
export function setSpeed(p, id, speed, opt) {
  const { item, track } = need(p, id); if (!item.source) fail('Clip has no source');
  const max = (opt && opt.max) || 8, sp = clamp(speed, 0.1, max), tm = item.source.timeMap, span = item.duration * tm.speed;
  tm.speed = sp; item.duration = Math.max(MIN_DUR, Math.round(span / sp));
  if (!isMagnetic(track) && overlapsAny(track, item)) fail('Speed change would overlap a neighbouring clip', 'overlap');
  normalize(p);
}

/** Total length of the main sequence in ticks. */
export function sequenceDuration(p) { let d = 0; for (const t of tracksOf(p)) for (const it of t.items) d = Math.max(d, itemEnd(it)); return d; }

/** Jump targets: every item boundary (F120). Sorted, unique. */
export function cutPoints(p) { const s = new Set([0]); for (const t of tracksOf(p)) for (const it of t.items) { s.add(it.start); s.add(itemEnd(it)); } return [...s].sort((a, b) => a - b); }
export const nextCut = (p, t) => cutPoints(p).find((c) => c > t) ?? null;
export const prevCut = (p, t) => { let r = null; for (const c of cutPoints(p)) if (c < t) r = c; return r; };

/* ---------- F150 layer order ---------- */
const freeLane = (track, it, ignore) => !track.items.some((c) => c.id !== ignore && c.start < itemEnd(it) && itemEnd(c) > it.start);
/** Stacking order = lane order within a kind (later lane = in front). op: 'front' | 'back' | 'forward' | 'backward'.
 *  Only clips that overlap in time matter; the clip hops over the nearest overlapping one (or all of them), into a free lane or a new lane. */
export function reorder(p, id, op, laneId) {
  const f = need(p, id), item = f.item, tracks = tracksOf(p);
  if (f.track.kind === 'main' || f.track.kind === 'audio' || f.track.kind === 'fx') fail('Only overlay and text clips have a layer order', 'incompatible');
  if (f.track.flags.lock) fail('Track is locked', 'locked');
  const lanes = tracks.filter((t) => t.kind === f.track.kind), me = lanes.indexOf(f.track);
  const overlapping = (j) => lanes[j].items.some((c) => c.id !== id && c.start < itemEnd(item) && itemEnd(c) > item.start);
  const up = op === 'front' || op === 'forward';
  if (!up && op !== 'back' && op !== 'backward') fail('Unknown order ' + op);
  // lanes (in the direction of travel) that hold something overlapping
  const hits = []; for (let j = 0; j < lanes.length; j++) if (j !== me && (up ? j > me : j < me) && overlapping(j)) hits.push(j);
  if (!hits.length) fail(up ? 'Already in front' : 'Already at the back', 'noop');
  const edge = op === 'front' ? Math.max(...hits) : op === 'back' ? Math.min(...hits) : up ? Math.min(...hits) : Math.max(...hits);
  // first free lane beyond `edge`
  let dest = null;
  if (up) { for (let j = edge + 1; j < lanes.length; j++) if (freeLane(lanes[j], item, id)) { dest = lanes[j]; break; } }
  else { for (let j = edge - 1; j >= 0; j--) if (freeLane(lanes[j], item, id)) { dest = lanes[j]; break; } }
  f.track.items.splice(f.index, 1);
  if (!dest) {
    if (!laneId) { f.track.items.splice(f.index, 0, item); fail('A new lane id is required', 'invalid'); }
    dest = { id: laneId, kind: f.track.kind, flags: { mute: false, solo: false, hide: false, lock: false }, bus: null, items: [], legacy: {} };
    const at = tracks.indexOf(lanes[edge]); tracks.splice(up ? at + 1 : at, 0, dest);
  }
  dest.items.push(item); normalize(p); pruneEmptyLanes(p);
  return dest.id;
}
