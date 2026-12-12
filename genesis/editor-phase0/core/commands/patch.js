// @ts-check
/* Minimal JSON patches with inverses (Part 5, section 5). Pure.
 * op: { op:'replace'|'add'|'remove', path:(string|number)[], value? }.  Arrays are diffed per index only when both sides have the
 * same length and the same id order; otherwise the whole array is replaced (small: one track's items). Unchanged subtrees keep
 * their identity after applyPatches, so diffing a later state against an earlier one is cheap. */

const isObj = (v) => v !== null && typeof v === 'object';
const deep = (v) => (isObj(v) ? JSON.parse(JSON.stringify(v)) : v);
const sameIds = (a, b) => a.every((x, i) => (isObj(x) && isObj(b[i]) ? x.id === b[i].id : !isObj(x) && !isObj(b[i])));

/** @returns {{patches:any[], inverse:any[]}}  inverse is ready to apply in the listed order. */
export function diff(before, after) {
  const patches = [], inv = [];
  (function walk(a, b, path) {
    if (a === b) return;
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && sameIds(a, b)) { for (let i = 0; i < a.length; i++) walk(a[i], b[i], path.concat(i)); return; }
    if (isObj(a) && isObj(b) && !Array.isArray(a) && !Array.isArray(b)) {
      for (const k of Object.keys(a)) if (!(k in b)) { patches.push({ op: 'remove', path: path.concat(k) }); inv.push({ op: 'add', path: path.concat(k), value: deep(a[k]) }); }
      for (const k of Object.keys(b)) {
        if (!(k in a)) { patches.push({ op: 'add', path: path.concat(k), value: deep(b[k]) }); inv.push({ op: 'remove', path: path.concat(k) }); }
        else walk(a[k], b[k], path.concat(k));
      }
      return;
    }
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    patches.push({ op: 'replace', path, value: deep(b) }); inv.push({ op: 'replace', path, value: deep(a) });
  })(before, after, []);
  return { patches, inverse: inv.reverse() };
}

/** Apply patches without mutating `base`; copies only along changed paths. */
export function applyPatches(base, patches) {
  let root = base;
  for (const p of patches) root = applyOne(root, p.path, 0, p);
  return root;
}
function applyOne(node, path, i, p) {
  if (i === path.length) return p.op === 'remove' ? undefined : deep(p.value);
  const key = path[i], last = i === path.length - 1;
  const copy = Array.isArray(node) ? node.slice() : { ...node };
  if (last && p.op === 'remove') { if (Array.isArray(copy)) copy.splice(key, 1); else delete copy[key]; return copy; }
  if (last && p.op === 'add' && Array.isArray(copy)) { copy.splice(key, 0, deep(p.value)); return copy; }
  copy[key] = applyOne(node[key], path, i + 1, p);
  return copy;
}
