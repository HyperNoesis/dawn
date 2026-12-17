/* GIF and sticker search (KLIPY), and "Your songs" with cover art.
   GIFs need a free KLIPY key: VS.config.gifKey for everyone, or pasted once on this device.
   Songs are the person's own files; title, artist and cover come from the file's ID3 tag and stay on the device. */
(function (root) {
  'use strict';
  const U = window.EdUI; if (!U) return;
  const h = U.h, Store = root.EdStore;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* private mode */ } };
  const clean = (n) => (n || 'clip').replace(/[^\w ,.-]/g, '').trim().slice(0, 60) || 'clip';

  /* ---------- GIF search ---------- */
  const key = () => (root.VS && root.VS.config && root.VS.config.gifKey) || get('genesis.gif.key', '');
  const view = { kind: 'gifs', q: '' };
  async function search(kind, q, page) {
    const u = new URL('https://api.klipy.com/api/v1/' + encodeURIComponent(key()) + '/' + kind + (q ? '/search' : '/trending'));
    let who = get('genesis.gif.user', ''); if (!who) { who = 'g' + Math.random().toString(36).slice(2, 12); put('genesis.gif.user', who); }
    Object.entries({ q: q || null, page, per_page: 24, customer_id: who, content_filter: 'high' }).forEach(([k, v]) => { if (v !== null) u.searchParams.set(k, v); });
    const r = await fetch(u); if (!r.ok) throw new Error(r.status === 429 ? 'Search limit reached. Try again later.' : 'The GIF service refused the request. Check the key.');
    const d = (await r.json()).data || {};
    return { items: (d.data || []).filter((x) => x.file), more: !!d.has_next };
  }
  const pickUrl = (it, sizes) => { for (const s of sizes) { const f = it.file[s]; const hit = f && (f.gif || f.webp); if (hit && hit.url) return { url: hit.url, ext: f.gif ? 'gif' : 'webp' }; } return null; };
  async function addGif(it) {
    const src = pickUrl(it, ['md', 'sm', 'hd', 'xs']); if (!src) throw new Error('This one has no usable file.');
    const r = await fetch(src.url); if (!r.ok) throw new Error('Could not download it.');
    const before = new Set(); U.S.p.tracks.forEach((t) => t.clips.forEach((c) => before.add(c.id)));
    await U.importBlobs([{ blob: await r.blob(), name: clean(it.title) + '.' + src.ext }], { overlay: true });
    U.edit(() => U.S.p.tracks.forEach((t) => t.clips.forEach((c) => { if (t.kind === 'overlay' && !before.has(c.id)) { c.tf.s = 0.55; c.tf.x = 0; c.tf.y = 0; } })));
  }
  function gifSection(again) {
    const box = h('div', { 'data-box': 'gifs' }, h('div', { class: 'sect' }, 'GIF search'));
    if (!key()) {
      const inp = h('input', { class: 'txt', 'aria-label': 'KLIPY key', placeholder: 'Paste your KLIPY key' });
      box.append(h('p', { class: 'mut small' }, 'Needs a free key from klipy.com/developers.'), inp,
        h('button', { class: 'chip', 'data-act': 'gif-key', onclick: () => { const v = inp.value.trim(); if (!v) return; put('genesis.gif.key', v); again(); } }, 'Save key'));
      return box;
    }
    const grid = h('div', { class: 'grid', 'data-lib': 'gifs', style: 'grid-template-columns:repeat(3,1fr);gap:6px' }), note = h('p', { class: 'mut small' }, '');
    let page = 1, ticket = 0, timer = 0;
    const more = h('button', { class: 'btn', hidden: true, onclick: () => { page++; load(true); } }, 'Show more');
    async function load(append) {
      const mine = ++ticket; note.textContent = 'Searching…'; more.hidden = true;
      try {
        const res = await search(view.kind, view.q, page); if (mine !== ticket) return;
        if (!append) grid.textContent = '';
        res.items.forEach((it) => { const p = pickUrl(it, ['sm', 'xs', 'md']); if (!p) return;
          const b = h('button', { class: 'tile', 'aria-label': it.title || 'GIF', title: it.title || '', style: 'padding:0;aspect-ratio:1;overflow:hidden', onclick: async () => { b.disabled = true; try { await addGif(it); } catch (e) { U.toast(e.message); } finally { b.disabled = false; } } },
            h('img', { src: p.url, alt: '', loading: 'lazy', style: 'width:100%;height:100%;object-fit:cover' })); grid.append(b); });
        note.textContent = grid.children.length ? '' : 'Nothing found. Try another word.'; more.hidden = !res.more;
      } catch (e) { if (mine === ticket) note.textContent = e.message === 'Failed to fetch' ? 'GIF search needs a connection.' : e.message; }
    }
    const inp = h('input', { class: 'txt', type: 'search', value: view.q, placeholder: 'Search KLIPY', 'aria-label': 'Search GIFs', oninput: () => { clearTimeout(timer); timer = setTimeout(() => { view.q = inp.value.trim(); page = 1; load(); }, 400); } });
    const kinds = h('div', { class: 'libbar' }, [['gifs', 'GIFs'], ['stickers', 'Stickers']].map(([k, t]) => h('button', { class: 'chip' + (view.kind === k ? ' on' : ''), onclick: (e) => { view.kind = k; page = 1; kinds.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); load(); } }, t)));
    box.append(inp, kinds, note, grid, more, h('p', { class: 'mut small' }, 'Powered by KLIPY'));
    load();
    return box;
  }
  if (U.PANELS.sticker) {
    const base = U.PANELS.sticker.build;
    U.PANELS.sticker.build = function (body) {
      const r = base.apply(this, arguments); const f = U.selClip(); if (f && f.c.shape) return r;
      body.prepend(gifSection(() => U.renderSheet())); return r;
    };
  }

  /* ---------- your songs ---------- */
  /* ID3v2.3/2.4: TIT2 title, TPE1 artist, APIC cover */
  async function tags(file) {
    const out = {}, head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (head[0] !== 73 || head[1] !== 68 || head[2] !== 51 || head[3] < 3) return out;
    const sync = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
    const b = new Uint8Array(await file.slice(10, 10 + Math.min(sync(head, 6), 6e6)).arrayBuffer());
    const text = (d) => new TextDecoder(['iso-8859-1', 'utf-16', 'utf-16be', 'utf-8'][d[0]] || 'utf-8').decode(d.subarray(1)).replace(/\0+$/, '');
    for (let i = 0; i + 10 <= b.length;) {
      const id = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
      const n = head[3] === 4 ? sync(b, i + 4) : ((b[i + 4] << 24) | (b[i + 5] << 16) | (b[i + 6] << 8) | b[i + 7]) >>> 0;
      if (!n || !/^[A-Z0-9]{4}$/.test(id)) break;
      const d = b.subarray(i + 10, i + 10 + n); i += 10 + n;
      if (id === 'TIT2') out.title = text(d); else if (id === 'TPE1') out.artist = text(d);
      else if (id === 'APIC') {
        let p = 1; while (d[p]) p++; const mime = new TextDecoder().decode(d.subarray(1, p)); p += 2;
        if (d[0] === 1 || d[0] === 2) { while (p + 1 < d.length && (d[p] || d[p + 1])) p += 2; p += 2; } else { while (d[p]) p++; p++; }
        if (/^image\/(jpe?g|png)$/.test(mime)) out.cover = new Blob([d.slice(p)], { type: mime });
      }
    }
    return out;
  }
  /* small data URL so the list needs no extra storage lookups */
  async function thumb(blob) {
    try { const bm = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = c.height = 112; const s = Math.min(bm.width, bm.height);
      c.getContext('2d').drawImage(bm, (bm.width - s) / 2, (bm.height - s) / 2, s, s, 0, 0, 112, 112); return c.toDataURL('image/jpeg', 0.8); } catch (_) { return ''; }
  }
  /* a cover for tracks that have none: colour from the group name, so each genre reads at a glance */
  function art(name, group, img) {
    const style = 'width:52px;height:52px;border-radius:8px;flex:none;object-fit:cover;';
    if (img) return h('img', { src: img, alt: '', style });
    let n = 0; for (const c of group) n = (n * 31 + c.charCodeAt(0)) % 360;
    let m = 0; for (const c of name) m = (m * 17 + c.charCodeAt(0)) % 90;
    return h('span', { 'aria-hidden': 'true', 'data-art': '1', style: style + 'display:grid;place-items:center;color:#fff;font-weight:700;background:linear-gradient(' + (m * 4) + 'deg,hsl(' + n + ' 70% 55%),hsl(' + ((n + 50 + m) % 360) + ' 70% 28%))' }, '♪');
  }
  root.EdCovers = { art, tags };
  let player = null;
  function songSection(again) {
    const songs = get('genesis.songs', []);
    const input = h('input', { type: 'file', accept: 'audio/*', multiple: true, hidden: true, 'data-act': 'song-files', onchange: async () => {
      for (const f of input.files) {
        try {
          const t = await tags(f), id = 'song_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          await Store.putMedia(id, f, { name: f.name });
          songs.unshift({ id, title: t.title || f.name.replace(/\.[^.]+$/, ''), artist: t.artist || 'Unknown artist', cover: t.cover ? await thumb(t.cover) : '' });
        } catch (e) { U.toast(f.name + ' could not be saved'); }
      }
      put('genesis.songs', songs); again();
    } });
    const rows = songs.map((s) => {
      const blob = async () => { const r = await Store.getMedia(s.id); if (!r || !r.blob) throw new Error('This song is no longer on the device.'); return r.blob; };
      const play = h('button', { class: 'btn', 'aria-label': 'Play ' + s.title, onclick: async () => { if (player) { player.pause(); const same = player.id === s.id; player = null; play.textContent = '▶'; if (same) return; } try { player = new Audio(URL.createObjectURL(await blob())); player.id = s.id; play.textContent = '■'; await player.play(); } catch (e) { U.toast(e.message); } } }, '▶');
      return h('div', { class: 'sfxrow', 'data-song': s.title }, art(s.title, s.artist, s.cover), h('div', { class: 'nm' }, h('b', null, s.title), h('span', { class: 'mut small' }, s.artist)), play,
        h('button', { class: 'btn', 'data-act': 'add-song', onclick: async () => { try { await U.importBlobs([{ blob: await blob(), name: clean(s.title) + '.mp3' }], { at: U.S.eng.t, audio: true }); } catch (e) { U.toast(e.message); } } }, 'Add'));
    });
    return h('div', { 'data-box': 'songs' }, h('div', { class: 'sect' }, 'Your songs'), h('button', { class: 'chip', onclick: () => input.click() }, 'Add songs from your phone'), input,
      h('p', { class: 'mut small' }, 'Only post songs you have the right to use.'), rows);
  }
  if (U.PANELS.audio) {
    const base = U.PANELS.audio.build;
    U.PANELS.audio.build = function (body) { const r = base.apply(this, arguments); body.prepend(songSection(() => U.renderSheet())); return r; };
  }
})(window);
