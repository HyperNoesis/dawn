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
