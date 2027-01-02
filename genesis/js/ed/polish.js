/* Genesis Editor Pro: polish (B12). First-run tour, shortcut and gesture help, keyboard and screen-reader support.
   Pure data + tour state are Node-testable; the DOM part at the bottom only runs in the editor page. */
(function (root) {
  'use strict';
  const SHORTCUTS = [
    ['Space', 'Play or pause'], ['S', 'Split the selected clip at the playhead'], ['Delete or Backspace', 'Delete the selected clip'], ['M', 'Add or remove a marker'],
    ['F', 'Fit the whole project in the timeline'], ['J', 'Play backwards, again for faster'], ['K', 'Pause'], ['L', 'Play, again for faster'], ['Shift + S', 'Split all tracks'], ['Shift + Delete', 'Ripple delete'], ['I and O', 'Start and end a range'], ['Up / Down', 'Previous and next cut'], ['N', 'Main track magnet'], ['Shift + D', 'Turn a clip off or on'], ['Ctrl or ⌘ + X', 'Cut'], ['Ctrl or ⌘ + G', 'Group'], ['Ctrl or ⌘ + L', 'Link'], ['Left / Right', 'Step one frame'], ['+ and -', 'Zoom the timeline'],
    ['Ctrl or Cmd + Z', 'Undo'], ['Ctrl or Cmd + Shift + Z (or Y)', 'Redo'], ['Ctrl or Cmd + C / V', 'Copy and paste clips'], ['Ctrl or Cmd + E', 'Export'], ['Ctrl or Cmd + K', 'Search every command'],
    ['Esc', 'Leave select-many, or close a dialog'], ['?', 'Open this help']
  ];
  const GESTURES = [
    ['Drag the timeline', 'Move the playhead'], ['Pinch the timeline', 'Zoom in and out'], ['Tap a clip, then drag it', 'Move it, or drag its ends to trim'],
    ['Drag on the preview', 'Move the selected clip'], ['Two fingers on the preview', 'Resize and rotate the selected clip'], ['Tap the + button', 'Add video, photos or sound']
  ];
  const TOUR = [
    { t: 'Add your media', b: 'Tap the + button on the timeline to bring in video, photos or sound. Everything stays on this device.' },
    { t: 'Edit on the timeline', b: 'Drag the timeline under the fixed playhead. Tap a clip to select it, then use Split, Speed, Crop and more in the toolbar at the bottom.' },
    { t: 'Make it yours', b: 'Text, stickers, effects, filters, captions and keyframes are all in the toolbar. Undo is always one tap away, and your work saves as you go.' },
    { t: 'Export and move it', b: 'Export has presets for TikTok, Reels, Shorts and YouTube. The share button next to Export saves a project file you can open on another device.' }
  ];
  const KEY = 'ged_tour_v1';
  const tourDone = (st) => { try { return !!st.getItem(KEY); } catch (_) { return true; } };
  const markTour = (st) => { try { st.setItem(KEY, '1'); } catch (_) { /* private mode: the tour may show again */ } };

  const api = { SHORTCUTS, GESTURES, TOUR, KEY, tourDone, markTour };
  root.EdPolish = api; if (typeof module !== 'undefined') module.exports = api;

  /* ---------------- DOM (editor page only) ---------------- */
  if (typeof document === 'undefined' || !root.EdUI) return;
  const U = root.EdUI, h = U.h, $ = U.$, M = U.M, S = U.S;

  /* visible keyboard focus + reduced motion, without !important */
  const st = document.createElement('style');
  st.textContent = 'body .ed button:focus-visible, body .modal :focus-visible, body .ed .clip:focus-visible, body #tlScroll:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }'
    + '@media (prefers-reduced-motion: reduce) { body .ed *, body .modal, body .modal *, body .toast, body .sheet { animation: none; transition: none; scroll-behavior: auto; } }'
    + 'body .gh-keys { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 6px 12px; margin: 8px 0 12px; font-size: 13px; }'
    + 'body .gh-keys kbd { font: inherit; font-weight: 600; opacity: .9; } body .gh-dots { display: flex; gap: 6px; justify-content: center; margin: 4px 0 8px; }'
    + 'body .gh-dots i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; opacity: .25; } body .gh-dots i.on { opacity: .9; }';
  document.head.append(st);

  function openTour(start) {
    let i = start || 0, m = null;
    const draw = () => {
      const s = TOUR[i], last = i === TOUR.length - 1; if (m) m.close();
      m = U.modal([h('h3', null, s.t), h('p', null, s.b), h('div', { class: 'gh-dots', 'aria-hidden': 'true' }, TOUR.map((_, k) => h('i', { class: k === i ? 'on' : '' }))),
        h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => { markTour(localStorage); m.close(); } }, last ? 'Close' : 'Skip'),
          h('button', { class: 'btn key', 'data-act': 'tour-next', onclick: () => { if (last) { markTour(localStorage); m.close(); } else { i++; draw(); } } }, last ? 'Start editing' : 'Next'))], { onClose: () => markTour(localStorage) });
    };
    draw();
  }
  /* Accessibility and data (steps F625 to F631): text size, reduced motion, haptics, downloaded models */
  function accessBox() {
    const A = root.EdAccess; if (!A) return h('div');
    const box = h('div', { class: 'gh-access' }), models = h('div', { class: 'gh-models' });
    const hapOn = () => { try { return localStorage.getItem('genesis.haptics') !== 'off'; } catch (_) { return true; } };
    const fmt = (b) => b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
    const draw = () => {
      const s = A.load(); box.innerHTML = '';
      box.append(h('p', { class: 'mut' }, 'Display and feel'), h('div', { class: 'chips', role: 'group', 'aria-label': 'Text size' },
        [[1, 'Text 100%'], [1.15, '115%'], [1.3, '130%']].map((x) => h('button', { class: 'chip' + (Math.abs(s.textScale - x[0]) < 0.01 ? ' on' : ''), 'aria-pressed': String(Math.abs(s.textScale - x[0]) < 0.01), 'data-act': 'text-' + x[0], onclick: () => { A.save(Object.assign({}, s, { textScale: x[0] })); draw(); } }, x[1]))),
        h('div', { class: 'chips' },
          h('button', { class: 'chip' + (s.reducedMotion ? ' on' : ''), 'aria-pressed': String(!!s.reducedMotion), 'data-act': 'reduce-motion', onclick: () => { A.save(Object.assign({}, s, { reducedMotion: !s.reducedMotion })); draw(); } }, 'Reduce motion'),
          h('button', { class: 'chip' + (hapOn() ? ' on' : ''), 'aria-pressed': String(hapOn()), 'data-act': 'haptics', onclick: () => { const on = !hapOn(); A.save(Object.assign({}, s, { haptics: on })); if (root.GenesisHaptics) root.GenesisHaptics.setEnabled(on); draw(); } }, 'Haptics')));
    };
    draw();
    const list = async () => {
      let rows = []; try { rows = (await A.downloads()).filter((r) => /^genesis-models/.test(r.name)); } catch (_) { rows = []; }
      models.innerHTML = ''; models.append(h('p', { class: 'mut' }, 'Downloaded AI models'));
      const D = root.GenesisDownloads;
      if (D) { models.append(h('p', null, 'They stay on this phone until you remove them.'), h('button', { class: 'chip', 'data-act': 'open-downloads', onclick: () => D.open() }, 'Manage downloads')); return; }
      if (!rows.length) { models.append(h('p', null, 'None. Models download only when you ask for a feature that needs one.')); return; }
      rows.forEach((r) => models.append(h('div', { class: 'gh-model' }, h('span', null, r.name + ' · ' + fmt(r.bytes)),
        h('button', { class: 'chip', 'data-act': 'remove-model', onclick: async () => { if (await U.confirmBox('Remove ' + r.name + '?', 'The models in it download again when a feature needs them.')) { await A.removeDownload(r.name); list(); } } }, 'Remove'))));
    };
    list(); return h('div', null, box, models);
  }
  function openHelp() {
    if ($('.modal')) return; let m;
    const list = (rows) => h('div', { class: 'gh-keys' }, [].concat.apply([], rows.map((r) => [h('kbd', null, r[0]), h('span', null, r[1])])));
    m = U.modal([h('h3', null, 'Help'), h('p', { class: 'mut' }, 'Touch'), list(GESTURES), h('p', { class: 'mut' }, 'Keyboard'), list(SHORTCUTS), h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'change-keys', onclick: () => { m.close(); if (root.Ed121UI) root.Ed121UI.openKeys(); } }, 'Change shortcuts')), accessBox(), root.Ed41 && root.Ed41.settingsBox ? root.Ed41.settingsBox() : '', root.Ed42UI ? root.Ed42UI.box() : '',
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', 'data-act': 'replay-tour', onclick: () => { m.close(); openTour(0); } }, 'Replay quick tour'), h('button', { class: 'btn key', onclick: () => m.close() }, 'Done'))]);
  }
  const hn = $('#btnNew');
  if (hn && hn.parentNode) hn.parentNode.insertBefore(h('button', { id: 'btnHelp', class: 'btn sm', 'aria-label': 'Help, quick tour and shortcuts', onclick: openHelp }, 'Help'), $('#btnTpl') || hn);

  /* dialogs: role, labelled, focus moves in, Tab stays inside, Esc closes, focus goes back to what opened it */
  const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
  let n = 0; const openers = new WeakMap();
  const topModal = () => { const all = document.querySelectorAll('.modal'); return all[all.length - 1] || null; };
  new MutationObserver((recs) => {
    recs.forEach((r) => {
      r.addedNodes.forEach((nd) => {
        if (!(nd.classList && nd.classList.contains('modal'))) return; const card = nd.querySelector('.mcard'); if (!card) return;
        card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); const hd = card.querySelector('h3'); if (hd) { hd.id = hd.id || 'dlg' + (++n); card.setAttribute('aria-labelledby', hd.id); } else card.setAttribute('aria-label', 'Please wait');
        if (card.querySelector('.spin')) card.setAttribute('aria-busy', 'true');
        openers.set(nd, document.activeElement); const f = card.querySelector('input') || card.querySelector('.btn.key') || card.querySelector(FOCUSABLE); if (f) setTimeout(() => f.focus(), 30);
      });
      r.removedNodes.forEach((nd) => { if (nd.classList && nd.classList.contains('modal')) { const o = openers.get(nd); if (o && document.contains(o) && !topModal()) setTimeout(() => { try { o.focus(); } catch (_) { /* ignore */ } }, 0); } });
    });
  }).observe(document.body, { childList: true });
  const inEditor = () => !!S.p && !$('#studio').hidden;
  document.addEventListener('keydown', (e) => {
    const t = topModal();
    if (t) {
      if (e.key === 'Escape') { e.preventDefault(); t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return; }
      if (e.key === 'Tab') { const els = Array.from(t.querySelectorAll(FOCUSABLE)); if (!els.length) { e.preventDefault(); return; } const a = els[0], z = els[els.length - 1]; if (!t.contains(document.activeElement)) { e.preventDefault(); a.focus(); return; } if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
      return;
    }
    const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT')) return;
    if (e.key === '?' && !e.ctrlKey && !e.metaKey && !inEditor()) { e.preventDefault(); openHelp(); } /* inside a project the remappable table handles it */
  });

  /* names for the timeline, the preview and the toolbar state */
  const cv = $('#cv'); if (cv) { cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Video preview'); }
  const tools = $('#tools'); if (tools) tools.setAttribute('role', 'toolbar');
  const mark = () => { if (tools) tools.querySelectorAll('.tool').forEach((b) => b.setAttribute('aria-pressed', String(b.classList.contains('on')))); };
  if (tools) new MutationObserver(mark).observe(tools, { childList: true, subtree: true });
  const tl = $('#tlScroll'); if (tl) { tl.setAttribute('role', 'group'); tl.setAttribute('aria-label', 'Timeline. Arrow keys step one frame.'); tl.tabIndex = 0; }
  let raf = 0;
  const labelClips = () => {
    raf = 0; const inner = $('#tlInner'); if (!inner || !S.p) return;
    inner.querySelectorAll('.clip').forEach((el) => {
      const f = M.findClip(S.p, el.dataset.id); if (!f) return; const c = f.c, a = S.p.assets[c.assetId];
      const what = c.type === 'text' ? 'Text: ' + (c.text && c.text.str || '') : c.type === 'sticker' ? 'Sticker' : c.type === 'fx' ? 'Effect' : c.type === 'audio' ? 'Audio ' + ((a && a.name) || '') : (c.type === 'image' ? 'Photo ' : 'Video ') + ((a && a.name) || '');
      el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-pressed', String(S.sel === c.id)); el.setAttribute('aria-label', what + ', starts at ' + M.fmt(c.start) + ', ' + c.dur.toFixed(1) + ' seconds' + (f.tr.locked ? ', track locked' : ''));
    });
  };
  const ti = $('#tlInner'); if (ti) {
    new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(labelClips); }).observe(ti, { childList: true });
    ti.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('clip')) { e.preventDefault(); e.target.click(); } });
  }

  /* first visit: show the tour once, only when nothing else is on screen */
  setTimeout(() => { if (!tourDone(localStorage) && !$('.modal') && !$('#home').hidden) openTour(0); }, 900);
  if (root.EdAccess) root.EdAccess.init();
  root.EdPolishUI = { openTour, openHelp };
})(typeof window !== 'undefined' ? window : globalThis);
