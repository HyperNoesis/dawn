/* One bottom bar for the Studio on phones: Record, then every tool in one long row. It only presses existing controls. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), shell = $('studioShell'), body = $('studioBody'), rec = $('recordBtn'), start = $('startBtn');
  if (!shell || !body || !rec || !start) return;
  const phone = window.matchMedia('(max-width: 900px)');
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const tab = (id) => document.querySelector('#toolRail .tool-tab[data-target="' + id + '"]');
  const GROUPS = {
    room: ['Room', 'M3 11l9-7 9 7M5 10v10h14V10', [['panel-env', 'Rooms'], ['panel-content', 'Screens and slides']]],
    look: ['Frame', 'M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 100 8 4 4 0 000-8z', [['panel-composition', 'Shape and zoom']]],
    script: ['Script', 'M6 3h9l4 4v14H6zM9 12h7M9 16h7', [['panel-prompter', 'Script'], ['panel-graphics', 'Titles'], ['panel-captions', 'Captions'], ['panel-show', 'Show steps']]],
  };
  const EXTRA = [['panel-camera', 'Camera'], ['panel-audio', 'Sound'], ['panel-quality', 'Quality'], ['panel-templates', 'My brand'], ['panel-recordings', 'Takes'], ['panel-live', 'Go live'], ['panel-advanced', 'Diagnostics']];
  const NAMES = Object.fromEntries(EXTRA.concat(...Object.values(GROUPS).map((g) => g[2])));

  const open = (id) => { const t = tab(id); if (t) t.click(); setTimeout(sync, 0); };
  const dock = el('nav'); dock.id = 'atDock'; dock.setAttribute('aria-label', 'Studio tools');
  function toolButton(key, label, path, onClick) {
    const b = el('button', 'at-tool'); b.type = 'button'; b.dataset.at = key;
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>'; b.append(el('span', '', label)); b.addEventListener('click', onClick); return b;
  }
  const center = el('div', 'at-center'), go = el('button', 'at-start', 'Start camera'); go.type = 'button'; go.addEventListener('click', () => start.click()); center.append(go);
  const group = (k) => toolButton(k, GROUPS[k][0], GROUPS[k][1], () => open(GROUPS[k][2][0][0]));
  const ICONS = {
    'panel-camera': 'M4 7h4l2-2h4l2 2h4v12H4zM12 10a3 3 0 100 6 3 3 0 000-6z',
    'panel-audio': 'M12 4a3 3 0 00-3 3v5a3 3 0 006 0V7a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4',
    'panel-quality': 'M12 3l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.4l6-.8z',
    'panel-templates': 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    'panel-recordings': 'M4 5h16v14H4zM10 9l5 3-5 3z',
    'panel-live': 'M12 10a2 2 0 100 4 2 2 0 000-4zM7 7a7 7 0 000 10M17 7a7 7 0 010 10',
    'panel-advanced': 'M3 12h4l3-7 4 14 3-7h4',
  };
  const row = el('div', 'at-row');
  row.append(group('room'), group('look'), group('script'));
  EXTRA.forEach(([id, label]) => { if (tab(id)) row.append(toolButton(id, label, ICONS[id], () => open(id))); });
  function press(key, sel, label, path) { const n = document.querySelector(sel); if (n) row.append(toolButton(key, label, path, () => n.click())); }
  press('setups', '.studio-topbar [aria-label="Saved setups"]', 'Setups', 'M6 3h12v18l-6-4-6 4z');
  press('appearance', '.studio-topbar .g-theme-launch', 'Appearance', 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18');
  press('settings', '#settingsIconLink', 'Settings', 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4');
  press('account', '#studioAccount', 'Account', 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21a8 8 0 0116 0');
  const off = toolButton('off', 'Camera off', 'M3 3l18 18M4 7h3m4 0h3v4l6-3v9', () => { const s = $('stopBtn'); if (s) s.click(); });
  off.hidden = true; row.append(off);
  dock.append(center, row);
  body.append(dock);

  /* top bar: back, title, the show you are making, menu */
  const bar = document.querySelector('.studio-topbar');
  const showBtn = el('button', 'at-show', 'Set up a show'); showBtn.type = 'button'; showBtn.addEventListener('click', () => { const f = $('flowStart'); if (f) f.click(); });
  if (bar) bar.append(el('span', 'at-title', 'Studio'), showBtn);

  /* sibling tools as chips inside the drawer */
  const sub = el('div', 'at-sub');
  let current = '';
  function sync() {
    const active = document.querySelector('#toolRail .tool-tab.active'), id = active && active.dataset.target, sheetOpen = shell.classList.contains('sheet-open');
    const key = Object.keys(GROUPS).find((k) => GROUPS[k][2].some((x) => x[0] === id));
    const head = document.querySelector('.control-panel .insp-head'), stale = head && sub.previousElementSibling !== head;
    if (stale) head.after(sub);
    if (current !== id || stale) {
      current = id; sub.textContent = '';
      if (key) GROUPS[key][2].forEach(([pid, label]) => { const b = el('button', '', label); b.type = 'button'; b.setAttribute('aria-pressed', String(pid === id)); b.addEventListener('click', () => open(pid)); sub.append(b); });
    }
    const stop = $('stopBtn'); off.hidden = !stop || stop.disabled;
    const title = $('inspTitle'), want = key ? GROUPS[key][0] : NAMES[id];
    if (phone.matches && title && want && title.textContent !== want) title.textContent = want;
    dock.querySelectorAll('.at-tool').forEach((b) => b.setAttribute('aria-pressed', String(sheetOpen && b.dataset.at === key)));
    const ready = !rec.disabled || rec.classList.contains('recording');
    if (phone.matches) {
      if (ready && rec.parentNode !== center) center.append(rec);
      go.hidden = ready; if (!ready) { const busy = start.disabled; go.disabled = busy; go.textContent = busy ? 'Starting…' : /again/i.test(start.textContent) ? 'Try again' : 'Start camera'; }
      rec.hidden = !ready; rec.setAttribute('aria-label', rec.classList.contains('recording') ? 'Stop recording' : 'Record');
    }
  }
  const home = document.querySelector('.transport-center');
  phone.addEventListener('change', () => { if (!phone.matches) { if (home) home.append(rec); rec.hidden = false; } current = ''; sync(); });
  new MutationObserver(sync).observe(shell, { subtree: true, attributes: true, attributeFilter: ['class', 'disabled'] });
  setInterval(sync, 500);

  /* a phone is tall: start with a tall picture, unless the person has ever picked a shape themselves */
  const PICKED = 'genesis.studio.shapePicked';
  document.addEventListener('click', (e) => { if (e.isTrusted && e.target.closest && e.target.closest('[data-aspect]')) { try { localStorage.setItem(PICKED, '1'); } catch (err) { /* private window */ } } }, true);
  function tall() {
    let picked = false; try { picked = localStorage.getItem(PICKED) === '1'; } catch (err) { /* private window */ }
    const cam = document.getElementById('video');
    if (cam && cam.videoWidth) return;   // once the camera is on, the picture follows its shape
    if (!picked && phone.matches && !rec.classList.contains('recording') && window.VS && window.VS.applyConfigSnapshot) window.VS.applyConfigSnapshot({ aspect: '9:16' });
  }
  Promise.resolve(window.VS && window.VS.creatorReady).catch(() => {}).then(() => { tall(); setTimeout(tall, 1500); });
  sync();
})();
