/* Genesis show setup (studio.html): one sheet picks the show, name and script, then starts the camera.
   Also notes which titles were on screen during a take, so the Editor can rebuild them as editable text.
   It drives existing controls only; it never touches camera, cutout, rendering or recording code. */
(function (root) {
  'use strict';
  const KEY_SHOW = 'genesis.flow.show';
  const load = (k, d) => { try { return JSON.parse(root.localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window */ } };

  /* ---- pure: samples of what was on screen [{t, items:{lt:'..', banner:'..', card:'..'}}] -> spans [{type, str, from, to}] ---- */
  function spans(samples, end) {
    const out = [], open = {};
    const close = (k, t) => { const o = open[k]; if (o && t - o.from >= 0.3) out.push({ type: k, str: o.str, from: +o.from.toFixed(2), to: +t.toFixed(2) }); delete open[k]; };
    (samples || []).forEach((s) => ['lt', 'banner', 'card'].forEach((k) => {
      const str = (s.items && s.items[k]) || '';
      if (open[k] && open[k].str !== str) close(k, s.t);
      if (str && !open[k]) open[k] = { str, from: s.t };
    }));
    Object.keys(open).forEach((k) => close(k, end));
    return out.sort((a, b) => a.from - b.from);
  }
  if (typeof module !== 'undefined') module.exports = { spans };
  const doc = root.document; if (!doc) return;

  const $ = (id) => doc.getElementById(id);
  const el = (tag, attrs, ...kids) => {
    const n = doc.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); });
    n.append(...kids); return n;
  };
  function say(text) {
    let t = $('flowSay'); if (!t) { t = el('div', { id: 'flowSay', class: 'flow-say', role: 'status' }); doc.body.append(t); }
    t.textContent = text; t.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => t.classList.remove('on'), 3200);
  }

  /* =============================== STUDIO =============================== */
  const SHOWS = [
    { id: 'news', name: 'News', about: 'Newsroom, ticker, LIVE tag', role: 'News anchor' },
    { id: 'podcast', name: 'Podcast', about: 'Podcast room, clean frame', role: 'Host' },
    { id: 'church', name: 'Church', about: 'Calm backdrop, gold titles', role: 'Minister' },
    { id: 'teacher', name: 'Tutorial', about: 'Classroom with a clock', role: 'Instructor' },
    { id: 'product', name: 'Product', about: 'Tall video for selling', role: 'Founder' },
    { id: 'interview', name: 'Interview', about: 'Interview studio', role: 'Guest' },
  ];
  let sheet = null, samples = [], t0 = 0, sampler = 0;
  const show = load(KEY_SHOW, { id: '', name: '', role: '', intro: true });
  const cameraOn = () => /previewing|recording/i.test(($('transportStatus') || {}).textContent || '');
  const recording = () => { const b = $('recordBtn'); return !!b && b.classList.contains('recording'); };

  function startCamera() {
    if (cameraOn()) { const r = $('recordBtn'); if (r) r.focus(); say('Camera is on. Press Record when ready'); return; }
    const b = $('startBtn'); if (b) b.click();
  }
  const setField = (id, value, type) => { const n = $(id); if (!n) return; if (type === 'check') { n.checked = value; n.dispatchEvent(new Event('change', { bubbles: true })); } else { n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); } };

  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
  function openSheet() {
    closeSheet();
    if (recording()) { say('Stop the recording before changing the show'); return; }
    const name = el('input', { type: 'text', id: 'flowName', maxlength: '60', placeholder: 'Your name', value: show.name || '' });
    const role = el('input', { type: 'text', id: 'flowRole', maxlength: '60', placeholder: 'Title or topic', value: show.role || '' });
    const script = el('textarea', { id: 'flowScript', rows: '3', placeholder: 'Optional: paste what you want to say. It scrolls on screen and is never recorded.' });
    script.value = ($('prompterScript') || {}).value || '';
    const intro = el('input', { type: 'checkbox', id: 'flowIntro' }); intro.checked = show.intro !== false;
    const keep = el('input', { type: 'checkbox', id: 'flowKeep' }); keep.checked = !!($('keepRawToggle') || {}).checked;
    let picked = show.id || 'podcast';
    const grid = el('div', { class: 'flow-shows', role: 'group', 'aria-label': 'Kind of show' });
    SHOWS.forEach((s) => {
      const b = el('button', { type: 'button', 'data-show': s.id, 'aria-pressed': String(s.id === picked), onclick: () => {
        picked = s.id; grid.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        role.placeholder = s.role;
        if (root.VS.Looks) root.VS.Looks.apply(s.id);          // the preview changes as you tap
      } }, el('b', {}, s.name), el('small', {}, s.about));
      grid.append(b);
    });
    const go = () => {
      Object.assign(show, { id: picked, name: name.value.trim(), role: role.value.trim(), intro: intro.checked }); save(KEY_SHOW, show);
      if (root.VS.Looks) root.VS.Looks.apply(picked);
      // a phone held upright makes a tall video
      if (root.matchMedia('(max-width: 900px)').matches && root.VS.applyConfigSnapshot) root.VS.applyConfigSnapshot({ aspect: '9:16' });
      if (show.name) { setField('gfxName', show.name); setField('gfxTitle', show.role); }
      if (script.value.trim()) { setField('prompterScript', script.value); setField('prompterShow', true, 'check'); }
      setField('keepRawToggle', keep.checked, 'check');
      closeSheet(); startCamera();
    };
    const check = (input, title, help) => el('label', { class: 'flow-check' }, input, el('span', {}, el('b', {}, title), el('small', {}, help)));
    sheet = el('div', { class: 'flow-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Set up your show' },
      el('div', { class: 'flow-card' },
        el('header', {}, el('h2', {}, 'Set up your show'), el('button', { type: 'button', class: 'flow-x', 'aria-label': 'Close', onclick: closeSheet }, '✕')),
        el('div', { class: 'flow-body' },
          el('h3', {}, 'What are you making?'), grid,
          el('h3', {}, 'Who is on screen?'), name, role,
          check(intro, 'Show my name when I start recording', 'It appears for 6 seconds.'),
          el('h3', {}, 'Script'), script,
          check(keep, 'Let me change the room and titles later', 'Keeps a clean camera copy. Uses more storage and battery.')),
        el('footer', {}, el('button', { type: 'button', class: 'flow-go', id: 'flowGo', onclick: go }, cameraOn() ? 'Apply' : 'Start camera'))));
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); e.stopPropagation(); });
    doc.body.append(sheet); sheet.querySelector('.flow-x').focus();
  }

  function onScreen() {
    const g = root.VS && root.VS.Graphics, items = {}; if (!g) return items;
    const s = g.state;
    if (g.isOn('lt')) items.lt = [s.lt.name, s.lt.title].filter(Boolean).join('\n');
    if (g.isOn('banner')) items.banner = [s.banner.label, s.banner.text].filter(Boolean).join(': ');
    if (g.isOn('card')) items.card = [s.card.title, s.card.sub].filter(Boolean).join('\n');
    return items;
  }
  const sample = () => samples.push({ t: (performance.now() - t0) / 1000, items: onScreen() });

  function initStudio() {
    const start = $('startBtn'); if (!start) return;
    const row = el('div', { class: 'flow-row' }); start.parentNode.insertBefore(row, start);
    row.append(el('button', { type: 'button', class: 'btn primary flow-start', id: 'flowStart', onclick: openSheet }, 'Set up a show'), start);
    start.classList.remove('primary');
    root.addEventListener('vs:recording-started', () => {
      closeSheet(); t0 = performance.now(); samples = []; clearInterval(sampler);
      if (show.intro !== false && show.name && root.VS.Graphics) root.VS.Graphics.showLT({ name: show.name, title: show.role }, 6);
      sample(); sampler = setInterval(sample, 200);
    });
    root.addEventListener('vs:recording-saved', (e) => {
      const d = e.detail || {}; clearInterval(sampler);
      if (t0) d.cues = spans(samples, (d.durationMs || (performance.now() - t0)) / 1000);   // studio-clean-take.js stores these with the take
      t0 = 0; samples = [];
    });
  }

  initStudio();
})(typeof window !== 'undefined' ? window : globalThis);
