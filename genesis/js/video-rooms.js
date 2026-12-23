/* Video rooms: a short muted loop behind the person. Videos stay on this device (IndexedDB).
   app.js gives a host: add(id, posterImage, name), select(id), selected(). */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {}, DB = 'genesis-video-rooms', MAX = 60 * 1024 * 1024;
  const players = new Map();
  let host = null;
  const BUILTIN = [['abyss-throne', 'Abyss Throne (moving)'], ['golden-shore', 'Golden Shore (moving)'], ['living-wave', 'Living Wave (moving)'], ['world-atrium', 'World Atrium (moving)'], ['sunset-beach', 'Sunset Beach (moving)'], ['starlit-meadow', 'Starlit Meadow (moving)'], ['forest-suite', 'Forest Suite (moving)'], ['glowing-tide', 'Glowing Tide (moving)'], ['neon-grove', 'Neon Grove (moving)'], ['dream-arch', 'Dream Arch (moving)']];

  /* Shipped rooms show their picture at once; the video is fetched only when the room is chosen. */
  function builtin(slug, name) {
    return new Promise((res) => {
      const img = new Image(), id = 'video:' + slug;
      img.onload = () => {
        const v = document.createElement('video'), c = document.createElement('canvas');
        v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
        c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
        players.set(id, { video: v, canvas: c, slug }); host.add(id, img, name); res();
      };
      img.onerror = () => res(); img.src = 'assets/environments/video-' + slug + '.jpg';
    });
  }

  const open = () => new Promise((res, rej) => {
    const q = indexedDB.open(DB, 1);
    q.onupgradeneeded = () => q.result.createObjectStore('v', { keyPath: 'id' });
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('v', mode), q = fn(t.objectStore('v'));
      t.oncomplete = () => { db.close(); res(q.result); }; t.onerror = () => { db.close(); rej(t.error); };
    });
  };

  /* Load one video and take its first frame as the card picture. */
  function prepare(row) {
    return new Promise((res, rej) => {
      const v = document.createElement('video'), url = URL.createObjectURL(row.blob);
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
      const fail = () => { URL.revokeObjectURL(url); rej(new Error('This phone cannot play that video. Use an MP4 (H.264).')); };
      v.onerror = fail;
      v.onloadeddata = () => {
        v.onloadeddata = null;
        const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0);
        const img = new Image();
        img.onload = () => { players.set(row.id, { video: v, canvas: c }); host.add(row.id, img, row.name); res(row.id); };
        img.onerror = fail; img.src = c.toDataURL('image/jpeg', 0.85);
      };
      v.src = url;
    });
  }

  /* The current frame of the selected room, or null when it is a still picture. Pauses the others. */
  function fit(p, aspect) {
    const src = p.canvas, own = src.width / src.height;
    if (!aspect || Math.max(own, aspect) / Math.min(own, aspect) <= 1.25) return src;
    const out = p.wide || (p.wide = document.createElement('canvas')), soft = p.soft || (p.soft = document.createElement('canvas'));
    const h = 832, w = Math.round(h * aspect);
    if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
    soft.width = 24; soft.height = Math.max(2, Math.round(24 / aspect));
    const sk = Math.max(24 / src.width, soft.height / src.height);
    soft.getContext('2d').drawImage(src, (24 - src.width * sk) / 2, (soft.height - src.height * sk) / 2, src.width * sk, src.height * sk);
    const g = out.getContext('2d');
    g.drawImage(soft, 0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 0, w, h);
    // at most 1.35 times "whole picture visible", never more than a full cover
    const k = Math.min(Math.max(w / src.width, h / src.height), Math.min(w / src.width, h / src.height) * 1.35);
    g.drawImage(src, (w - src.width * k) / 2, (h - src.height * k) / 2, src.width * k, src.height * k);
    return out;
  }
  function frame(id, aspect) {
    players.forEach((p, k) => { if (k !== id) p.video.pause(); });
    const p = players.get(id);
    if (!p) return null;
    if (p.slug && !p.video.src) {
      if (!p.loading) p.loading = V.roomMedia(p.slug).then((u) => { p.video.src = u; }).catch((e) => { if (V.reportError) V.reportError(e.message); }).finally(() => setTimeout(() => { p.loading = null; }, 5000));
      return fit(p, aspect);
    }
    if (p.video.paused && !document.hidden) p.video.play().catch(() => {});
    if (p.video.readyState >= 2 && p.drawn !== p.video.currentTime) p.drawn = p.video.currentTime, p.canvas.getContext('2d').drawImage(p.video, 0, 0, p.canvas.width, p.canvas.height);
    return fit(p, aspect);
  }

  async function addFile(file) {
    if (!/^video\//.test(file.type) && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) throw new Error('Choose a video file.');
    if (file.size > MAX) throw new Error('Choose a video under 60 MB. A 5 to 10 second loop is enough.');
    const row = { id: 'video:' + Date.now().toString(36), name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), blob: file };
    await prepare(row);
    try { await tx('readwrite', (s) => s.put(row)); } catch (e) { alert('Added for now, but there is not enough storage to keep it.'); }
    host.select(row.id);
  }

  function addButton(after) {
    const input = document.createElement('input'), btn = document.createElement('button');
    input.type = 'file'; input.accept = 'video/*'; input.hidden = true;
    btn.type = 'button'; btn.className = 'btn'; btn.textContent = 'Add a video room'; btn.style.cssText = 'width:100%;margin-top:8px';
    btn.onclick = () => input.click();
    input.onchange = () => { const f = input.files[0]; input.value = ''; if (f) addFile(f).catch((e) => alert(e.message)); };
    after.insertAdjacentElement('afterend', btn); btn.after(input);
  }

  async function init(h, anchor) {
    host = h;
    let last = new URLSearchParams(location.search).get('env');
    if (!last) try { last = localStorage.getItem('vs_last_env'); } catch (e) {}
    if (anchor) addButton(anchor);
    for (const [slug, name] of BUILTIN) await builtin(slug, name);
    let rows = [];
    try { rows = await tx('readonly', (s) => s.getAll()); } catch (e) { rows = []; }
    for (const row of rows) await prepare(row).catch(() => {});
    if (last && players.has(last)) host.select(last);
  }

  V.VideoRooms = { init, frame, has: (id) => players.has(id) };
})(window);
