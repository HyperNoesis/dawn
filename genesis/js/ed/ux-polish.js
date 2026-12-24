/* Editor UX pass: small behaviours that CSS cannot do. No new features, nothing is removed.
   1) project list: action buttons sit in one scrolling row, New first
   2) top bar: History, Project file, Commands, Mix, Room and Saver sit in one open, labelled row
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

  const MENU = [['btnHist', 'History'], ['btnBundle', 'Project file'], ['btnCmd', 'Commands'], ['btnMix', 'Mix'], ['btnRoom', 'Room'], ['saverTag', 'Saver']];
  /* The project buttons sit in their own open row, each with its name under or beside it. */
  function topStrip() {
    const top = document.querySelector('#studio .top'); if (!top || top.querySelector('.top-strip')) return;
    const strip = document.createElement('div'); strip.className = 'top-strip'; strip.setAttribute('role', 'toolbar'); strip.setAttribute('aria-label', 'Project');
    top.appendChild(strip);
    const place = () => MENU.forEach(([id, label]) => { const b = $(id); if (b && b.parentNode !== strip) { if (b.textContent.trim() === '⌘') b.textContent = '⌘ '; const t = b.textContent.replace('⌘', '').trim(); if (!t) b.dataset.label = label; strip.appendChild(b); } });
    place();
    /* some of these buttons are created after the page loads */
    if (window.MutationObserver) new MutationObserver(place).observe(top, { childList: true });
  }

  function toolFade() {
    const bar = $('tools'); if (!bar || bar.dataset.fade) return; bar.dataset.fade = '1';
    const upd = () => bar.classList.toggle('at-end', bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 4);
    bar.addEventListener('scroll', upd, { passive: true }); window.addEventListener('resize', upd);
    if (window.MutationObserver) new MutationObserver(upd).observe(bar, { childList: true }); upd();
  }

  function run() { homeRow(); topStrip(); toolFade(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
