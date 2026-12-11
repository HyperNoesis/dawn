/* Design Vision v3, D5. Presentation only: tap the open tool again to close it, and a one-line status strip under the picture.
   Never starts the camera or touches rendering, segmentation or recording. */
(function () {
  'use strict';
  const shell = document.getElementById('studioShell'), rail = document.getElementById('toolRail'), area = document.querySelector('.preview-area');
  if (!shell || !rail || !area) return;
  const phone = window.matchMedia('(max-width: 700px)');
  let wasOpen = false, target = null;
  /* capture phase runs before the shell opens or switches the sheet */
  rail.addEventListener('click', (e) => {
    const tab = e.target.closest('.tool-tab'); wasOpen = !!tab && phone.matches && shell.classList.contains('sheet-open') && tab.classList.contains('active'); target = tab;
  }, true);
  rail.addEventListener('click', (e) => {
    if (wasOpen && e.target.closest('.tool-tab') === target) { const close = document.getElementById('inspClose'); if (close) close.click(); }
    wasOpen = false;
  });
  const strip = document.createElement('div'); strip.className = 'stage-strip'; area.appendChild(strip);
  const text = (id) => { const el = document.getElementById(id); return el ? (el.textContent || '').trim() : ''; };
  let last = '';
  function sync() {
    const quality = text('qualityHud') || 'Auto', state = text('transportStatus') || 'Camera off', fps = /FPS:\s*(\d+)/.exec(text('stats'));
    const live = /previewing|recording/i.test(state), tail = live && fps ? fps[1] + ' fps' : state;
    if (quality + tail === last) return; last = quality + tail;
<<<<<<< HEAD
    strip.innerHTML = '<b><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z"/></svg> AI</b><span></span>'; strip.lastChild.textContent = 'Cutout: ' + quality + ' · ' + tail;
=======
    strip.innerHTML = '<b>✦ AI</b><span></span>'; strip.lastChild.textContent = 'Cutout: ' + quality + ' · ' + tail;
>>>>>>> origin/genesis/v3-design-complete
  }
  setInterval(sync, 1000); sync();
})();

/* D6: every panel names its group, marks model-backed features, resets a group, explains disabled controls and has an empty state. */
(function () {
  'use strict';
  const panel = document.querySelector('.control-panel'), rail = document.getElementById('toolRail');
  if (!panel || !rail) return;
  const GROUP = { env: 'Scene', looks: 'Scene', composition: 'Scene', realism: 'Scene', refine: 'Scene', quality: 'Scene', camera: 'Camera and mic', audio: 'Camera and mic',
    graphics: 'Content', prompter: 'Content', captions: 'Content', show: 'Content', content: 'Content', templates: 'Content', live: 'Output', recordings: 'Output', advanced: 'Advanced' };
  const AI = ['Create a world', 'Make it believable', 'Background removal', 'Live captions'];
  const sections = Array.from(panel.querySelectorAll('.control-section'));
  /* defaults come from the markup where it states them, otherwise from what the page started with */
  const start = new Map();
  panel.querySelectorAll('input[type=range],input[type=checkbox],input[type=number],select').forEach((el) => {
    let d;
    if (el.type === 'checkbox') d = el.defaultChecked;
    else if (el.tagName === 'SELECT') { const o = el.querySelector('option[selected]'); d = o ? o.value : el.value; } else d = el.getAttribute('value') !== null ? el.getAttribute('value') : el.value;
    start.set(el, d);
  });
  const resettable = (el) => !/camera|mic|device|source|model/i.test(el.id) && !el.closest('[hidden]');
  const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  sections.forEach((sec) => {
    const key = sec.id.replace('panel-', ''), crumb = document.createElement('p'); crumb.className = 'v3-crumb'; crumb.textContent = GROUP[key] || ''; sec.prepend(crumb);
    const heads = Array.from(sec.querySelectorAll('h3'));
    heads.forEach((h, i) => {
      const name = h.textContent.trim(), controls = Array.from(start.keys()).filter((el) => sec.contains(el) && resettable(el) && after(h, el) && (!heads[i + 1] || after(el, heads[i + 1])));
<<<<<<< HEAD
      if (AI.indexOf(name) >= 0) { const m = document.createElement('span'); m.className = 'v3-ai'; m.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z"/></svg> AI'; h.appendChild(m); }
=======
      if (AI.indexOf(name) >= 0) { const m = document.createElement('span'); m.className = 'v3-ai'; m.textContent = '✦ AI'; h.appendChild(m); }
>>>>>>> origin/genesis/v3-design-complete
      if (!controls.some((el) => el.type === 'range') && controls.length < 2) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'v3-reset'; b.textContent = 'Reset'; b.setAttribute('aria-label', 'Reset ' + name);
      b.addEventListener('click', () => controls.forEach((el) => {
        const d = start.get(el);
        if (el.type === 'checkbox') { if (el.checked !== d) el.click(); return; }
        if (el.value === d) return; el.value = d; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      }));
      h.appendChild(b);
    });
  });
  const seg = document.getElementById('segState');
  if (seg) { const n = document.createElement('p'); n.className = 'v3-note'; n.textContent = 'The cutout model is downloaded the first time you start the camera: 2 to 15 MB depending on quality. Best on Wi-Fi.'; seg.after(n); }
  const EMPTY = { recordingsList: 'No takes yet. Record one in Studio.', templateList: 'No saved setups yet. Save one above.', captionsList: 'Captions appear here while you record or go live.' };
  Object.keys(EMPTY).forEach((id) => { const el = document.getElementById(id); if (el) el.dataset.empty = EMPTY[id]; });
  /* a disabled control always says why */
  const why = () => panel.querySelectorAll('.control-section button, .control-section select, .control-section input').forEach((el) => {
    const next = el.nextElementSibling, has = next && next.classList.contains('v3-why');
    if (el.disabled && !el.closest('[hidden]') && !has) {
      const live = /previewing|recording/i.test((document.getElementById('transportStatus') || {}).textContent || '');
      const n = document.createElement('small'); n.className = 'v3-why'; n.textContent = 'Not available: ' + (el.title || (live ? 'finish the step above first.' : 'start the camera first.')); el.after(n);
    } else if (!el.disabled && has) next.remove();
  });
  new MutationObserver(why).observe(panel, { subtree: true, attributes: true, attributeFilter: ['disabled'] }); why();
})();
