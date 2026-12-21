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
