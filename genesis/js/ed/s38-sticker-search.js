/* Step 2.15 F497: searchable names for the existing on-device animated sticker library. */
(function (root) {
  'use strict';

  function fold(value) {
    return String(value == null ? '' : value).toLowerCase()
      .normalize('NFKD').replace(/\p{M}/gu, '')
      .replace(/[-_]+/g, ' ')
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function searchNames(names, query) {
    const list = Array.isArray(names) ? names : [];
    const terms = fold(query).split(' ').filter(Boolean);
    if (!terms.length) return list.slice();
    return list.filter((name) => {
      const candidate = fold(name);
      return terms.every((term) => candidate.includes(term));
    });
  }

  const api = { fold, searchNames };
  root.EdStickerSearch = api;
  if (typeof module !== 'undefined') module.exports = api;

  const U = root.EdUI;
  if (!root.document || !U || !U.PANELS || !U.PANELS.sticker || typeof U.h !== 'function') return;

  const panel = U.PANELS.sticker;
  const originalBuild = panel.build;
  if (panel.__s38SearchInstalled || typeof originalBuild !== 'function') return;
  panel.__s38SearchInstalled = true;

  panel.build = function (body) {
    const result = originalBuild.apply(this, arguments);
    const grid = body.querySelector('[data-lib="animated"]');
    if (!grid || !grid.parentNode || grid.parentNode.querySelector('[data-act="sticker-search"]')) return result;

    const input = U.h('input', {
      type: 'search',
      class: 'txt sticker-search',
      placeholder: 'Search animated stickers',
      'aria-label': 'Search animated stickers',
      'data-act': 'sticker-search',
      autocomplete: 'off',
      spellcheck: 'false'
    });
    const status = U.h('p', {
      class: 'mut small',
      'data-act': 'sticker-search-status',
      'aria-live': 'polite'
    }, 'Loading animated stickers…');

    function apply() {
      const buttons = Array.from(grid.querySelectorAll('button[aria-label]'));
      const labels = buttons.map((button) => button.getAttribute('aria-label') || '');
      const matches = new Set(searchNames(labels, input.value));
      let visible = 0;
      buttons.forEach((button, index) => {
        button.hidden = !matches.has(labels[index]);
        if (!button.hidden) visible++;
      });
      const query = input.value.trim();
      status.textContent = query
        ? visible + ' of ' + buttons.length + ' animated stickers match.'
        : buttons.length + ' animated stickers';
    }

    input.addEventListener('input', apply);
    const listObserver = new root.MutationObserver(apply);
    listObserver.observe(grid, { childList: true });
    const cleanupObserver = new root.MutationObserver(() => {
      if (!grid.isConnected) {
        listObserver.disconnect();
        cleanupObserver.disconnect();
      }
    });
    cleanupObserver.observe(root.document.body, { childList: true, subtree: true });

    const styleId = 's38-sticker-search-style';
    if (!root.document.getElementById(styleId)) {
      const style = root.document.createElement('style');
      style.id = styleId;
      style.textContent = '.sticker-search{display:block;width:100%;min-height:44px;margin:8px 0;box-sizing:border-box}';
      root.document.head.append(style);
    }

    grid.parentNode.insertBefore(input, grid);
    grid.parentNode.insertBefore(status, grid);
    apply();
    return result;
  };
})(typeof window !== 'undefined' ? window : globalThis);
