// @ts-check
/* Plugin format (Part 5 §7): panel, sliders and keyframes are generated from the manifest. */
import { valueAt as evalAnimatable } from '../../core/anim/evaluate.js';
const TYPES = new Set(['effect', 'transition', 'filter', 'text-template']);
const PARAM = new Set(['float', 'int', 'bool', 'color', 'enum']);
export function validatePlugin(m) {
  const bad = [];
  if (!m || typeof m !== 'object') return ['manifest must be an object'];
  if (!/^[a-z]+\.[a-z0-9-]+$/.test(m.id || '')) bad.push('id must look like fx.rgb-split');
  if (!Number.isInteger(m.version) || m.version < 1) bad.push('version must be a positive integer');
  if (!TYPES.has(m.type)) bad.push('unknown type ' + m.type);
  if (!m.name) bad.push('name missing');
  const ids = new Set();
  for (const p of m.params || []) {
    if (!p.id || ids.has(p.id)) bad.push('param id missing or duplicated: ' + p.id); ids.add(p.id);
    if (!PARAM.has(p.type)) bad.push(`param ${p.id}: bad type ${p.type}`);
    if (p.type === 'float' || p.type === 'int') { if (!(p.min <= p.default && p.default <= p.max)) bad.push(`param ${p.id}: default outside min/max`); }
  }
  if (!Array.isArray(m.passes) || !m.passes.length) bad.push('at least one pass required');
  else m.passes.forEach((s, i) => { if (!s.glsl && !s.wgsl) bad.push(`pass ${i}: needs glsl or wgsl`); });
  return bad;
}
export const defaultParams = (m) => Object.fromEntries((m.params || []).map((p) => [p.id, p.default]));
/** Resolve an item's effect instance to concrete numbers at clip-local tick t (clamped to min/max). */
export function resolveParams(manifest, inst, t) {
  const out = {};
  for (const p of manifest.params || []) {
    let v = inst && inst.params && p.id in inst.params ? inst.params[p.id] : p.default;
    if (p.animatable) v = evalAnimatable(v, t);
    if (typeof v === 'number' && p.min !== undefined) v = Math.min(p.max, Math.max(p.min, v));
    out[p.id] = v;
  }
  return out;
}
/** UI schema generated from a manifest: no per-effect editor code. */
export const panelSchema = (m) => (m.params || []).map((p) => ({ id: p.id, label: p.label || p.id, control: p.type === 'float' || p.type === 'int' ? 'slider' : p.type === 'bool' ? 'toggle' : p.type, min: p.min, max: p.max, keyframeable: !!p.animatable }));
export class Registry {
  constructor() { this.m = new Map(); }
  add(manifest) { const bad = validatePlugin(manifest); if (bad.length) throw new Error('Invalid plugin ' + (manifest && manifest.id) + ': ' + bad.join('; ')); this.m.set(manifest.id, manifest); return this; }
  get(id) { return this.m.get(id) || null; }
  list(type) { return [...this.m.values()].filter((x) => !type || x.type === type); }
}
