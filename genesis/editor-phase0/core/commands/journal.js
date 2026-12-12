// @ts-check
/* Crash journal. Entries are RESOLVED commands (ids already generated), so replay is deterministic.
 * A journal = { base: project snapshot, seq, entries: [{k:'cmd'|'tx'|'undo'|'redo', ...}] }.
 * The memory journal is used in tests; idbJournal adapts any IndexedDB-like store ({get,put,delete} returning promises). */
export function createMemoryJournal() {
  let data = null;
  return {
    start(base) { data = { base: JSON.parse(JSON.stringify(base)), entries: [] }; },
    append(entry) { if (data) data.entries.push(JSON.parse(JSON.stringify(entry))); },
    /** Compact: new base, drop entries (call every N edits and on save). */
    checkpoint(base) { data = { base: JSON.parse(JSON.stringify(base)), entries: [] }; },
    read() { return data ? JSON.parse(JSON.stringify(data)) : null; },
    clear() { data = null; }
  };
}
/** @param {{get:(k:string)=>Promise<any>, put:(k:string,v:any)=>Promise<any>, delete:(k:string)=>Promise<any>}} store */
export function createStoreJournal(store, key = 'journal') {
  let data = null, chain = Promise.resolve();
  const flush = () => { const snap = data; chain = chain.then(() => (snap ? store.put(key, snap) : store.delete(key))).catch(() => {}); return chain; };
  return {
    start(base) { data = { base: JSON.parse(JSON.stringify(base)), entries: [] }; return flush(); },
    append(entry) { if (data) { data.entries.push(JSON.parse(JSON.stringify(entry))); return flush(); } },
    checkpoint(base) { data = { base: JSON.parse(JSON.stringify(base)), entries: [] }; return flush(); },
    async load() { data = await store.get(key) || null; return data; },
    read() { return data ? JSON.parse(JSON.stringify(data)) : null; },
    clear() { data = null; return flush(); },
    whenIdle: () => chain
  };
}
