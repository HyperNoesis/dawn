// Autosaved projects plus their media, in IndexedDB. Each tab edits one project.
import { projectFromClips } from './shell-logic.js';
import { orphans } from './projects-logic.js';
const read = () => { try { return localStorage.getItem('ed-project'); } catch { return null; } };
// Fixed for the life of the page, so a late save can never land in another project.
export const current = read() || 'last'; // 'last' is the project saved before there was a list
export function switchTo(id) { localStorage.setItem('ed-project', id); location.reload(); }
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('genesis-ed-shell', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('project'); r.result.createObjectStore('media'); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), r = fn(t.objectStore(store));
    t.oncomplete = () => { db.close(); res(r.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); };
  });
}
const get = key => tx('project', 'readonly', s => s.get(key));
export const meta = async id => ({ name: 'Untitled', fps: 30, updated: 0, trashed: null, ...await get('meta:' + id) });
export const setMeta = async (id, change) => {
  const m = { ...await meta(id), ...change };
  await tx('project', 'readwrite', s => s.put(m, 'meta:' + id));
};
export const saveProject = async p => {
  const m = { ...await meta(current), updated: Date.now() };
  await tx('project', 'readwrite', s => { s.put(p, current); return s.put(m, 'meta:' + current); });
};
export async function loadProject() {
  const p = await get(current); if (p) return p;
  if (!await get('meta:' + current)) return undefined;
  const empty = projectFromClips([]); empty.fps = { num: (await meta(current)).fps, den: 1 };
  return empty;
}
export const saveMedia = (id, blob) => tx('media', 'readwrite', s => s.put(blob, id));
export const loadMedia = id => tx('media', 'readonly', s => s.get(id));
export async function listProjects() {
  const keys = await tx('project', 'readonly', s => s.getAllKeys());
  const ids = [...new Set(keys.map(k => k.replace(/^meta:/, '')))];
  return Promise.all(ids.map(async id => ({ id, ...await meta(id), state: await get(id) })));
}
export const mediaSize = async state => {
  const blobs = await Promise.all(Object.keys(state?.assets || {}).map(loadMedia));
  return blobs.reduce((n, b) => n + (b?.size || 0), 0);
};
export async function purge(id) {
  const all = await listProjects();
  const dead = orphans(all.find(p => p.id === id)?.state, all.filter(p => p.id !== id).map(p => p.state));
  await tx('media', 'readwrite', s => { dead.forEach(m => s.delete(m)); return s.count(); });
  await tx('project', 'readwrite', s => { s.delete(id); return s.delete('meta:' + id); });
}
