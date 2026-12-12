/**
 * Patch recorder. Edit a project in place through a recording proxy and get back the patches that
 * describe the change, plus the inverse patches that undo it. No snapshots, no copies of the project.
 *
 * Patch:  { op: 'set' | 'del', path: (string|number)[], value?: any }
 * Rules for recipes (command handlers):
 *  - Mutate only through the draft you are given. Do not keep a reference to a nested draft object
 *    across an array splice or sort: its recorded path would be stale. Look the object up again.
 *  - Values you assign are copied (JSON) so later edits cannot change a stored patch.
 */
const RAW = Symbol('raw');
const isObj = (v) => v !== null && typeof v === 'object';
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const unwrap = (v) => (isObj(v) && v[RAW] ? v[RAW] : v);

function wrap(target, path, rec) {
  return new Proxy(target, {
    get(t, k, r) {
      if (k === RAW) return t;
      const v = Reflect.get(t, k, r);
      if (typeof k === 'symbol' || !isObj(v)) return v;
      return wrap(v, path.concat(Array.isArray(t) && /^\d+$/.test(k) ? Number(k) : k), rec);
    },
    set(t, k, value) {
      if (typeof k === 'symbol') return Reflect.set(t, k, value);
      const key = Array.isArray(t) && /^\d+$/.test(k) ? Number(k) : k;
      const had = Object.prototype.hasOwnProperty.call(t, k);
      const old = t[k];
      const v = unwrap(value);
      if (had && old === v) return true;                       // no change, no patch
      rec.push({ op: 'set', path: path.concat(key), value: clone(v) }, had ? { op: 'set', path: path.concat(key), value: clone(old) } : { op: 'del', path: path.concat(key) });
      t[k] = v;
      return true;
    },
    deleteProperty(t, k) {
      if (typeof k === 'symbol') return Reflect.deleteProperty(t, k);
      if (!Object.prototype.hasOwnProperty.call(t, k)) return true;
      const key = Array.isArray(t) && /^\d+$/.test(k) ? Number(k) : k;
      rec.push({ op: 'del', path: path.concat(key) }, { op: 'set', path: path.concat(key), value: clone(t[k]) });
      delete t[k];
      return true;
    }
  });
}

/**
 * Run `recipe(draft)` against `base`, mutating it in place.
 * If the recipe throws, the base is restored and the error rethrown.
 * @returns {{patches: object[], inverse: object[], result: any}}
 */
export function produce(base, recipe) {
  const forward = [], back = [];
  const rec = { push(f, b) { forward.push(f); back.push(b); } };
  let result;
  try { result = recipe(wrap(base, [], rec)); } catch (e) { applyPatches(base, back.reverse()); throw e; }
  return { patches: forward, inverse: back.reverse(), result };
}

/** Apply patches in order. Mutates `base`. */
export function applyPatches(base, patches) {
  for (const p of patches) {
    let o = base;
    for (let i = 0; i < p.path.length - 1; i++) o = o[p.path[i]];
    const k = p.path[p.path.length - 1];
    if (p.op === 'set') {
      if (Array.isArray(o) && k === 'length') o.length = p.value; else o[k] = clone(p.value);
    } else if (p.op === 'del') {
      if (Array.isArray(o) && typeof k === 'number') { if (k === o.length - 1) o.length = k; else delete o[k]; } else delete o[k];
    } else throw new Error('unknown patch op ' + p.op);
  }
  return base;
}

export const cloneValue = clone;
