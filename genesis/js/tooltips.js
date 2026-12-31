/* Genesis desktop tooltips with shortcuts (Design Vision v3, section 14, C-11). Hover on a mouse, press and hold on touch.
   Any button with an aria-label or title gets a tooltip after 500 ms. A key is appended when the control is in SHORTCUTS. */
(function (root) {
  'use strict';
  const mod = /Mac|iPhone|iPad/.test((root.navigator && root.navigator.platform) || '') ? 'Cmd' : 'Ctrl';
  const SHORTCUTS = { btnPlay: 'Space', btnUndo: mod + '+Z', btnRedo: mod + '+Shift+Z', btnMark: 'M', btnFit: 'F', btnZoomIn: '+', btnZoomOut: '-', btnExport: mod + '+E', btnFull: '', btnClose: '', btnSnap: '', btnAdd: '' };
  const tipText = (b) => { const label = b.getAttribute('data-tip') || b.getAttribute('aria-label') || b.getAttribute('title') || ''; const key = b.dataset.key || SHORTCUTS[b.id] || ''; return { label, key }; };
  if (!root.document || !root.matchMedia) { root.GenesisTips = { SHORTCUTS, tipText }; return; }
  const fine = root.matchMedia('(pointer:fine)').matches;
  let tip = null, timer = 0;
  const hide = () => { clearTimeout(timer); if (tip) { tip.remove(); tip = null; } };
  function show(b) {
    const t = tipText(b); if (!t.label || b.isConnected === false) return; hide();   // gone while we waited: no label left in the corner
    tip = document.createElement('div'); tip.className = 'gs-tip'; tip.setAttribute('role', 'tooltip'); tip.textContent = t.label;
    if (t.key && fine) { const k = document.createElement('kbd'); k.textContent = t.key; tip.appendChild(k); }
    document.body.appendChild(tip);
    const r = b.getBoundingClientRect(), w = tip.offsetWidth, x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), root.innerWidth - w - 8);
    const below = r.top < 48; tip.style.left = x + 'px'; tip.style.top = (below ? r.bottom + 8 : r.top - tip.offsetHeight - 8) + 'px';
  }
  const target = (e) => (e.target && e.target.closest ? e.target.closest('button[aria-label],button[title],[role="button"][aria-label]') : null);
  if (fine) {
    document.addEventListener('pointerover', (e) => { const b = target(e); if (!b || b.disabled) return; clearTimeout(timer); timer = setTimeout(() => show(b), 500); });
    document.addEventListener('pointerout', (e) => { if (target(e)) hide(); });
    document.addEventListener('pointerdown', hide, true); document.addEventListener('keydown', hide, true);
  } else {
    /* Touch: holding a button names it and does not press it. A normal tap works as before. */
    let held = false, x = 0, y = 0;
    const cancel = () => clearTimeout(timer);
    document.addEventListener('pointerdown', (e) => {
      hide(); held = false; const b = target(e); if (!b || b.disabled) return; x = e.clientX; y = e.clientY;
      timer = setTimeout(() => { held = true; show(b); }, 450);
    }, true);
    document.addEventListener('pointermove', (e) => { if (!held && Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel(); }, true);
    document.addEventListener('pointerup', () => { cancel(); if (held) { timer = setTimeout(hide, 1200); setTimeout(() => { held = false; }, 50); } }, true);
    document.addEventListener('pointercancel', () => { cancel(); if (held) timer = setTimeout(hide, 1200); held = false; }, true);
    document.addEventListener('click', (e) => { if (held) { held = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    document.addEventListener('contextmenu', (e) => { if (target(e)) e.preventDefault(); }, true);
  }
  root.GenesisTips = { SHORTCUTS, tipText, show, hide };
})(typeof window !== 'undefined' ? window : globalThis);
