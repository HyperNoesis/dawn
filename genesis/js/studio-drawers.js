/* Tidies every Studio drawer: one section open and the rest folded, long explanations behind "About this",
   one "start the camera" line instead of one per button. It only moves existing elements; IDs and listeners stay. */
(function () {
  'use strict';
  const panel = document.querySelector('.control-panel'); if (!panel) return;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  /* explanations that never change; status lines are left alone */
  const STATIC_IDS = ['autoStartHelp', 'recFormatNote', 'deviceTierNote', 'captionNote', 'mixDenoiseNote', 'prompterLearnNote'];

  /* diagnostics belong in Diagnostics, not in the middle of Cutout */
  const diag = document.querySelector('#panel-refine details.seg-diag'), adv = document.getElementById('panel-advanced');
  if (diag && adv) adv.append(diag);

  function foldNotes(root) {
    root.querySelectorAll('p.honesty-note, p.v3-note, p.muted').forEach((p) => {
      if (p.closest('.at-why') || (p.id && !STATIC_IDS.includes(p.id)) || (!p.id && p.textContent.trim().length < 70)) return;
      const prev = p.previousElementSibling;
      if (prev && prev.classList.contains('at-why')) { prev.append(p); return; }   // neighbouring notes share one link
      const d = el('details', 'at-why'); d.append(el('summary', '', 'About this')); p.before(d); d.append(p);
    });
  }
  function foldSections(section) {
    const heads = [...section.querySelectorAll('h3, h4')].filter((h) => !h.closest('.at-sec, .show-editor, #liveWizard, #obsHelp'));
    if (heads.length < 2) return;
    heads.forEach((h, i) => {
      const d = el('details', 'at-sec'), s = el('summary'); d.open = i === 0;
      let n = h.nextSibling; const rest = [];
      while (n && !(n.nodeType === 1 && (n.matches('h3, h4, .at-sec') || n.querySelector('h3, h4')))) { rest.push(n); n = n.nextSibling; }
      h.before(d); s.append(h); d.append(s, ...rest);
    });
  }
  panel.querySelectorAll('.control-section').forEach((s) => { foldNotes(s); foldSections(s); });

  /* one plain line per drawer instead of a warning under every greyed-out button */
  const hint = el('p', 'at-needcam', 'Start the camera to use the greyed-out buttons.');
  const head = panel.querySelector('.insp-head'); if (head) head.after(hint); else panel.prepend(hint);
  const sync = () => {
    panel.querySelectorAll('.control-section').forEach(foldNotes);        // some notes are written after the page loads
    const active = panel.querySelector('.control-section.active'), rec = document.getElementById('recordBtn');
    const waiting = !!active && !!active.querySelector('.v3-why') && !!rec && rec.disabled && !rec.classList.contains('recording');
    if (hint.hidden === waiting) hint.hidden = !waiting;
  };
  sync(); setInterval(sync, 700);
})();

/* Studio frame: tall picture by default, teleprompter beside it, and no buttons that do nothing. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const shell = $('studioShell'), frame = $('previewFrame'), box = $('prompter'), cam = $('video');
  if (!shell || !frame) return;
  const told = new Set();
  ['sceneToggle', 'sceneDeskOn', 'abPreviewToggle', 'correctionToggle', 'brushModeControl', 'brushSizeRange', 'layoutModeSelect',
    'gradeList', 'gradeStrength', 'gradeExposure', 'gradeTemp', 'gradeTint', 'gradePhoto', 'gradeReset', 'smartLight', 'skinAmount'].forEach((id) => {
    const n = $(id); if (!n) return;
    const row = n.closest('label, .field') || n;
    row.inert = true; row.style.opacity = '.4';
    const section = n.closest('.control-section');
    if (section && !told.has(section)) {
      told.add(section);
      const p = document.createElement('p'); p.textContent = 'Greyed-out controls do not work with the current cut-out yet.';
      section.prepend(p);
    }
  });
  let applied = '';
  function tall() {
    let picked = false; try { picked = localStorage.getItem('genesis.studio.shapePicked') === '1'; } catch (e) { /* private window */ }
    if (picked || /[?&]template=/.test(location.search) || !window.VS || !window.VS.applyConfigSnapshot) return;
    const live = !!(cam && cam.videoWidth);
    const aspect = window.matchMedia('(max-width: 900px) and (orientation: portrait)').matches ? '9:16' : '16:9';
    const rec = $('recordBtn');
    // turning the phone re-shapes the picture, but never in the middle of a recording
    if (applied === live + aspect || (rec && rec.classList.contains('recording'))) return;
    applied = live + aspect;
    window.VS.applyConfigSnapshot({ aspect });
  }
  const home = box && box.parentElement, style = box && box.getAttribute('style');
  function place() {
    if (!box || box.style.display === 'none') return;
    const btn = frame.querySelector('[data-cmd="toggle"]');
    if (btn) Object.assign(btn.parentElement.style, { top: 'auto', bottom: '12px' });
    const area = (frame.closest('.preview-area') || frame.parentElement).getBoundingClientRect(), f = frame.getBoundingClientRect();
    const [a, b] = String(shell.dataset.shape || '9:16').split(':').map(Number);
    const right = f.left + (f.width + Math.min(f.width, f.height * a / b)) / 2;
    const room = area.right - right - 24;
    if (room >= 240) {
      if (box.parentElement !== document.body) document.body.appendChild(box);
      Object.assign(box.style, { position: 'fixed', left: right + 12 + 'px', right: 'auto', width: Math.min(room, 380) + 'px', top: f.top + 'px', height: f.height * 0.75 + 'px', zIndex: '60', background: 'rgba(0,0,0,.82)', color: '#fff' });
    } else {
      if (box.parentElement !== home) { home.appendChild(box); box.setAttribute('style', style); box.style.display = 'block'; }
      box.style.height = '26%'; box.style.top = '2%';
    }
  }
  setInterval(() => { tall(); place(); }, 500);
})();
