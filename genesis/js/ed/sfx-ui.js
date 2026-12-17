/* Sound panel: the sound library with categories, search, favourites, preview and add. Replaces the short list in the Audio panel. */
(function (root) {
  'use strict';
  const U = root.EdUI, X = root.EdSfxLib;
  if (!U || !X || !U.PANELS.audio) return;
  const h = U.h, toast = U.toast, PAGE = 40;
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: favourites last this visit */ } };
  const view = { cat: 'All', q: '', n: PAGE, src: 'All' };
  /* Library sounds: 320 CC0 effects (wyzowl/sfx-kit) plus 35 Genesis ones (tools/library/synth-sfx.py), as MP3. The manifest loads on first use; files are fetched when played or added and cached for offline. */
  let rec = [], recLoad = null;
  const loadRec = () => recLoad || (recLoad = fetch('assets/library/sfx.json').then((r) => { if (!r.ok) throw new Error('x'); return r.json(); }).then((j) => { rec = j.sounds.map((r) => ({ id: r.id, n: r.n, cat: r.c, dur: r.d, tags: r.t + ' ' + r.u, src: 'Recorded', sync: r.s })); return rec; }).catch(() => { recLoad = null; return rec; }));
  const allS = () => rec.concat(X.all().map((s) => Object.assign({ src: 'Generated', sync: 0 }, s)));
  const fileUrl = (id) => 'assets/library/sfx/' + id + '.mp3';
  const getBlob = async (s) => { if (s.src === 'Recorded') { const r = await fetch(fileUrl(s.id)); if (!r.ok) throw new Error('offline'); return { blob: await r.blob(), name: s.n.replace(/[^\w ,.-]/g, '') + ' (sound).mp3' }; } return X.blob(s.id); };
  let player = null, playing = '';
  function stop() { if (player) { try { player.pause(); URL.revokeObjectURL(player.src); } catch (e) { /* already gone */ } player = null; } playing = ''; }
  const css = document.createElement('style');
  css.textContent = '.sfxrow{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(128,128,128,.18)}.sfxrow .nm{flex:1;min-width:0}.sfxrow .nm b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sfxrow .btn{min-width:44px;min-height:44px}.sfxrow .fav{min-width:36px;border:0;background:none;font-size:18px}.sfxrow .fav.on{color:#D9A93B}';
  document.head.append(css);
  const base = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) {
    base.call(this, body);
    const old = body.querySelector('.chip.sfx'); let oldList = old && old.parentNode;
    if (oldList) { const p = oldList.previousElementSibling, s = p && p.previousElementSibling; [oldList, p, s].forEach((n) => { if (n && n.parentNode === body) n.remove(); }); }
    const favs = new Set(read('genesis.fav.sfx')), list = h('div', { 'data-lib': 'sounds' }), cats = h('div', { class: 'libbar' }), count = h('p', { class: 'mut' }, ''), more = h('button', { class: 'btn', onclick: () => { view.n += PAGE; fill(); } }, 'Show more');
    const inp = h('input', { class: 'txt', type: 'search', value: view.q, placeholder: 'Search sounds (whoosh, coin, rain...)', 'aria-label': 'Search sounds' });
    inp.addEventListener('input', () => { view.q = inp.value.trim().toLowerCase(); view.n = PAGE; fill(); });
    function play(s, btn) {
      if (playing === s.id) { stop(); fill(); return; }
      stop(); playing = s.id; btn.textContent = '…';
      setTimeout(() => {
        try { player = new Audio(s.src === 'Recorded' ? fileUrl(s.id) : URL.createObjectURL(X.blob(s.id).blob)); player.onended = () => { stop(); fill(); }; player.play(); } catch (e) { stop(); }
        fill();
      }, 20);
    }
    function fill() {
      const q = view.q, rows = allS().filter((s) => (view.src === 'All' || s.src === view.src) && (q ? (s.n + ' ' + s.cat + ' ' + s.tags).toLowerCase().includes(q) : view.cat === 'All' || (view.cat === 'Favourites' ? favs.has(s.id) : s.cat === view.cat)));
      count.textContent = rows.length ? rows.length + ' sounds' : view.cat === 'Favourites' && !q ? 'Tap the star on a sound to keep it here.' : 'Nothing matches. Try another word.';
      list.textContent = '';
      rows.slice(0, view.n).forEach((s) => {
        const pb = h('button', { class: 'btn', 'aria-label': (playing === s.id ? 'Stop ' : 'Play ') + s.n, onclick: () => play(s, pb) }, playing === s.id ? '■' : '▶');
        const star = h('button', { class: 'fav' + (favs.has(s.id) ? ' on' : ''), 'aria-label': 'Favourite ' + s.n, 'aria-pressed': String(favs.has(s.id)), onclick: () => { if (favs.has(s.id)) favs.delete(s.id); else favs.add(s.id); write('genesis.fav.sfx', Array.from(favs)); fill(); } }, favs.has(s.id) ? '★' : '☆');
        const add = h('button', { class: 'btn', 'data-act': 'add-sfx', 'data-id': s.id, onclick: async () => { add.disabled = true; await new Promise((r) => setTimeout(r, 10)); try { const m = await getBlob(s); await U.importBlobs([{ blob: m.blob, name: m.name }], { at: Math.max(0, U.S.eng.t - (s.sync || 0)), audio: true }); toast(s.n + ' added'); if (!U.S.tool) { U.S.tool = 'audio'; U.renderSheet(); } } finally { add.disabled = false; } } }, 'Add');
        list.append(h('div', { class: 'sfxrow', 'data-sfx': s.n }, pb, h('div', { class: 'nm' }, h('b', null, s.n), h('span', { class: 'mut small' }, (s.src === 'Recorded' ? 'Recorded · ' : '') + s.cat + ' · ' + s.dur.toFixed(1) + 's')), star, add));
      });
      more.hidden = rows.length <= view.n;
    }
    const catsFor = () => { const l = allS().filter((s) => view.src === 'All' || s.src === view.src).map((s) => s.cat); return Array.from(new Set(l)); };
    const srcs = h('div', { class: 'libbar', role: 'group', 'aria-label': 'Sound source' });
    function srcChips() { srcs.textContent = ''; [['All', 'All'], ['Recorded', 'Library (' + rec.length + ')'], ['Generated', 'Generated (' + X.all().length + ')']].forEach((k) => srcs.append(h('button', { class: 'chip' + (view.src === k[0] ? ' on' : ''), onclick: () => { view.src = k[0]; view.cat = 'All'; view.n = PAGE; srcChips(); chips(); fill(); } }, k[1]))); }
    function chips() { cats.textContent = ''; ['All', 'Favourites'].concat(catsFor()).forEach((k) => cats.append(h('button', { class: 'chip' + (view.cat === k ? ' on' : ''), onclick: () => { view.cat = k; view.q = ''; inp.value = ''; view.n = PAGE; chips(); fill(); } }, k))); }
    body.append(h('div', { class: 'sect' }, 'Sound library'), h('p', { class: 'mut small' }, 'Library sounds are free to use; generated ones are made on your phone. Both work offline once used. ▶ plays it. Add puts it on the timeline at the playhead.'), inp, srcs, cats, count, list, more);
    srcChips(); chips(); fill(); loadRec().then(() => { if (list.isConnected) { srcChips(); chips(); fill(); } });
  };
})(window);
