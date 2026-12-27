/* Appearance: Light, Dark or follow the phone, plus a small Configure box for single screens. Mounts into every [data-appearance]. */
(function () {
  'use strict';
  const KEY = 'genesis.appearance.v1';
  const SCREENS = [['home', 'Home'], ['studio', 'Studio'], ['editor-pro', 'Editor'], ['image', 'Create'], ['library', 'Library'], ['me', 'Me']];
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const save = (s) => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); localStorage.removeItem('genesis.screens.v1'); } catch (e) {}
    window.dispatchEvent(new Event('genesis:appearance')); /* screen-theme.js repaints in place: no reload, no white flash */
  };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; if (tag === 'button') n.type = 'button'; return n; };

  document.querySelectorAll('[data-appearance]').forEach((box) => {
    box.className = 'hub-seg'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Appearance');
    const main = [], rows = [];
    const paint = () => {
      const s = read(), screens = s.screens || {};
      main.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === (s.mode || 'dark'))));
      rows.forEach(([page, v, b]) => b.setAttribute('aria-pressed', String(v === (screens[page] || ''))));
    };
    [['light', 'Light'], ['dark', 'Dark'], ['system', 'Auto']].forEach(([v, label]) => {
      const b = el('button', '', label);
      b.addEventListener('click', () => { save(Object.assign(read(), { mode: v, screens: {} })); paint(); });
      main.push([v, b]); box.appendChild(b);
    });

    const dots = el('button', 'ap-dots', '\u22ee'), chip = el('button', 'ap-chip', 'Configure'), list = el('div', 'ap-list');
    dots.setAttribute('aria-label', 'More appearance options');
    const show = (btn, panel, open) => { panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
    dots.addEventListener('click', () => { const open = chip.hidden; show(dots, chip, open); if (!open) show(chip, list, false); });
    chip.addEventListener('click', () => show(chip, list, list.hidden));

    SCREENS.forEach(([page, name]) => {
      const row = el('div', 'ap-row'), seg = el('div', 'hub-seg');
      seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', name);
      [['', 'Same'], ['light', 'Light'], ['dark', 'Dark']].forEach(([v, label]) => {
        const b = el('button', '', label);
        b.addEventListener('click', () => {
          const s = read(), screens = s.screens || {};
          if (v) screens[page] = v; else delete screens[page];
          save(Object.assign(s, { screens })); paint();
        });
        rows.push([page, v, b]); seg.appendChild(b);
      });
      row.append(el('span', '', name), seg); list.appendChild(row);
    });

    box.appendChild(dots); box.after(chip, list);
    show(dots, chip, box.hasAttribute('data-open')); show(chip, list, box.hasAttribute('data-open'));
    paint();
    window.addEventListener('pageshow', paint);
  });
})();
