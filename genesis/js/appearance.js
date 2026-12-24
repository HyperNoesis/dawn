/* The one appearance choice: Light, Dark or follow the phone. Mounts into every [data-appearance]. */
(function () {
  'use strict';
  const KEY = 'genesis.appearance.v1';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  document.querySelectorAll('[data-appearance]').forEach((box) => {
    const mode = read().mode || 'dark';
    box.className = 'hub-seg'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Appearance');
    [['light', 'Light'], ['dark', 'Dark'], ['system', 'Auto']].forEach(([v, label]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(v === mode));
      b.addEventListener('click', () => {
        try { localStorage.setItem(KEY, JSON.stringify(Object.assign(read(), { mode: v, screens: {} }))); localStorage.removeItem('genesis.screens.v1'); } catch (e) {}
        location.reload();
      });
      box.appendChild(b);
    });
    const more = document.createElement('a'); more.href = 'appearance.html'; more.textContent = '\u22ee';
    more.title = 'Configure'; more.setAttribute('aria-label', 'Configure each screen'); more.style.cssText = 'padding:4px 10px;align-self:center;text-decoration:none;color:inherit';
    box.appendChild(more);
  });
})();
