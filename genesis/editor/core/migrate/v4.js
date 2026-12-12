/**
 * Project schema v4 and the pure v2/v3 -> v4 migration (Master Plan, Part 5 section 4).
 *
 * Rules
 *  - Pure. Never mutates its input. No DOM, no storage.
 *  - Lossless. Anything v4 has no home for yet is carried in a `legacy` bag and restored by toLegacy(),
 *    so the current editor can keep opening a v4 project through toLegacy() until the new UI replaces it.
 *  - Time is integer ticks (240000 per second). Seconds only exist in toLegacy() output.
 *
 * @typedef {number | {keys: {t:number, value:number, ease?:(string|number[])}[]}} Animatable
 */
import { secToTicks, ticksToSec, fpsToRational, rationalToFps, TICKS_PER_SEC } from '../time/ticks.js';

export const VERSION = 4;

const CANVAS_LONG_EDGE = 1080;
const RATIO_RE = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/;

/** '9:16' -> {w:1080,h:1920}. The short edge is 1080 unless the ratio is wider than 2:1. */
export function canvasFor(ratio) {
  const m = RATIO_RE.exec(String(ratio || '9:16')) || RATIO_RE.exec('9:16');
  const rw = Number(m[1]), rh = Number(m[2]);
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);
  return rw >= rh ? { w: even(CANVAS_LONG_EDGE * rw / rh), h: CANVAS_LONG_EDGE } : { w: CANVAS_LONG_EDGE, h: even(CANVAS_LONG_EDGE * rh / rw) };
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
const pick = (o, keys) => { const r = {}; keys.forEach((k) => { if (k in o) r[k] = o[k]; }); return r; };
const omit = (o, keys) => { const r = {}; Object.keys(o).forEach((k) => { if (!keys.includes(k)) r[k] = o[k]; }); return r; };

/* ------------------------------------------------------------------ clips */

/** Clip keys that v4 maps onto first-class fields. Every other key goes to item.legacy untouched. */
const CLIP_MAPPED = ['id', 'type', 'start', 'dur', 'in', 'speed', 'rev', 'sc', 'vol', 'fadeIn', 'fadeOut', 'muted', 'tf', 'kf', 'adj', 'filter', 'blend', 'assetId', 'fx', 'fxi'];
const TYPE_TO_V4 = { video: 'video', image: 'image', audio: 'audio', text: 'text', sticker: 'sticker', fx: 'adjustment' };
const KF_TO_TRANSFORM = { x: ['x'], y: ['y'], s: ['scaleX', 'scaleY'], r: ['rotation'], o: ['opacity'] };

function keysToV4(arr) {
  return arr.map((k) => {
    const o = { t: secToTicks(k.t), value: k.v };
    if (k.e !== undefined) o.ease = k.e;
    return o;
  });
}
function keysToV2(keys) {
  return keys.map((k) => {
    const o = { t: ticksToSec(k.t), v: k.value };
    if (k.ease !== undefined) o.e = k.ease;
    return o;
  });
}

function clipToItem(c) {
  const tf = c.tf || { x: 0, y: 0, s: 1, r: 0, o: 1, fx: false, fy: false };
  const kf = c.kf || {};
  const anim = (prop) => (Array.isArray(kf[prop]) && kf[prop].length ? { keys: keysToV4(kf[prop]) } : tf[prop]);
  const sAnim = anim('s');
  const legacy = omit(c, CLIP_MAPPED);
  if (TYPE_TO_V4[c.type] !== c.type) legacy.type = c.type;           // 'fx' stays recoverable
  const emptyKf = Object.keys(kf).filter((p) => Array.isArray(kf[p]) && kf[p].length === 0);
  if (emptyKf.length) legacy.kfEmpty = emptyKf;                       // leftovers after "remove keyframe"
  const tfBase = {};                                                  // v2 keeps a static value beside the keys; keep it
  ['x', 'y', 's', 'r', 'o'].forEach((q) => { if (Array.isArray(kf[q]) && kf[q].length) tfBase[q] = tf[q]; });
  if (Object.keys(tfBase).length) legacy.tfBase = tfBase;
  if (!c.kf) legacy.noKf = true;
  if (!c.tf) legacy.noTf = true;

  const effects = [];
  const f = c.filter;
  if (f && (f.id !== 'none' || f.k !== 100)) effects.push({ id: 'filter', pluginId: 'filter.' + f.id, version: 1, params: { k: f.k }, enabled: true, role: 'filter' });
  else if (!f) legacy.noFilter = true;
  const adjKeys = c.adj ? Object.keys(c.adj) : [];
  if (adjKeys.length) effects.push({ id: 'adjust', pluginId: 'adjust.basic', version: 1, params: clone(c.adj), enabled: true, role: 'adjust' });
  else if (!c.adj) legacy.noAdj = true;
  if (c.type === 'fx') effects.push({ id: 'fxclip', pluginId: 'fx.' + c.fx, version: 1, params: { amount: c.fxi }, enabled: true, role: 'fxclip' });

  const item = {
    id: c.id, type: TYPE_TO_V4[c.type] || c.type,
    start: secToTicks(c.start), duration: secToTicks(c.dur),
    source: { assetId: c.assetId == null ? null : c.assetId, in: secToTicks(c.in || 0), timeMap: { speed: c.speed == null ? 1 : c.speed, reverse: !!c.rev, curve: c.sc ? clone(c.sc) : null } },
    transform: {
      x: anim('x'), y: anim('y'), scaleX: sAnim, scaleY: sAnim, rotation: anim('r'), anchorX: 0, anchorY: 0, opacity: anim('o'),
      flipX: !!tf.fx, flipY: !!tf.fy
    },
    effects, masks: [], blend: c.blend || 'source-over',
    audio: { gain: c.vol == null ? 1 : c.vol, pan: 0, fades: { in: secToTicks(c.fadeIn || 0), out: secToTicks(c.fadeOut || 0) }, muted: !!c.muted, chain: [] },
    linkId: null, groupId: null,
    legacy
  };
  if (c.assetId === undefined) item.source.noAsset = true;
  return item;
}

function itemToClip(it) {
  const lg = it.legacy || {};
  const T = it.transform;
  const tb = lg.tfBase || {};
  const base = (a, q) => (isObj(a) ? (q in tb ? tb[q] : a.keys[0].value) : a);
  const kf = lg.noKf ? undefined : {};
  const setKf = (prop, a) => { if (isObj(a)) kf[prop] = keysToV2(a.keys); };
  if (kf) { setKf('x', T.x); setKf('y', T.y); setKf('s', T.scaleX); setKf('r', T.rotation); setKf('o', T.opacity); (lg.kfEmpty || []).forEach((p) => { kf[p] = []; }); }
  const tf = lg.noTf ? undefined : { x: base(T.x, 'x'), y: base(T.y, 'y'), s: base(T.scaleX, 's'), r: base(T.rotation, 'r'), o: base(T.opacity, 'o'), fx: !!T.flipX, fy: !!T.flipY };

  const eff = (role) => (it.effects || []).find((e) => e.role === role);
  const filter = eff('filter');
  const adj = eff('adjust');
  const fxe = eff('fxclip');
  const c = Object.assign({}, omit(lg, ['type', 'kfEmpty', 'noKf', 'noTf', 'noFilter', 'noAdj', 'tfBase']), {
    id: it.id, type: lg.type || it.type,
    start: ticksToSec(it.start), dur: ticksToSec(it.duration),
    in: ticksToSec(it.source.in), speed: it.source.timeMap.speed,
    vol: it.audio.gain, fadeIn: ticksToSec(it.audio.fades.in), fadeOut: ticksToSec(it.audio.fades.out), muted: it.audio.muted,
    blend: it.blend
  });
  if (!it.source.noAsset) c.assetId = it.source.assetId;
  if (it.source.timeMap.reverse) c.rev = true;
  if (it.source.timeMap.curve) c.sc = clone(it.source.timeMap.curve);
  if (tf) c.tf = tf;
  if (kf) c.kf = kf;
  if (!lg.noFilter) c.filter = filter ? { id: filter.pluginId.slice('filter.'.length), k: filter.params.k } : { id: 'none', k: 100 };
  if (!lg.noAdj) c.adj = adj ? clone(adj.params) : {};
  if (fxe) { c.fx = fxe.pluginId.slice('fx.'.length); c.fxi = fxe.params.amount; }
  return c;
}

/* ----------------------------------------------------------------- tracks */

const TRACK_MAPPED = ['id', 'kind', 'clips', 'hidden', 'muted', 'solo', 'locked', 'bus', 'magnet'];

function trackToV4(t) {
  const tr = {
    id: t.id, kind: t.kind || 'main',
    flags: { mute: !!t.muted, solo: !!t.solo, hide: !!t.hidden, lock: !!t.locked },
    items: (t.clips || []).map(clipToItem),
    legacy: omit(t, TRACK_MAPPED)
  };
  if (t.bus) tr.bus = clone(t.bus);
  if (t.magnet === false) tr.flags.magnet = false;                       // main-track magnet off (F066); on is the default
  const present = pick(t, ['hidden', 'muted', 'solo', 'locked']);
  tr.legacyFlags = Object.keys(present);                                // remember which flags v2 actually had
  return tr;
}
function trackToV2(tr) {
  const t = Object.assign({}, tr.legacy || {}, { id: tr.id, kind: tr.kind, clips: tr.items.map(itemToClip) });
  const map = { hidden: tr.flags.hide, muted: tr.flags.mute, solo: tr.flags.solo, locked: tr.flags.lock };
  (tr.legacyFlags || []).forEach((k) => { t[k] = map[k]; });
  Object.keys(map).forEach((k) => { if (map[k] && !(k in t)) t[k] = true; });
  if (tr.bus) t.bus = clone(tr.bus);
  if (tr.flags.magnet === false) t.magnet = false;
  return t;
}

/* ---------------------------------------------------------------- project */

const PROJECT_MAPPED = ['v', 'id', 'name', 'fps', 'ratio', 'assets', 'tracks', 'markers', 'created', 'updated'];

/* v2 assets say `dur`, v3 adds `duration` beside it. v4 has one `duration` in ticks; `legacyDur` remembers which names existed. */
function assetToV4(a) {
  const o = clone(a);
  const names = ['dur', 'duration'].filter((k) => o[k] != null);
  if (names.length) { delete o.dur; o.duration = secToTicks(a[names[0]]); o.legacyDur = names; }
  return o;
}
function assetToV2(a) {
  const o = clone(a);
  if (o.legacyDur) { const s = ticksToSec(o.duration); delete o.duration; o.legacyDur.forEach((k) => { o[k] = s; }); delete o.legacyDur; }
  return o;
}

/**
 * v2 (Editor Pro) or v3 project to v4. v4 input is returned as a copy.
 * @param {object} p
 * @returns {object} v4 project
 */
export function toV4(p) {
  if (!isObj(p)) throw new TypeError('project: nothing to migrate');
  if (p.v === VERSION) return clone(p);
  if (p.v !== undefined && p.v !== 2 && p.v !== 3) throw new Error('project: unknown version ' + p.v);
  const fps = fpsToRational(p.fps == null ? 30 : p.fps);
  const ratio = p.ratio || '9:16';
  const assets = {};
  Object.keys(p.assets || {}).forEach((id) => { assets[id] = assetToV4(p.assets[id]); });
  return {
    v: VERSION, id: p.id, name: p.name == null ? 'Untitled' : p.name,
    fps, canvas: Object.assign({ ratio, colorSpace: 'srgb' }, canvasFor(ratio)),
    assets,
    sequences: { main: { tracks: (p.tracks || []).map(trackToV4) } },
    markers: (p.markers || []).map((m) => ({ t: secToTicks(m) })),
    variants: [],
    meta: { created: p.created == null ? null : p.created, updated: p.updated == null ? null : p.updated, from: p.v === undefined ? 2 : p.v },
    legacy: { fps: p.fps, extra: clone(omit(p, PROJECT_MAPPED)) }
  };
}

/** v4 back to the v2/v3 shape the current editor reads. Round trip with toV4() is lossless to within 1 tick (about 4 microseconds). */
export function toLegacy(p) {
  if (!isObj(p) || p.v !== VERSION) throw new Error('project: expected v4');
  const from = (p.meta && p.meta.from) || 2;
  const lg = p.legacy || {};
  const out = Object.assign({}, lg.extra || {}, { v: from, id: p.id, name: p.name, ratio: p.canvas.ratio });
  out.fps = lg.fps !== undefined && Math.abs(lg.fps - rationalToFps(p.fps)) < 0.01 ? lg.fps : rationalToFps(p.fps);
  out.assets = {};
  Object.keys(p.assets).forEach((id) => { out.assets[id] = assetToV2(p.assets[id]); });
  out.tracks = p.sequences.main.tracks.map(trackToV2);
  out.markers = p.markers.map((m) => ticksToSec(m.t));
  if (p.meta.created != null) out.created = p.meta.created;
  if (p.meta.updated != null) out.updated = p.meta.updated;
  return out;
}

/* ------------------------------------------------------------- validation */

/** Returns a list of problems. Empty list = valid. */
export function validate(p) {
  const e = [];
  if (!isObj(p)) return ['not an object'];
  if (p.v !== VERSION) e.push('v must be 4');
  if (!p.id) e.push('missing id');
  if (!p.fps || !Number.isInteger(p.fps.num) || !Number.isInteger(p.fps.den) || p.fps.num <= 0 || p.fps.den <= 0) e.push('fps must be {num, den} positive integers');
  if (!p.canvas || !(p.canvas.w > 0) || !(p.canvas.h > 0)) e.push('canvas needs w and h');
  if (!isObj(p.assets)) e.push('assets must be an object');
  const main = p.sequences && p.sequences.main;
  if (!main || !Array.isArray(main.tracks)) { e.push('sequences.main.tracks missing'); return e; }
  const seen = new Set();
  const isTicks = (n) => Number.isInteger(n) && n >= 0;
  main.tracks.forEach((t, ti) => {
    if (!t.id) e.push('track ' + ti + ' has no id');
    if (!t.flags) e.push('track ' + ti + ' has no flags');
    (t.items || []).forEach((it) => {
      if (!it.id) e.push('item without id in track ' + ti);
      else if (seen.has(it.id)) e.push('duplicate item id ' + it.id); else seen.add(it.id);
      if (!isTicks(it.start)) e.push(it.id + ': start must be whole ticks');
      if (!isTicks(it.duration)) e.push(it.id + ': duration must be whole ticks');
      if (it.source && !isTicks(it.source.in)) e.push(it.id + ': source.in must be whole ticks');
      if (it.source && it.source.assetId && it.type !== 'text' && !(p.assets && p.assets[it.source.assetId])) e.push(it.id + ': missing asset ' + it.source.assetId);
      ['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity'].forEach((k) => {
        const a = it.transform && it.transform[k];
        if (isObj(a)) {
          if (!Array.isArray(a.keys) || !a.keys.length) e.push(it.id + ': ' + k + ' has an empty key list');
          else a.keys.forEach((q, i) => { if (!Number.isInteger(q.t)) e.push(it.id + ': ' + k + ' key ' + i + ' time must be whole ticks'); if (i && q.t < a.keys[i - 1].t) e.push(it.id + ': ' + k + ' keys out of order'); });
        } else if (typeof a !== 'number' || !Number.isFinite(a)) e.push(it.id + ': transform.' + k + ' must be a number or keys');
      });
    });
  });
  return e;
}

export { TICKS_PER_SEC };
