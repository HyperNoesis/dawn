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
    strip.innerHTML = '<b><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z"/></svg> AI</b><span></span>'; strip.lastChild.textContent = 'Cutout: ' + quality + ' · ' + tail;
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
    const heads = Array.from(sec.querySelectorAll('h3,h4'));
    heads.forEach((h, i) => {
      const name = h.textContent.trim(), controls = Array.from(start.keys()).filter((el) => sec.contains(el) && resettable(el) && after(h, el) && (!heads[i + 1] || after(el, heads[i + 1])));
      if (AI.indexOf(name) >= 0) { const m = document.createElement('span'); m.className = 'v3-ai'; m.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z"/></svg> AI'; h.appendChild(m); }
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
  /* the group name sits in the sheet header: "Scene · Looks" */
  const title = document.getElementById('inspTitle');
  function syncGroup() {
    if (!title) return; const tab = rail.querySelector('.tool-tab.active'), key = tab ? tab.dataset.target.replace('panel-', '') : '', g = GROUP[key] || '';
    if (g && g !== title.textContent.trim()) title.dataset.group = g; else delete title.dataset.group;
  }
  if (title) { new MutationObserver(syncGroup).observe(title, { childList: true, characterData: true, subtree: true }); rail.addEventListener('click', () => setTimeout(syncGroup, 0)); syncGroup(); }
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

/* Studio pass: captions language and style, live fps and heat line in Quality, haptics on record and tool taps. Presentation and settings only. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const lang = $('captionLang'), size = $('captionSize'), bar = $('captionBar');
  if (lang) { lang.value = LS.get('vs_cap_lang') || ''; lang.addEventListener('change', () => LS.set('vs_cap_lang', lang.value)); }
  if (size && bar) { const apply = () => { bar.dataset.size = size.value; LS.set('vs_cap_size', size.value); }; size.value = LS.get('vs_cap_size') || 'm'; size.addEventListener('change', apply); apply(); }

  /* Quality: the live frame rate and the governor's honest heat line */
  const live = $('qualityLive');
  const WARN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/></svg>';
  let lastLive = '';
  function syncLive() {
    if (!live) return;
    const fps = /FPS:\s*(\d+)/.exec(($('stats') || {}).textContent || ''), state = (($('transportStatus') || {}).textContent || '').trim();
    const on = /previewing|recording/i.test(state), banner = $('degradeBanner'), bt = banner ? (banner.textContent || '').trim() : '', warm = banner && banner.classList.contains('show') && /running warm/i.test(bt);
    const html = on && fps ? '<b>' + fps[1] + ' fps</b> now' + (warm ? '<span class="v3-heat">' + WARN + 'Running warm. Quality lowered to keep recording.</span>' : '<span class="v3-cool">Running cool</span>') : 'Start the camera to see the live frame rate.';
    if (html !== lastLive) { lastLive = html; live.innerHTML = html; }
  }
  setInterval(syncLive, 1000); syncLive();

  /* K-03 haptics: light tick on a tool tap, medium on record start and stop. The browser ignores it when the system has vibration off; reduced motion turns it off here. */
  const buzz = (ms) => { try { if (navigator.vibrate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(ms); } catch (e) {} };
  const rail = $('toolRail'), recBtn = $('recordBtn');
  if (rail) rail.addEventListener('click', (e) => { if (e.target.closest('.tool-tab')) buzz(8); });
  if (recBtn) recBtn.addEventListener('click', () => buzz(24));
})();
