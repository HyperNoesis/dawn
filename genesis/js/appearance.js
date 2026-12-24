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
        try { localStorage.setItem(KEY, JSON.stringify(Object.assign(read(), { mode: v }))); localStorage.removeItem('genesis.screens.v1'); } catch (e) {}
        location.reload();
      });
      box.appendChild(b);
    });
  });
})();
