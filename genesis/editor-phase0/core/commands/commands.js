// @ts-check
/* The command set. Every edit is a command: UI, keyboard, assistant and macros all dispatch these (Part 5, rule 3).
 * A command = { label, prepare?(cmd, ctx) -> cmd (adds generated ids), coalesce?(cmd) -> key, apply(draft, cmd) }.
 * `apply` mutates the draft it is given; it must be deterministic and throw CommandError on bad input. */
import * as T from '../timeline/ops.js';
import { CommandError } from '../timeline/ops.js';
import * as Anim from '../anim/evaluate.js';

const fail = (m, c) => { throw new CommandError(m, c); };
const int = (v, name) => { if (!Number.isFinite(v)) fail(name + ' must be a number'); return Math.round(v); };
const FLAGS = ['mute', 'solo', 'hide', 'lock', 'magnet'];
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
/** Paths an item.set may write. Anything else must have its own command. */
const SETTABLE = [/^transform\.(x|y|scaleX|scaleY|rotation|anchorX|anchorY|opacity)$/, /^blend$/, /^audio\.(gain|pan|muted)$/, /^audio\.fades\.(in|out)$/, /^legacy\.[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/, /^source\.timeMap\.(reverse)$/, /^masks$/, /^linkId$/, /^groupId$/];

function setPath(obj, path, value) {
  const keys = path.split('.'); if (keys.some((k) => BAD_KEYS.has(k))) fail('Illegal path');
  let o = obj; for (let i = 0; i < keys.length - 1; i++) { if (o[keys[i]] === undefined || o[keys[i]] === null) o[keys[i]] = {}; o = o[keys[i]]; }
  o[keys[keys.length - 1]] = value;
}
const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

export const commands = {
  'project.rename': { label: 'Rename project', apply(p, c) { const n = String(c.name || '').trim(); if (!n) fail('Name required'); p.name = n.slice(0, 120); } },
  'project.setFps': { label: 'Change frame rate', apply(p, c) { if (!(c.fps && c.fps.num > 0 && c.fps.den > 0)) fail('fps must be {num,den}'); p.fps = { num: c.fps.num, den: c.fps.den }; } },
  'project.setCanvas': { label: 'Change canvas', apply(p, c) { if (!(c.w > 0 && c.h > 0)) fail('canvas size required'); p.canvas.w = Math.round(c.w); p.canvas.h = Math.round(c.h); } },

  /** F159 / F160: canvas background. {type:'color',color:'#rrggbb'} | {type:'blur',blur:0..1} | {type:'image',assetId} */
  'project.setBackground': { label: 'Change background', coalesce: (c) => 'bg:' + (c.background && c.background.type),
    apply(p, c) {
      const b = c.background; if (!b || !['color', 'blur', 'image'].includes(b.type)) fail('Unknown background type');
      if (b.type === 'color' && !/^#[0-9a-fA-F]{6}$/.test(b.color || '')) fail('Colour must look like #1a2b3c');
      if (b.type === 'blur') { const v = Number(b.blur ?? 0.5); if (!(v >= 0 && v <= 1)) fail('Blur must be between 0 and 1'); }
      if (b.type === 'image') { const a = p.assets[b.assetId]; if (!a || a.kind !== 'image') fail('Background image must be an image in the project', 'missing'); }
      p.background = b.type === 'blur' ? { type: 'blur', blur: Number(b.blur ?? 0.5) } : b.type === 'image' ? { type: 'image', assetId: b.assetId } : { type: 'color', color: b.color };
    } },
  /** F149: edit text on the canvas. Text content lives in legacy.text until the text model moves over (Phase 3). */
  'text.set': { label: 'Edit text', coalesce: (c) => 'text:' + c.itemId,
    apply(p, c) {
      const { item } = T.need(p, c.itemId); if (item.type !== 'text') fail('Not a text clip', 'incompatible');
      const str = String(c.text ?? '').slice(0, 2000); item.legacy = item.legacy || {}; item.legacy.text = { ...(item.legacy.text || {}), str};
    } },
  'asset.add': { label: 'Add media', apply(p, c) { if (!c.id || !c.asset) fail('id and asset required'); if (p.assets[c.id]) fail('Duplicate asset ' + c.id, 'duplicate'); p.assets[c.id] = c.asset; } },
  'asset.remove': { label: 'Remove media', apply(p, c) {
    for (const t of T.tracksOf(p)) for (const it of t.items) if (it.source && it.source.assetId === c.id) fail('Media is still used by ' + it.id, 'in-use');
    delete p.assets[c.id]; } },

  'clip.add': { label: 'Add clip', prepare: (c, ctx) => ({ ...c, item: { ...c.item, id: c.item.id || ctx.id('c') } }), apply(p, c) { T.addItem(p, c.trackId, c.item); } },
  'clip.split': { label: 'Split clip', prepare: (c, ctx) => ({ ...c, newId: c.newId || ctx.id('c') }), apply(p, c) { T.split(p, c.itemId, int(c.at, 'at'), c.newId); } },
  'clip.splitAll': { label: 'Split all tracks', apply(p, c) {
      const at = int(c.at, 'at'); let n = 0;
      for (const t of T.tracksOf(p).slice()) for (const it of t.items.slice()) if (!t.flags.lock && at > it.start && at < T.itemEnd(it)) { T.split(p, it.id, at, 'sp_' + c.at + '_' + it.id); n++; }
      if (!n) fail('Nothing to split at the playhead', 'range'); } },
  'clip.trim': { label: 'Trim clip', coalesce: (c) => 'trim:' + c.itemId + ':' + c.edge, apply(p, c) { T.trim(p, c.itemId, c.edge, int(c.to, 'to'), { ripple: !!c.ripple }); } },
  'clip.move': { label: 'Move clip', prepare: (c, ctx) => ({ ...c, laneId: c.laneId || ctx.id('t') }), coalesce: (c) => 'move:' + c.itemId,
    apply(p, c) { T.move(p, c.itemId, { trackId: c.trackId, start: int(c.start, 'start'), laneId: c.laneId }); } },
  'clip.delete': { label: 'Delete clip', apply(p, c) { T.remove(p, c.itemId, { ripple: !!c.ripple, withLinked: !!c.withLinked }); } },
  'clip.deleteMany': { label: 'Delete clips', apply(p, c) { if (!Array.isArray(c.itemIds) || !c.itemIds.length) fail('Nothing selected'); for (const id of c.itemIds) T.remove(p, id, { ripple: !!c.ripple }); } },
  'clip.duplicate': { label: 'Duplicate clip', prepare: (c, ctx) => ({ ...c, newId: c.newId || ctx.id('c'), laneId: c.laneId || ctx.id('t') }),
    apply(p, c) {
      const { item, track } = T.need(p, c.itemId), copy = JSON.parse(JSON.stringify(item)); copy.id = c.newId; copy.linkId = null;
      const at = c.at !== undefined ? int(c.at, 'at') : T.itemEnd(item); copy.start = at;
      if (T.isMagnetic(track)) { track.items.push(copy); T.normalize(p); return; }
      let dest = track; if (T.overlaps(dest, at, copy.duration)) { dest = { id: c.laneId, kind: track.kind, flags: { mute: false, solo: false, hide: false, lock: false }, bus: null, items: [], legacy: {} }; T.tracksOf(p).push(dest); }
      dest.items.push(copy); T.normalize(p); } },
  /** F150: bring forward / send backward / to front / to back (op = forward | backward | front | back) */
  'layer.order': { label: 'Change layer order', prepare: (c, ctx) => ({ ...c, laneId: c.laneId || ctx.id('t') }), apply(p, c) { T.reorder(p, c.itemId, c.op, c.laneId); } },
  /** F175: crop as fractions removed from each side of the SOURCE: {l,t,r,b}, at least 5% must stay visible. */
  'crop.set': { label: 'Crop', coalesce: (c) => 'crop:' + c.itemId, apply(p, c) {
    const { item } = T.need(p, c.itemId), n = { l: 0, t: 0, r: 0, b: 0 }, k = c.crop || {};
    for (const s of ['l', 't', 'r', 'b']) { const v = k[s] ?? 0; if (!(v >= 0 && v <= 0.95)) fail('Crop values must be between 0 and 0.95'); n[s] = Math.round(v * 1e6) / 1e6; }
    if (n.l + n.r > 0.95 || n.t + n.b > 0.95) fail('Crop must leave at least 5% of the picture', 'range');
    if (item.type !== 'video' && item.type !== 'image') fail('Only pictures can be cropped', 'incompatible'); item.crop = n; } },
  'crop.reset': { label: 'Reset crop', apply(p, c) { const { item } = T.need(p, c.itemId); delete item.crop; } },
  'crop.aspect': { label: 'Crop to ratio', apply(p, c) {
    const { item } = T.need(p, c.itemId), a = item.source && p.assets[item.source.assetId]; if (!a || !(a.w > 0 && a.h > 0)) fail('Unknown picture size');
    const [rw, rh] = c.ratio || []; if (!(rw > 0 && rh > 0)) fail('ratio must be [w,h]');
    const tr = rw / rh, sr = a.w / a.h; let n = { l: 0, t: 0, r: 0, b: 0 };
    if (Math.abs(tr - sr) >= 1e-3) { if (tr < sr) { const k = (1 - tr / sr) / 2; n = { l: k, t: 0, r: k, b: 0 }; } else { const k = (1 - sr / tr) / 2; n = { l: 0, t: k, r: 0, b: k }; } }
    if (n.l + n.r > 0.95 || n.t + n.b > 0.95) fail('That ratio would crop too much', 'range'); item.crop = n; } },
  /** F184: rounded corners and border. radius 0..1 (1 = fully round, of half the shorter side), borderWidth in canvas pixels, borderColor '#rrggbb'. */
  'style.set': { label: 'Border and corners', coalesce: (c) => 'style:' + c.itemId, apply(p, c) {
    const { item } = T.need(p, c.itemId), n = { ...(item.style || {}) };
    if (c.radius !== undefined) { if (!(c.radius >= 0 && c.radius <= 1)) fail('Radius must be between 0 and 1'); n.radius = c.radius; }
    if (c.borderWidth !== undefined) { if (!(c.borderWidth >= 0 && c.borderWidth <= 200)) fail('Border width must be between 0 and 200'); n.borderWidth = c.borderWidth; }
    if (c.borderColor !== undefined) { if (!/^#[0-9a-fA-F]{6}$/.test(c.borderColor)) fail('Colour must look like #1a2b3c'); n.borderColor = c.borderColor; }
    if (!['video', 'image', 'text', 'sticker', 'shape'].includes(item.type)) fail('This clip type has no border', 'incompatible'); item.style = n; } },
  'clip.speed': { label: 'Change speed', coalesce: (c) => 'speed:' + c.itemId, apply(p, c) { T.setSpeed(p, c.itemId, Number(c.speed), { max: c.max }); } },
  'clip.setDuration': { label: 'Set duration', apply(p, c) { const { item } = T.need(p, c.itemId); T.trim(p, c.itemId, 'end', item.start + int(c.duration, 'duration')); } },
  'clip.disable': { label: 'Disable clip', apply(p, c) { const { item } = T.need(p, c.itemId); item.disabled = !!c.disabled; } },

  /** Generic property write for sliders and panels (whitelisted paths). Coalesces while dragging. */
  'item.set': { label: 'Edit clip', coalesce: (c) => 'set:' + c.itemId + ':' + c.path,
    apply(p, c) {
      if (!SETTABLE.some((re) => re.test(String(c.path)))) fail('Property not editable: ' + c.path, 'forbidden');
      const { item } = T.need(p, c.itemId); setPath(item, c.path, c.value); } },
  'keyframe.set': { label: 'Set keyframe', coalesce: (c) => 'kf:' + c.itemId + ':' + c.path + ':' + c.t,
    apply(p, c) {
      if (!/^(transform|crop|style)\.(?!borderColor)[A-Za-z]+$/.test(c.path)) fail('Not animatable: ' + c.path, 'forbidden');
      const { item } = T.need(p, c.itemId), t = int(c.t, 't'); if (t < 0 || t > item.duration) fail('Keyframe outside the clip', 'range');
      const cur = getPath(item, c.path) ?? (/^(crop|style)\./.test(c.path) ? 0 : undefined); if (cur === undefined) fail('Unknown property ' + c.path);
      const keys = Anim.isAnimated(cur) ? cur.keys.slice() : [{ t: 0, value: cur, ease: [0.25, 0.1, 0.25, 1] }];
      const i = keys.findIndex((k) => k.t === t), key = { t, value: Number(c.value), ease: c.ease || (i >= 0 ? keys[i].ease : [0.25, 0.1, 0.25, 1]) };
      if (i >= 0) keys[i] = key; else keys.push(key);
      keys.sort((a, b) => a.t - b.t); setPath(item, c.path, { keys }); } },
  'keyframe.remove': { label: 'Remove keyframe', apply(p, c) {
    const { item } = T.need(p, c.itemId), cur = getPath(item, c.path); if (!Anim.isAnimated(cur)) fail('Not animated');
    const keys = cur.keys.filter((k) => k.t !== int(c.t, 't')); if (keys.length === cur.keys.length) fail('No keyframe there', 'missing');
    setPath(item, c.path, keys.length > 1 ? { keys } : keys.length === 1 ? keys[0].value : getPath(item, c.path).keys[0].value); } },

  'effect.add': { label: 'Add effect', prepare: (c, ctx) => ({ ...c, effect: { ...c.effect, id: c.effect.id || ctx.id('fx') } }),
    apply(p, c) { const { item } = T.need(p, c.itemId); item.effects.push({ version: 1, params: {}, enabled: true, ...c.effect }); } },
  'effect.remove': { label: 'Remove effect', apply(p, c) { const { item } = T.need(p, c.itemId), n = item.effects.length; item.effects = item.effects.filter((e) => e.id !== c.effectId); if (item.effects.length === n) fail('No such effect', 'missing'); } },
  'effect.param': { label: 'Edit effect', coalesce: (c) => 'fxp:' + c.itemId + ':' + c.effectId + ':' + c.param,
    apply(p, c) { const { item } = T.need(p, c.itemId), e = item.effects.find((x) => x.id === c.effectId); if (!e) fail('No such effect', 'missing'); if (BAD_KEYS.has(c.param)) fail('Illegal'); e.params[c.param] = c.value; } },
  'effect.toggle': { label: 'Toggle effect', apply(p, c) { const { item } = T.need(p, c.itemId), e = item.effects.find((x) => x.id === c.effectId); if (!e) fail('No such effect', 'missing'); e.enabled = !!c.enabled; } },

  'track.add': { label: 'Add track', prepare: (c, ctx) => ({ ...c, trackId: c.trackId || ctx.id('t') }),
    apply(p, c) { if (T.tracksOf(p).some((t) => t.id === c.trackId)) fail('Duplicate track', 'duplicate');
      const tr = { id: c.trackId, kind: String(c.kind), flags: { mute: false, solo: false, hide: false, lock: false }, bus: null, items: [], legacy: {}, keep: true };
      const i = c.index === undefined ? T.tracksOf(p).length : Math.max(0, Math.min(T.tracksOf(p).length, c.index)); T.tracksOf(p).splice(i, 0, tr); } },
  'track.remove': { label: 'Remove track', apply(p, c) { const t = T.needTrack(p, c.trackId); if (t.kind === 'main') fail('The main track cannot be removed'); p.sequences.main.tracks = p.sequences.main.tracks.filter((x) => x !== t); } },
  'track.flag': { label: 'Change track', apply(p, c) { if (!FLAGS.includes(c.flag)) fail('Unknown flag'); T.needTrack(p, c.trackId).flags[c.flag] = !!c.value; T.normalize(p); } },

  'marker.add': { label: 'Add marker', apply(p, c) { p.markers.push({ t: int(c.t, 't'), ...(c.name ? { name: String(c.name) } : {}) }); p.markers.sort((a, b) => a.t - b.t); } },
  'marker.remove': { label: 'Remove marker', apply(p, c) { const n = p.markers.length; p.markers = p.markers.filter((m) => m.t !== int(c.t, 't')); if (p.markers.length === n) fail('No marker there', 'missing'); } }
};
