/* Genesis Pro: the one badge, the toolbar count and the paywall sheet (Design Vision v3, section 9; C-06, C-07, K-13).
   Premium is not decided (K-12), so nothing here locks anything: the paywall never blocks preview and has no countdown.
   window.GenesisPro = { badge, count, paywall, COPY } */
(function (root) {
  'use strict';
  const COPY = {
    proAtExport: (names) => names.length + ' Pro item' + (names.length === 1 ? '' : 's') + ': ' + names.join(', ') + '. Replace with free or upgrade.',
    title: 'Genesis Pro', restore: 'Restore purchase', close: 'Close', priceUnset: 'Price is shown when Pro opens.',
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  /* The Genesis Pro mark: an alexandrite, a rare colour-changing gem. Display only: nothing is locked. */
  const GEM = "data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%2024%2024%27%3E%3Cdefs%3E%3ClinearGradient%20id%3D%27g%27%20x1%3D%270%27%20y1%3D%270%27%20x2%3D%271%27%20y2%3D%271%27%3E%3Cstop%20offset%3D%270%27%20stop-color%3D%27%235CF2C2%27/%3E%3Cstop%20offset%3D%27.45%27%20stop-color%3D%27%233E8BFF%27/%3E%3Cstop%20offset%3D%27.7%27%20stop-color%3D%27%239B4DFF%27/%3E%3Cstop%20offset%3D%271%27%20stop-color%3D%27%23FF3D7F%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath%20fill%3D%27url%28%23g%29%27%20d%3D%27M7%202h10l5%207-10%2013L2%209z%27/%3E%3Cpath%20fill%3D%27%23fff%27%20fill-opacity%3D%27.55%27%20d%3D%27M7%202l2%207H2zM9%209h6l-3%2013z%27/%3E%3Cpath%20fill%3D%27%23fff%27%20fill-opacity%3D%27.85%27%20d%3D%27M9%209l3-7%203%207z%27/%3E%3Cpath%20fill%3D%27%23120a3a%27%20fill-opacity%3D%27.25%27%20d%3D%27M15%209h7L12%2022z%27/%3E%3Cpath%20fill%3D%27%23fff%27%20d%3D%27M18.5%201l.8%202.7%202.7.8-2.7.8-.8%202.7-.8-2.7-2.7-.8%202.7-.8z%27/%3E%3C/svg%3E";
  /* What carries the mark. Edit this list to change what is Pro. */
  const MARKS = [
    '.tool-tab[data-target="panel-looks"]', '.tool-tab[data-target="panel-show"]', '.tool-tab[data-target="panel-graphics"]',
    '.tool-tab[data-target="panel-captions"]', '.tool-tab[data-target="panel-templates"]', '.tool-tab[data-target="panel-live"]',
    '.hx-tool[href="audio.html"]', '.hx-tool[href="call.html"]', '.hx-big--image'
  ].join(',');
  const HEADINGS = ['create a world', 'control from another phone', 'use a second phone', 'director mode', 'sharp edges (gpu)', 'clean plate (fixed camera)', 'background music'];
  let styled = false;
  function injectCss() {
    if (styled || typeof document === 'undefined' || !document.head) return; styled = true;
    const c = document.createElement('style');
    c.textContent = '.pro-badge,.pro-tag{gap:4px;background:linear-gradient(110deg,#0b1f3a,#2a1457 55%,#4a0f3f)!important;color:#fff!important;border:1px solid rgba(255,255,255,.35);border-radius:999px!important;letter-spacing:.08em}' +
      '.pro-badge::before,.pro-tag::before{content:"";width:13px;height:13px;flex:none;background:url("' + GEM + '") center/contain no-repeat;animation:gx-gem 4s linear infinite}' +
      '[data-gem]{position:relative}[data-gem]::after{content:"";position:absolute;top:3px;right:3px;width:16px;height:16px;z-index:3;pointer-events:none;background:url("' + GEM + '") center/contain no-repeat;animation:gx-gem 4s linear infinite}' +
      'h3[data-gem]::after,h4[data-gem]::after,summary[data-gem]::after{position:static;display:inline-block;margin-left:6px;vertical-align:-2px}' +
      '@keyframes gx-gem{0%,100%{filter:hue-rotate(0deg) drop-shadow(0 0 2px rgba(92,242,194,.8))}50%{filter:hue-rotate(110deg) drop-shadow(0 0 5px rgba(255,61,127,.95))}}' +
      '@media(prefers-reduced-motion:reduce){.pro-badge::before,.pro-tag::before,[data-gem]::after{animation:none}}';
    document.head.appendChild(c);
  }
  function mark() {
    const set = (n) => { if (!n.hasAttribute('data-gem')) { n.setAttribute('data-gem', ''); if (!n.title) n.title = 'Genesis Pro'; } };
    document.querySelectorAll(MARKS).forEach(set);
    document.querySelectorAll('h3,h4').forEach((h) => { if (HEADINGS.indexOf(h.textContent.trim().toLowerCase()) >= 0) set(h); });
    document.querySelectorAll('button').forEach((b) => { if (/\(moving\)\s*$/.test(b.textContent)) set(b); });
    document.querySelectorAll('img[src*="scene-premium"]').forEach((i) => { if (i.parentElement) set(i.parentElement); });
  }
  if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
    const start = () => { injectCss(); mark(); let q = false; new MutationObserver(() => { if (!q) { q = true; requestAnimationFrame(() => { q = false; mark(); }); } }).observe(document.body, { childList: true, subtree: true }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
  /* variant: 'tag' (inline, with the word), 'corner' (on a card or clip, same corner everywhere) */
  function badge(variant) {
    injectCss();
    const b = el('span', 'pro-badge' + (variant === 'corner' ? ' corner' : ''), 'PRO'); b.setAttribute('aria-label', 'Pro'); b.title = 'Pro'; return b;
  }
  /* K-13: how many placed items are Pro. Hidden at zero. */
  function count(project) {
    let n = 0; ((project && project.tracks) || []).forEach((t) => (t.clips || []).forEach((c) => { if (c.pro) n++; })); return n;
  }
  function setCount(node, project) {
    const n = count(project); node.hidden = n === 0; node.textContent = n ? n + ' Pro' : ''; node.setAttribute('aria-label', n + ' Pro item' + (n === 1 ? '' : 's') + ' in this project');
    return n;
  }
  /* opts: { items:[string], price:'$X / month' or '', onRestore(), onUpgrade() }. Resolves 'upgrade' | 'restore' | null. */
  function paywall(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const scrim = el('div', 'gs-scrim'), s = el('div', 'gs-sheet paywall'); s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', COPY.title);
      const prev = document.activeElement, done = (v) => { scrim.remove(); if (prev && prev.focus) try { prev.focus(); } catch (e) { /* gone */ } resolve(v); };
      const head = el('div', 'paywall-head'); head.append(el('h2', '', COPY.title), badge('tag')); s.appendChild(head);
      const ul = el('ul', 'paywall-items'); (opts.items || []).forEach((t) => ul.appendChild(el('li', '', t))); s.appendChild(ul);
      s.appendChild(el('p', 'paywall-price', opts.price || COPY.priceUnset));
      const acts = el('div', 'gs-acts');
      const restore = el('button', 'gs-btn', COPY.restore); restore.type = 'button'; restore.onclick = () => { if (opts.onRestore) opts.onRestore(); done('restore'); };
      const close = el('button', 'gs-btn', COPY.close); close.type = 'button'; close.onclick = () => done(null);
      acts.append(restore, close);
      if (opts.price) { const up = el('button', 'gs-btn key', 'Upgrade'); up.type = 'button'; up.onclick = () => { if (opts.onUpgrade) opts.onUpgrade(); done('upgrade'); }; acts.append(up); }
      s.appendChild(acts); scrim.appendChild(s); document.body.appendChild(scrim);
      scrim.addEventListener('click', (e) => { if (e.target === scrim) done(null); });
      scrim.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(null); });
      (s.querySelector('button') || s).focus();
    });
  }
  root.GenesisPro = { GEM, badge, count, setCount, paywall, COPY };
  if (typeof module !== 'undefined') module.exports = root.GenesisPro;
})(typeof window !== 'undefined' ? window : globalThis);
