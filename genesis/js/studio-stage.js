/* Phone room strip: one swipe to change room. It only presses the existing room cards. */
(function () {
  'use strict';
  const grid = document.getElementById('envMiniGrid'), body = document.getElementById('studioBody'), dock = document.getElementById('atDock'), rec = document.getElementById('recordBtn');
  if (!grid || !body || !dock) return;
  const strip = document.createElement('div');
  strip.id = 'atRooms'; strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Choose a room');
  body.insertBefore(strip, dock);
  function mark() {
    strip.querySelectorAll('button').forEach((b) => {
      const c = grid.querySelector('.env-card[data-id="' + CSS.escape(b.dataset.id) + '"]');
      b.setAttribute('aria-pressed', String(!!c && c.classList.contains('selected')));
    });
    strip.classList.toggle('is-busy', !!rec && rec.classList.contains('recording'));
  }
  function build() {
    strip.textContent = '';
    grid.querySelectorAll('.env-card').forEach((card) => {
      const b = document.createElement('button'), pic = document.createElement('i'), name = document.createElement('b'), thumb = card.querySelector('.env-thumb');
      b.type = 'button'; b.dataset.id = card.dataset.id;
      if (thumb) pic.style.cssText = thumb.getAttribute('style') || '';
      name.textContent = (card.querySelector('.env-name') || card).textContent.trim();
      b.append(pic, name); b.addEventListener('click', () => card.click()); strip.append(b);
    });
    mark();
  }
  new MutationObserver(build).observe(grid, { childList: true });
  new MutationObserver(mark).observe(grid, { subtree: true, attributes: true, attributeFilter: ['class'] });
  if (rec) new MutationObserver(mark).observe(rec, { attributes: true, attributeFilter: ['class'] });
  build();
})();

/* Teleprompter bar on the picture: script scrolling is controlled here, recording stays on the Record button. */
(function () {
  'use strict';
  const box = document.getElementById('prompter'), toggle = document.getElementById('prompterToggle'), frame = document.getElementById('previewFrame');
  if (!box || !toggle || !frame) return;
  const bar = document.createElement('div');
  bar.id = 'atScroll'; bar.hidden = true; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Script scrolling');
  const cmd = (c) => { if (window.VS && window.VS.prompter) window.VS.prompter.command(c); };
  const icon = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
  const button = (c, label, html) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.cmd = c; b.setAttribute('aria-label', label); b.innerHTML = html;
    b.addEventListener('click', (e) => { e.stopPropagation(); cmd(c); }); bar.append(b); return b;
  };
  button('top', 'Back to the top of the script', icon('M5 5h14M12 20V9M7 14l5-5 5 5'));
  button('slower', 'Scroll slower', icon('M5 12h14'));
  const main = button('toggle', 'Scroll script', '');
  button('faster', 'Scroll faster', icon('M5 12h14M12 5v14'));
  bar.addEventListener('pointerdown', (e) => e.stopPropagation());
  frame.append(bar);
  function sync() {
    bar.hidden = box.style.display === 'none';
    const on = toggle.getAttribute('aria-pressed') === 'true';
    main.innerHTML = icon(on ? 'M8 5v14M16 5v14' : 'M8 5l11 7-11 7z') + '<span>' + (on ? 'Pause script' : 'Scroll script') + '</span>';
    main.setAttribute('aria-label', on ? 'Pause script' : 'Scroll script'); main.setAttribute('aria-pressed', String(on));
  }
  new MutationObserver(sync).observe(box, { attributes: true, attributeFilter: ['style'] });
  new MutationObserver(sync).observe(toggle, { attributes: true, attributeFilter: ['aria-pressed'] });
  sync();
})();
