/* Genesis desktop tooltips with shortcuts (Design Vision v3, section 14, C-11). Fine pointers only; touch never sees them.
   Any button with an aria-label or title gets a tooltip after 500 ms. A key is appended when the control is in SHORTCUTS. */
(function (root) {
  'use strict';
  const mod = /Mac|iPhone|iPad/.test((root.navigator && root.navigator.platform) || '') ? 'Cmd' : 'Ctrl';
  const SHORTCUTS = { btnPlay: 'Space', btnUndo: mod + '+Z', btnRedo: mod + '+Shift+Z', btnMark: 'M', btnFit: 'F', btnZoomIn: '+', btnZoomOut: '-', btnExport: mod + '+E', btnFull: '', btnClose: '', btnSnap: '', btnAdd: '' };
  const tipText = (b) => { const label = b.getAttribute('data-tip') || b.getAttribute('aria-label') || b.getAttribute('title') || ''; const key = b.dataset.key || SHORTCUTS[b.id] || ''; return { label, key }; };
  if (!root.document || !root.matchMedia || !root.matchMedia('(pointer:fine)').matches) { root.GenesisTips = { SHORTCUTS, tipText }; return; }
  let tip = null, timer = 0;
  const hide = () => { clearTimeout(timer); if (tip) { tip.remove(); tip = null; } };
  function show(b) {
    const t = tipText(b); if (!t.label) return; hide();
    tip = document.createElement('div'); tip.className = 'gs-tip'; tip.setAttribute('role', 'tooltip'); tip.textContent = t.label;
    if (t.key) { const k = document.createElement('kbd'); k.textContent = t.key; tip.appendChild(k); }
    document.body.appendChild(tip);
    const r = b.getBoundingClientRect(), w = tip.offsetWidth, x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), root.innerWidth - w - 8);
    const below = r.top < 48; tip.style.left = x + 'px'; tip.style.top = (below ? r.bottom + 8 : r.top - tip.offsetHeight - 8) + 'px';
  }
  const target = (e) => (e.target && e.target.closest ? e.target.closest('button[aria-label],button[title],[role="button"][aria-label]') : null);
  document.addEventListener('pointerover', (e) => { const b = target(e); if (!b || b.disabled) return; clearTimeout(timer); timer = setTimeout(() => show(b), 500); });
  document.addEventListener('pointerout', (e) => { if (target(e)) hide(); });
  document.addEventListener('pointerdown', hide, true); document.addEventListener('keydown', hide, true);
  root.GenesisTips = { SHORTCUTS, tipText, show, hide };
})(typeof window !== 'undefined' ? window : globalThis);
