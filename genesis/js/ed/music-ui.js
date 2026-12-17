/* Music: royalty-free (CC0) tracks in the Audio panel. Categories, search, favourites, preview, add at playhead. */
(function (root) {
  'use strict';
  const U = root.EdUI;
  if (!U || !U.PANELS.audio) return;
  const h = U.h, toast = U.toast, PAGE = 30;
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const view = { cat: 'All', q: '', n: PAGE };
  let tracks = [], load = null, player = null, playing = '';
  const url = (id) => 'assets/library/music/' + id + '.mp3';
  const loadM = () => load || (load = fetch('assets/library/music.json').then((r) => { if (!r.ok) throw new Error('x'); return r.json(); }).then((j) => (tracks = j.tracks)).catch(() => { load = null; return tracks; }));
  const stop = () => { if (player) { try { player.pause(); } catch (e) { /* gone */ } player = null; } playing = ''; };
  const mmss = (d) => Math.floor(d / 60) + ':' + String(Math.round(d % 60)).padStart(2, '0');
  const base = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) {
    base.call(this, body);
    const favs = new Set(read('genesis.fav.music')), list = h('div', { 'data-lib': 'music' }), cats = h('div', { class: 'libbar' }), count = h('p', { class: 'mut' }, ''), more = h('button', { class: 'btn', onclick: () => { view.n += PAGE; fill(); } }, 'Show more');
    const inp = h('input', { class: 'txt', type: 'search', value: view.q, placeholder: 'Search music (epic, chill, piano...)', 'aria-label': 'Search music' });
    inp.addEventListener('input', () => { view.q = inp.value.trim().toLowerCase(); view.n = PAGE; fill(); });
    function fill() {
      const q = view.q, rows = tracks.filter((s) => (q ? (s.n + ' ' + s.c).toLowerCase().includes(q) : view.cat === 'All' || (view.cat === 'Favourites' ? favs.has(s.id) : s.c === view.cat)));
      count.textContent = !tracks.length ? 'Loading music…' : rows.length ? rows.length + ' tracks' : view.cat === 'Favourites' && !q ? 'Tap the star on a track to keep it here.' : 'Nothing matches. Try another word.';
      list.textContent = '';
      rows.slice(0, view.n).forEach((s) => {
        const pb = h('button', { class: 'btn', 'aria-label': (playing === s.id ? 'Stop ' : 'Play ') + s.n, onclick: () => { if (playing === s.id) { stop(); fill(); return; } stop(); playing = s.id; try { player = new Audio(url(s.id)); player.onended = () => { stop(); fill(); }; player.play().catch(() => { stop(); fill(); }); } catch (e) { stop(); } fill(); } }, playing === s.id ? '■' : '▶');
        const star = h('button', { class: 'fav' + (favs.has(s.id) ? ' on' : ''), 'aria-label': 'Favourite ' + s.n, 'aria-pressed': String(favs.has(s.id)), onclick: () => { if (favs.has(s.id)) favs.delete(s.id); else favs.add(s.id); write('genesis.fav.music', Array.from(favs)); fill(); } }, favs.has(s.id) ? '★' : '☆');
        const add = h('button', { class: 'btn', 'data-act': 'add-music', 'data-id': s.id, onclick: async () => { add.disabled = true; try { const r = await fetch(url(s.id)); if (!r.ok) throw new Error('offline'); await U.importBlobs([{ blob: await r.blob(), name: s.n.replace(/[^\w ,.-]/g, '') + ' (music).mp3' }], { at: U.S.eng.t, audio: true }); toast(s.n + ' added'); if (!U.S.tool) { U.S.tool = 'audio'; U.renderSheet(); } } catch (e) { toast('Needs a connection the first time'); } finally { add.disabled = false; } } }, 'Add');
        list.append(h('div', { class: 'sfxrow', 'data-music': s.n }, root.EdCovers ? root.EdCovers.art(s.n, s.c) : null, pb, h('div', { class: 'nm' }, h('b', null, s.n), h('span', { class: 'mut small' }, s.c + ' · ' + mmss(s.d))), star, add));
      });
      more.hidden = rows.length <= view.n;
    }
    function chips() { cats.textContent = ''; ['All', 'Favourites'].concat(Array.from(new Set(tracks.map((s) => s.c)))).forEach((k) => cats.append(h('button', { class: 'chip' + (view.cat === k ? ' on' : ''), onclick: () => { view.cat = k; view.q = ''; inp.value = ''; view.n = PAGE; chips(); fill(); } }, k))); }
    const sect = h('div', { class: 'sect' }, 'Music library');
    const els = [sect, h('p', { class: 'mut small' }, 'Royalty-free (CC0) tracks from FreePD, free to use anywhere. Add puts one on the timeline at the playhead.'), inp, cats, count, list, more];
    const anchor = Array.from(body.querySelectorAll('.sect')).find((n) => /Sound library/.test(n.textContent));
    els.forEach((e) => (anchor ? body.insertBefore(e, anchor) : body.append(e)));
    chips(); fill(); loadM().then(() => { if (list.isConnected) { chips(); fill(); } });
  };
})(window);
