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
  /* variant: 'tag' (inline, with the word), 'corner' (on a card or clip, same corner everywhere) */
  function badge(variant) {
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
  root.GenesisPro = { badge, count, setCount, paywall, COPY };
  if (typeof module !== 'undefined') module.exports = root.GenesisPro;
})(typeof window !== 'undefined' ? window : globalThis);
