/* Moving rooms: download once, keep on the phone, play from the saved copy. */
(function () {
  'use strict';
  const V = window.VS = window.VS || {}, urls = new Map();
  V.roomMedia = (slug) => {
    if (!urls.has(slug)) urls.set(slug, (async () => {
      const path = 'assets/videorooms/' + slug + '.mp4';
      let store = null; try { store = await caches.open('genesis-room-media-v2'); } catch (e) {}
      let res = store && await store.match(path);
      if (!res) {
        res = await fetch(path);
        if (res.status !== 200) throw new Error('This moving room did not download. Check your connection.');
        if (store) await store.put(path, res.clone()).catch(() => {});
      }
      return URL.createObjectURL(await res.blob());
    })().catch((e) => { urls.delete(slug); throw e; }));
    return urls.get(slug);
  };
})();
