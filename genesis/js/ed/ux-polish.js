/* Editor UX pass: small behaviours that CSS cannot do. No new features, nothing is removed.
   1) project list: action buttons sit in one scrolling row, New first
   2) top bar on phones: History, Project file, Commands, Mix, Room and Saver move into one menu; each item presses the original button
   3) tool row: the "more this way" fade goes away at the far end */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);

  function homeRow() {
    const top = document.querySelector('#home .htop'); if (!top || top.querySelector('.hactions')) return;
    const ids = ['btnNew', 'btnTpl', 'btnImport', 'btnContent', 'autoStyle']; const els = ids.map($).filter(Boolean); if (!els.length) return;
    const row = document.createElement('div'); row.className = 'hactions'; row.setAttribute('role', 'toolbar'); row.setAttribute('aria-label', 'Start');
    els.forEach((e) => row.appendChild(e)); const help = $('btnHelp'); top.insertBefore(row, help ? help.nextSibling : null);
    const pick = $('autoPick'); if (pick && pick.parentNode === top) row.appendChild(pick);
  }

  const MENU = [['btnHist', 'history', 'History and templates'], ['btnBundle', 'file', 'Project file'], ['btnCmd', 'cmd', 'Search commands'], ['btnMix', 'mix', 'Open in Mix'], ['btnRoom', 'room', 'Change room'], ['saverTag', 'saver', 'Saver mode']];
  function topMenu() {
    const top = document.querySelector('#studio .top'), exp = $('btnExport'); if (!top || !exp || $('btnTopMore')) return;
    const more = document.createElement('button'); more.id = 'btnTopMore'; more.className = 'ibtn'; more.type = 'button'; more.setAttribute('aria-label', 'More'); more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', 'false');
    more.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
    top.insertBefore(more, exp);
    const menu = document.createElement('div'); menu.className = 'top-menu'; menu.hidden = true; menu.setAttribute('role', 'menu'); document.body.appendChild(menu);
    const close = () => { menu.hidden = true; more.setAttribute('aria-expanded', 'false'); };
    const open = () => {
      menu.textContent = '';
      MENU.forEach(([id, , fallback]) => {
        const src = $(id); if (!src || src.hidden) return;
        const label = (src.getAttribute('title') || src.getAttribute('aria-label') || fallback).replace(/^Open in /, 'Open in '), b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = label;
        b.addEventListener('click', () => { close(); src.click(); }); menu.appendChild(b);
      });
      if (!menu.children.length) return;
      const r = more.getBoundingClientRect(); menu.hidden = false; menu.style.top = Math.round(r.bottom + 6) + 'px'; menu.style.right = Math.max(12, Math.round(window.innerWidth - r.right)) + 'px';
      more.setAttribute('aria-expanded', 'true'); const f = menu.querySelector('button'); if (f) f.focus();
    };
    more.addEventListener('click', (e) => { e.stopPropagation(); if (menu.hidden) open(); else close(); });
    document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { close(); more.focus(); } });
    window.addEventListener('resize', close);
  }

  function toolFade() {
    const bar = $('tools'); if (!bar || bar.dataset.fade) return; bar.dataset.fade = '1';
    const upd = () => bar.classList.toggle('at-end', bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 4);
    bar.addEventListener('scroll', upd, { passive: true }); window.addEventListener('resize', upd);
    if (window.MutationObserver) new MutationObserver(upd).observe(bar, { childList: true }); upd();
  }

  function run() { homeRow(); topMenu(); toolFade(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
