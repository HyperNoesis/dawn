/* Genesis Editor: the rooms a take can be moved into (W4). Built-in room photos plus the Studio scene library.
   list() -> [{ id, name, image }]; blobOf(id) -> Promise<Blob> (the room photo). No model names, nothing generated here. */
(function (root) {
  'use strict';
  const BUILTIN = [
    ['podcast-studio', 'Podcast Studio'], ['corporate-office', 'Corporate Office'], ['newsroom', 'Newsroom'], ['classroom', 'Classroom'], ['outdoor', 'Outdoor'],
    ['interview-studio', 'Interview Studio'], ['moody-blue-backdrop', 'Moody Blue Backdrop'], ['concrete-studio', 'Concrete Studio'], ['broadcast-wall', 'Broadcast Wall'],
    ['brick-podcast-room', 'Brick Podcast Room'], ['color-backdrop-studio', 'Colour Backdrop'], ['gear-room', 'Gear Room']
  ].map((r) => ({ id: r[0], name: r[1], image: 'assets/environments/' + r[0] + '.jpg' }));
  let libP = null;
  function load() {
    if (root.VS && root.VS.SCENE_LIBRARY) return Promise.resolve();
    return libP || (libP = new Promise((res) => { const s = root.document.createElement('script'); s.src = 'js/providers/scene-library.js'; s.onload = () => res(); s.onerror = () => res(); root.document.head.appendChild(s); }));
  }
  function list() {
    const lib = ((root.VS && root.VS.SCENE_LIBRARY) || []).filter((s) => s && s.id && s.image).map((s) => ({ id: s.id, name: s.name || s.id, image: s.image }));
    const seen = new Set(); return lib.concat(BUILTIN).filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
  }
  const find = (id) => list().find((r) => r.id === id) || null;
  /* Custom Studio backgrounds (data URLs saved by Studio / the Editor) are rooms too. */
  function custom(id) {
    try { const e = (JSON.parse(root.localStorage.getItem('vs_custom_environments') || '[]') || []).find((x) => x.id === id); return e && e.dataUrl ? { id, name: e.name || 'My background', image: e.dataUrl } : null; } catch (_) { return null; }
  }
  async function blobOf(id) {
    await load(); const r = find(id) || custom(id); if (!r) throw new Error('That room is not available any more');
    const resp = await fetch(r.image); if (!resp.ok) throw new Error('The room picture could not be loaded'); return resp.blob();
  }
  root.EdRooms = { list, find, load, blobOf, custom };
  if (typeof module !== 'undefined') module.exports = root.EdRooms;
})(typeof window !== 'undefined' ? window : globalThis);
