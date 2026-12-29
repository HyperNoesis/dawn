/* Sound effects: categories, search, favourites, preview and add. The Audio screen (s74-sound.js) mounts it under Effects. */
(function (root) {
  'use strict';
  const U = root.EdUI, X = root.EdSfxLib;
  if (!U || !X) return;
  const h = U.h, toast = U.toast, PAGE = 40;
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: favourites last this visit */ } };
  const view = { cat: 'All', q: '', n: PAGE };
  /* Library sounds: 320 CC0 effects (wyzowl/sfx-kit) plus 35 Genesis ones (tools/library/synth-sfx.py), as MP3. The manifest loads on first use; files are fetched when played or added and cached for offline. */
  let rec = [], recLoad = null;
  const loadRec = () => recLoad || (recLoad = fetch('assets/library/sfx.json').then((r) => { if (!r.ok) throw new Error('x'); return r.json(); }).then((j) => { rec = j.sounds.map((r) => ({ id: r.id, n: r.n, cat: r.c, dur: r.d, tags: r.t + ' ' + r.u, src: 'Recorded', sync: r.s })); return rec; }).catch(() => { recLoad = null; return rec; }));
  const allS = () => rec.concat(X.all().map((s) => Object.assign({ src: 'Generated', sync: 0 }, s)));
  const fileUrl = (id) => 'assets/library/sfx/' + id + '.mp3';
  const getBlob = async (s) => { if (s.src === 'Recorded') { const r = await fetch(fileUrl(s.id)); if (!r.ok) throw new Error('offline'); return { blob: await r.blob(), name: s.n.replace(/[^\w ,.-]/g, '') + ' (sound).mp3' }; } return X.blob(s.id); };
  let player = null, playing = '';
  function stop() { if (player) { try { player.pause(); URL.revokeObjectURL(player.src); } catch (e) { /* already gone */ } player = null; } playing = ''; }
  function build(body) {
    const favs = new Set(read('genesis.fav.sfx')), list = h('div', { 'data-lib': 'sounds' }), cats = h('div', { class: 'libbar' }), count = h('p', { class: 'au-hint' }, ''), more = h('button', { class: 'mx-more-btn', type: 'button', onclick: () => { view.n += PAGE; fill(); } }, 'Show more');
    const inp = h('input', { class: 'mx-input au-find', type: 'search', value: view.q, placeholder: 'Search sounds', 'aria-label': 'Search sounds' });
    inp.addEventListener('input', () => { view.q = inp.value.trim().toLowerCase(); view.n = PAGE; fill(); });
    function play(s, btn) {
      if (playing === s.id) { stop(); fill(); return; }
      stop(); playing = s.id; btn.textContent = '…';
      setTimeout(() => {
        if (playing !== s.id) return;
        try { player = new Audio(s.src === 'Recorded' ? fileUrl(s.id) : URL.createObjectURL(X.blob(s.id).blob)); player.onended = () => { stop(); fill(); }; player.play(); } catch (e) { stop(); }
        fill();
      }, 20);
    }
    function fill() {
      const q = view.q, rows = allS().filter((s) => (q ? (s.n + ' ' + s.cat + ' ' + s.tags).toLowerCase().includes(q) : view.cat === 'All' || (view.cat === 'Favourites' ? favs.has(s.id) : s.cat === view.cat)));
      count.textContent = rows.length ? rows.length + ' sounds' : view.cat === 'Favourites' && !q ? 'Tap the star on a sound to keep it here.' : 'Nothing matches. Try another word.';
      list.textContent = '';
      rows.slice(0, view.n).forEach((s) => {
        const pb = h('button', { class: 'sfx-play', type: 'button', 'aria-label': (playing === s.id ? 'Stop ' : 'Play ') + s.n, onclick: () => play(s, pb) }, playing === s.id ? '■' : '▶');
        const star = h('button', { class: 'fav' + (favs.has(s.id) ? ' on' : ''), type: 'button', 'aria-label': 'Favourite ' + s.n, 'aria-pressed': String(favs.has(s.id)), onclick: () => { if (favs.has(s.id)) favs.delete(s.id); else favs.add(s.id); write('genesis.fav.sfx', Array.from(favs)); fill(); } }, favs.has(s.id) ? '★' : '☆');
        const add = h('button', { class: 'mx-add', type: 'button', 'data-act': 'add-sfx', 'data-id': s.id, onclick: async () => { add.disabled = true; stop(); await new Promise((r) => setTimeout(r, 10)); try { const m = await getBlob(s); await U.importBlobs([{ blob: m.blob, name: m.name }], { at: Math.max(0, U.S.eng.t - (s.sync || 0)), audio: true }); toast(s.n + ' added'); } catch (e) { toast('That sound needs a connection the first time.'); } finally { add.disabled = false; } } }, h('span', null, 'Add'));
        list.append(h('div', { class: 'sfxrow', 'data-sfx': s.n }, pb, h('div', { class: 'nm' }, h('b', null, s.n), h('span', null, s.cat + ' · ' + s.dur.toFixed(1) + 's')), star, add));
      });
      more.hidden = rows.length <= view.n;
    }
    function chips() {
      cats.textContent = '';
      ['All', 'Favourites'].concat(Array.from(new Set(allS().map((s) => s.cat)))).forEach((k) => cats.append(h('button', { class: 'mx-mood' + (view.cat === k ? ' on' : ''), type: 'button', 'aria-pressed': String(view.cat === k), onclick: () => { view.cat = k; view.q = ''; inp.value = ''; view.n = PAGE; chips(); fill(); } }, k)));
    }
    body.append(inp, cats, count, list, more);
    chips(); fill(); loadRec().then(() => { if (list.isConnected) { chips(); fill(); } });
  }
  root.EdSfxPanel = { build, stop };
})(window);
