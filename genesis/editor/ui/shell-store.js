// One autosaved project plus its media, in IndexedDB.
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
export const saveProject = p => tx('project', 'readwrite', s => s.put(p, 'last'));
export const loadProject = () => tx('project', 'readonly', s => s.get('last'));
export const saveMedia = (id, blob) => tx('media', 'readwrite', s => s.put(blob, id));
export const loadMedia = id => tx('media', 'readonly', s => s.get(id));
