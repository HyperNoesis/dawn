// @ts-check
/* Plugin manifest check (Part 5, section 7). The panel, sliders, keyframes and preview tile are generated from the manifest,
 * so a malformed one must be rejected before it reaches the UI or the GPU. Pure. */
const TYPES = new Set(['effect', 'transition', 'filter', 'text-template']);
const PTYPES = new Set(['float', 'int', 'bool', 'color', 'choice']);
export function validateManifest(m) {
  const bad = [];
  if (!m || typeof m !== 'object') return ['manifest must be an object'];
  if (!/^[a-z][a-z0-9]*(\.[a-z0-9-]+)+$/.test(m.id || '')) bad.push('id must look like fx.rgb-split');
  if (!Number.isInteger(m.version) || m.version < 1) bad.push('version must be a positive integer');
  if (!TYPES.has(m.type)) bad.push('unknown type ' + m.type);
  if (!m.name) bad.push('name required');
  if (!['low', 'medium', 'high'].includes(m.cost)) bad.push('cost must be low, medium or high');
  if (!m.licence) bad.push('licence required (record where the shader came from)');
  const ids = new Set();
  for (const p of m.params || []) {
    if (!/^[a-z][A-Za-z0-9]*$/.test(p.id || '')) bad.push('bad param id ' + p.id); if (ids.has(p.id)) bad.push('duplicate param ' + p.id); ids.add(p.id);
    if (!PTYPES.has(p.type)) bad.push(`param ${p.id}: unknown type ${p.type}`);
    if (p.type === 'float' || p.type === 'int') { if (!(p.min <= p.default && p.default <= p.max)) bad.push(`param ${p.id}: default outside min..max`); }
    if (p.type === 'choice' && !(Array.isArray(p.options) && p.options.length)) bad.push(`param ${p.id}: options required`);
  }
  if (!Array.isArray(m.passes) || !m.passes.length || m.passes.some((x) => !x.glsl && !x.wgsl)) bad.push('at least one pass with glsl or wgsl');
  return bad;
}
/** Parameter values for a layer effect: manifest defaults overridden by project values, clamped. */
export function resolveParams(manifest, values = {}) {
  const out = {}; for (const p of manifest.params) { let v = values[p.id] === undefined ? p.default : values[p.id]; if (p.type === 'float' || p.type === 'int') v = Math.min(p.max, Math.max(p.min, Number(v))); out[p.id] = v; } return out;
}
