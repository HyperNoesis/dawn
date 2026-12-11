// C-08: Metered chip and New dot hooks. Both are off until flags.json switches them on (meteredChips, newDots).
// Mark a spot with <span data-hook="metered" data-uses="2 uses"></span> or <span data-hook="new" data-what="Captions"></span>; or call VS.hooks.attach(el, 'metered', '2 uses') from script.
(function (root) {
  'use strict';
  const VS = root.VS = root.VS || {};
  const on = (k) => !!(VS.Flags && VS.Flags.get(k));
  function paint(el) {
    const kind = el.getAttribute('data-hook'); el.className = 'hook-' + kind;
    if (kind === 'metered' && on('meteredChips')) { el.textContent = el.getAttribute('data-uses') || ''; el.hidden = !el.textContent; }
    else if (kind === 'new' && on('newDots')) { el.textContent = ''; el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'New' + (el.getAttribute('data-what') ? ': ' + el.getAttribute('data-what') : '')); el.hidden = false; }
    else { el.textContent = ''; el.hidden = true; }
  }
  function scan(scope) { (scope || document).querySelectorAll('[data-hook]').forEach(paint); }
  function attach(host, kind, text) { const el = document.createElement('span'); el.setAttribute('data-hook', kind); if (kind === 'metered') el.setAttribute('data-uses', text || ''); else el.setAttribute('data-what', text || ''); host.appendChild(el); paint(el); return el; }
  VS.hooks = { scan, attach, paint };
  if (typeof document !== 'undefined') { const go = () => { scan(); if (VS.Flags && VS.Flags.load) VS.Flags.load().then(() => scan()); }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go(); }
})(typeof window !== 'undefined' ? window : globalThis);
