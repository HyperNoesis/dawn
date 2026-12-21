/* Step 4.15 F573: several brands. Pure: storage is passed in, so it runs in Node.
   The first brand ("main") keeps the old keys, so a kit saved before this step is the first brand, unchanged.
   Another brand's kit is `genesis.brandkit.<id>` and its logo, intro and outro are stored under `<id>:logo` etc. in the same media store. */
(function (root) {
  'use strict';
  const LIST = 'genesis.brands', KIT = 'genesis.brandkit', SLOTS = ['logo', 'intro', 'outro'], MAX = 10, MAIN = 'main';
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 30);

  function brands(store) {
    let st; try { st = JSON.parse(store.getItem(LIST) || 'null'); } catch (_) { st = null; }
    if (!st || !Array.isArray(st.list) || !st.list.length || !st.list.some((b) => b.id === MAIN)) st = { active: MAIN, list: [{ id: MAIN, name: 'My brand' }].concat((st && Array.isArray(st.list) ? st.list : []).filter((b) => b && b.id !== MAIN && b.name)) };
    if (!st.list.some((b) => b.id === st.active)) st.active = MAIN;
    const write = () => { store.setItem(LIST, JSON.stringify(st)); };
    const nameTaken = (n, except) => st.list.some((b) => b.id !== except && b.name.toLowerCase() === n.toLowerCase());
    const api = {
      list: () => st.list.map((b) => ({ id: b.id, name: b.name })),
      active: () => st.active,
      activeName: () => st.list.find((b) => b.id === st.active).name,
      kitKey: (id) => (id === MAIN ? KIT : KIT + '.' + id),
      slotKey: (id, slot) => (id === MAIN ? slot : id + ':' + slot),
      setActive(id) { if (!st.list.some((b) => b.id === id)) return false; st.active = id; write(); return true; },
      /* returns { id } or { error } */
      add(name, newId) {
        const n = clean(name); if (!n) return { error: 'Give the brand a name.' };
        if (st.list.length >= MAX) return { error: 'You can keep up to ' + MAX + ' brands.' };
        if (nameTaken(n)) return { error: 'You already have a brand called ' + n + '.' };
        const id = String(newId || ('b' + Date.now().toString(36))).replace(/[^a-z0-9]/gi, '').slice(0, 12) || ('b' + Date.now().toString(36));
        if (st.list.some((b) => b.id === id)) return { error: 'Try again.' };
        st.list.push({ id, name: n }); st.active = id; write(); return { id };
      },
      rename(id, name) {
        const n = clean(name), b = st.list.find((x) => x.id === id); if (!b) return { error: 'No such brand.' }; if (!n) return { error: 'Give the brand a name.' };
        if (nameTaken(n, id)) return { error: 'You already have a brand called ' + n + '.' };
        b.name = n; write(); return { id };
      },
      /* The first brand cannot be deleted. Returns the storage keys the caller must erase: { kit, slots } */
      remove(id) {
        if (id === MAIN) return { error: 'The first brand stays. You can rename it or change what is in it.' };
        const i = st.list.findIndex((b) => b.id === id); if (i < 0) return { error: 'No such brand.' };
        st.list.splice(i, 1); if (st.active === id) st.active = MAIN; write();
        return { kit: KIT + '.' + id, slots: SLOTS.map((s) => id + ':' + s) };
      },
    };
    return api;
  }
  const api = { brands, clean, MAIN, SLOTS, MAX };
  root.EdBrands = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
