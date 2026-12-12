// @ts-check
/* Project schema v4 and the pure v2/v3 -> v4 migration (Step 0.2). No DOM, no randomness, no clock.
 * Times become integer ticks. Anything the new model does not own yet is carried in item.legacy / project.legacy,
 * so nothing is lost and legacyView() can hand the current UI the shape it expects until the UI moves over. */
import { TICKS_PER_SECOND as TPS, toFps, secToTicks, ticksToSec } from '../time/ticks.js';

export const SCHEMA_VERSION = 4;
const RATIO = (id) => { const [w, h] = String(id || '9:16').split(':').map(Number); return w > 0 && h > 0 ? [w, h] : [9, 16]; };
export function canvasFor(ratioId) {
  const [w, h] = RATIO(ratioId);
  return w <= h ? { w: 1080, h: Math.round((1080 * h) / w) } : { w: Math.round((1080 * w) / h), h: 1080 };
}
const ratioIdFor = (cv) => { const g = (a, b) => (b ? g(b, a % b) : a), d = g(cv.w, cv.h); return `${cv.w / d}:${cv.h / d}`; };

const KF_MAP = { x: 'x', y: 'y', r: 'rotation', o: 'opacity' }; // 's' fans out to scaleX + scaleY
const KF_BACK = { x: 'x', y: 'y', rotation: 'r', opacity: 'o' };
const OWNED = new Set(['id', 'type', 'start', 'dur', 'in', 'speed', 'vol', 'fadeIn', 'fadeOut', 'muted', 'tf', 'kf', 'assetId', 'blend', 'linkId', 'groupId', 'curve', 'sc', 'rev', 'crop']);
const TYPE_OUT = { fx: 'adjustment' };
const TYPE_BACK = { adjustment: 'fx' };

function mkCounter() { let n = 0; return (p) => `${p}_m${++n}`; }
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

function convertKeys(frames, durTicks) {
  return {
    keys: frames.map(([u, value]) => ({ t: Math.round(num(u, 0) * durTicks), value: num(value, 0), ease: [0.25, 0.1, 0.25, 1] }))
      .sort((a, b) => a.t - b.t)
  };
}

function migrateItem(c, nextId) {
  const durTicks = secToTicks(num(c.dur, 3));
  const tf = c.tf || {};
  const flipX = !!tf.fx, flipY = !!tf.fy;
  const sx = num(tf.s, 1), sy = num(tf.s, 1);
  /** @type {any} */
  const item = {
    id: String(c.id || nextId('c')),
    type: TYPE_OUT[c.type] || c.type || 'video',
    start: secToTicks(num(c.start, 0)),
    duration: durTicks,
    source: c.assetId ? { assetId: String(c.assetId), in: secToTicks(num(c.in, 0)), timeMap: { speed: num(c.speed, 1), curve: Array.isArray(c.sc) && c.sc.length > 1 ? c.sc.map((q) => [q[0], q[1]]) : (c.curve || null), reverse: !!c.rev } } : null,
    transform: { x: num(tf.x, 0), y: num(tf.y, 0), scaleX: flipX ? -sx : sx, scaleY: flipY ? -sy : sy, rotation: num(tf.r, 0), anchorX: 0.5, anchorY: 0.5, opacity: num(tf.o, 1) },
    effects: [], masks: [], blend: c.blend || 'source-over',
    audio: { gain: num(c.vol, 1), pan: 0, fades: { in: secToTicks(num(c.fadeIn, 0)), out: secToTicks(num(c.fadeOut, 0)) }, chain: [], muted: !!c.muted },
    linkId: c.linkId || null, groupId: c.groupId || null,
    legacy: {}
  };
  // keyframes (v2 positions are 0..1 along the clip; v4 uses tick offsets inside the clip)
  for (const [k, frames] of Object.entries(c.kf || {})) {
    if (!Array.isArray(frames) || !frames.length) continue;
    if (k === 's') { item.transform.scaleX = convertKeys(frames, durTicks); item.transform.scaleY = convertKeys(frames, durTicks); item.legacy.kfScaleLinked = true; item.legacy.flip = { fx: flipX, fy: flipY, s: sx }; }
    else if (KF_MAP[k]) item.transform[KF_MAP[k]] = convertKeys(frames, durTicks);
  }
  if (c.crop && typeof c.crop === 'object') item.crop = { l: num(c.crop.l, 0), t: num(c.crop.t, 0), r: num(c.crop.r, 0), b: num(c.crop.b, 0) };
  if (!c.assetId) { if ('in' in c) item.legacy.in = c.in; if ('speed' in c) item.legacy.speed = c.speed; }
  for (const k of Object.keys(c)) if (!OWNED.has(k)) item.legacy[k] = JSON.parse(JSON.stringify(c[k]));
  if (c.tf) item.legacy.tfExtra = Object.fromEntries(Object.entries(c.tf).filter(([k]) => !['x', 'y', 's', 'r', 'o', 'fx', 'fy'].includes(k)));
  return item;
}

/** Pure. Accepts v2 or v3 (or v4, returned as a deep copy). Throws on non-objects. */
export function migrateToV4(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Project must be an object');
  const p = JSON.parse(JSON.stringify(input));
  if (p.v === 4) return p;
  const nextId = mkCounter();
  const fps = toFps(p.fps);
  const assets = {};
  for (const [id, a] of Object.entries(p.assets || {})) {
    const { kind, type, hash, name, dur, w, h, fps: afps, audio, proxy, words, ...rest } = a || {};
    assets[id] = { kind: kind || type || 'video', hash: hash || null, name: name || '', duration: secToTicks(num(dur, 0)), w: w === undefined ? null : num(w, 0), h: h === undefined ? null : num(h, 0), fps: afps ? toFps(afps) : (afps === undefined ? null : 0), audio: audio === undefined ? null : audio, proxy: proxy || null, words: words || null, legacy: rest };
  }
  const tracks = (Array.isArray(p.tracks) ? p.tracks : []).map((t) => ({
    id: String(t.id || nextId('t')), kind: String(t.kind || 'main'),
    flags: { mute: !!t.mute, solo: !!t.solo, hide: !!t.hide, lock: !!t.lock },
    bus: t.bus ? JSON.parse(JSON.stringify(t.bus)) : null,
    items: (Array.isArray(t.clips) ? t.clips : []).map((c) => migrateItem(c, nextId)),
    legacy: Object.fromEntries(Object.entries(t).filter(([k]) => !['id', 'kind', 'clips', 'bus', 'mute', 'solo', 'hide', 'lock'].includes(k)))
  }));
  const markers = (Array.isArray(p.markers) ? p.markers : []).map((m) => (typeof m === 'number' ? { t: secToTicks(m) } : { ...m, t: secToTicks(num(m.t, 0)) }));
  const known = new Set(['v', 'id', 'name', 'ratio', 'fps', 'assets', 'tracks', 'markers', 'bg', 'master', 'scenes', 'created', 'updated']);
  return {
    v: 4, id: String(p.id || nextId('p')), name: p.name || 'Untitled', fps, canvas: { ...canvasFor(p.ratio), colorSpace: 'srgb' },
    assets, sequences: { main: { tracks } }, markers, variants: [],
    bg: p.bg || { type: 'blur', color: '#000000' }, master: p.master || null, scenes: p.scenes || {},
    created: p.created || 0, updated: p.updated || 0,
    legacy: { fromVersion: p.v || 2, ...Object.fromEntries(Object.entries(p).filter(([k]) => !known.has(k))) }
  };
}

const sec = (t) => ticksToSec(t);
const fpsLegacy = (f) => (f.den === 1 ? f.num : f.den === 1001 ? Math.round((f.num / f.den) * 1000) / 1000 : f.num / f.den);
function backKeys(a, durS) { return a.keys.map((k) => [durS > 0 ? Math.round((k.t / TPS / durS) * 1e6) / 1e6 : 0, k.value]); }

/** v4 -> the v2/v3 shape the current editor UI reads. Used while the UI still speaks v3. */
export function legacyView(p4) {
  const fromV = p4.legacy && p4.legacy.fromVersion === 2 ? 2 : 3;
  const out = { v: fromV, id: p4.id, name: p4.name, ratio: ratioIdFor(p4.canvas), fps: fpsLegacy(p4.fps),
    bg: p4.bg, assets: {}, tracks: [], markers: [], created: p4.created, updated: p4.updated };
  if (fromV === 3) { out.master = p4.master; out.scenes = p4.scenes; }
  for (const [id, a] of Object.entries(p4.assets)) {
    const o = { ...a.legacy }; if (a.kind) o.kind = a.kind; if (a.hash) o.hash = a.hash; if (a.name) o.name = a.name; o.dur = sec(a.duration);
    if (a.w !== null) o.w = a.w; if (a.h !== null) o.h = a.h; if (a.fps !== null) o.fps = a.fps === 0 ? 0 : fpsLegacy(a.fps); if (a.audio !== null) o.audio = a.audio; if (a.proxy) o.proxy = a.proxy; if (a.words) o.words = a.words; out.assets[id] = o;
  }
  for (const t of p4.sequences.main.tracks) {
    const tr = { id: t.id, kind: t.kind, clips: [], ...t.legacy };
    if (t.bus) tr.bus = t.bus;
    for (const f of ['mute', 'solo', 'hide', 'lock']) if (t.flags[f]) tr[f] = true;
    for (const it of t.items) {
      const durS = sec(it.duration), tf = it.transform, c = { ...it.legacy };
      delete c.kfScaleLinked; delete c.tfExtra; delete c.flip;
      c.id = it.id; c.type = TYPE_BACK[it.type] || it.type; c.start = sec(it.start); c.dur = durS;
      if (it.source) { c.assetId = it.source.assetId; c.in = sec(it.source.in); c.speed = it.source.timeMap.speed; if (it.source.timeMap.curve) c.sc = it.source.timeMap.curve.map((q) => [q[0], q[1]]); if (it.source.timeMap.reverse) c.rev = true; }
      c.vol = it.audio.gain; c.fadeIn = sec(it.audio.fades.in); c.fadeOut = sec(it.audio.fades.out); c.muted = it.audio.muted;
      c.blend = it.blend;
      const sx = typeof tf.scaleX === 'object' ? 1 : tf.scaleX, sy = typeof tf.scaleY === 'object' ? 1 : tf.scaleY;
      c.tf = { x: typeof tf.x === 'object' ? 0 : tf.x, y: typeof tf.y === 'object' ? 0 : tf.y, s: it.legacy.flip ? it.legacy.flip.s : Math.abs(sx), r: typeof tf.rotation === 'object' ? 0 : tf.rotation, o: typeof tf.opacity === 'object' ? 1 : tf.opacity, fx: it.legacy.flip ? it.legacy.flip.fx : sx < 0, fy: it.legacy.flip ? it.legacy.flip.fy : sy < 0, ...(it.legacy.tfExtra || {}) };
      c.kf = {};
      for (const [k, v4k] of Object.entries(KF_BACK)) if (typeof tf[v4k] === 'object') c.kf[k] = backKeys(tf[v4k], durS);
      if (typeof tf.scaleX === 'object') c.kf.s = backKeys(tf.scaleX, durS);
      if (it.crop) { const cv = (v) => (typeof v === 'number' ? v : 0); c.crop = { l: cv(it.crop.l), t: cv(it.crop.t), r: cv(it.crop.r), b: cv(it.crop.b) }; }
      if (it.linkId) c.linkId = it.linkId; if (it.groupId) c.groupId = it.groupId;
      tr.clips.push(c);
    }
    out.tracks.push(tr);
  }
  out.markers = p4.markers.map((m) => { const { t, ...r } = m; return Object.keys(r).length ? { ...r, t: sec(t) } : sec(t); });
  for (const [k, v] of Object.entries(p4.legacy || {})) if (k !== 'fromVersion') out[k] = v;
  return out;
}

/** Cheap structural check of a v4 project. Returns a list of problems (empty = valid). */
export function validateV4(p) {
  const bad = [];
  if (!p || p.v !== 4) return ['v must be 4'];
  if (!(p.fps && p.fps.num > 0 && p.fps.den > 0)) bad.push('fps must be {num,den}');
  if (!(p.canvas && p.canvas.w > 0 && p.canvas.h > 0)) bad.push('canvas missing');
  const ids = new Set();
  const tracks = p.sequences && p.sequences.main && p.sequences.main.tracks;
  if (!Array.isArray(tracks)) return bad.concat('sequences.main.tracks missing');
  for (const t of tracks) for (const it of t.items) {
    if (ids.has(it.id)) bad.push('duplicate id ' + it.id); ids.add(it.id);
    if (!Number.isInteger(it.start) || !Number.isInteger(it.duration)) bad.push(`item ${it.id}: start/duration must be integer ticks`);
    if (it.source && !p.assets[it.source.assetId]) bad.push(`item ${it.id}: unknown asset ${it.source.assetId}`);
    if (it.crop) { for (const k of ['l', 't', 'r', 'b']) { const v = it.crop[k]; if (typeof v === 'number' && !(v >= 0 && v <= 0.95)) bad.push(`item ${it.id}: crop.${k} out of range`); }
      const c = it.crop; if ([c.l, c.r, c.t, c.b].every((v) => typeof v === 'number' || v === undefined)) { if ((c.l || 0) + (c.r || 0) > 0.95 || (c.t || 0) + (c.b || 0) > 0.95) bad.push(`item ${it.id}: crop leaves less than 5% visible`); } }
    if (it.style) { const r = it.style.radius, w = it.style.borderWidth; if (typeof r === 'number' && !(r >= 0 && r <= 1)) bad.push(`item ${it.id}: style.radius out of range`); if (typeof w === 'number' && !(w >= 0 && w <= 200)) bad.push(`item ${it.id}: style.borderWidth out of range`); }
  }
  return bad;
}
