// S35: internal pages carry a fixed "Internal" label so nobody mistakes them for product screens.
(function () {
  'use strict';
  if (document.getElementById('internalLabel')) return;
  var el = document.createElement('div'); el.id = 'internalLabel'; el.textContent = 'Internal'; el.setAttribute('role', 'note');
  el.style.cssText = 'position:fixed;top:env(safe-area-inset-top,0px);right:0;z-index:2147483000;padding:2px 10px;font:600 12px/20px system-ui,sans-serif;background:var(--a-hover,#232326);color:var(--a-text-2,#B4B0A8);border-bottom-left-radius:6px;pointer-events:none';
  (document.body || document.documentElement).appendChild(el);
})();
