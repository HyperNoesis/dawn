/* Phone editor screen, arranged the way people already know it: a clean top, one row of controls under the picture,
   Mute and Cover at the start of the timeline, and one swipeable tool row with the everyday tools first.
   Nothing is removed: the extra buttons move to the end of the tool row. */
(function (root) {
  'use strict';
  const U = root.EdUI;
  if (!U || !U.hooks) return;
  const $ = U.$, h = U.h, S = U.S, M = U.M, phone = root.matchMedia('(max-width:640px)');
  /* the order of the row, by label; anything not listed keeps its place after these */
  const HOME = ['Edit', 'Audio', 'Text', 'Captions', 'Overlay', 'Effects', 'Filters', 'Adjust', 'Ratio', 'Stickers', 'Media'];
  const CLIP = ['Back', 'Split', 'Volume', 'Animation', 'Effects', 'Delete', 'Edit', 'Style', 'Speed', 'Duplicate', 'Cutout', 'Filters', 'Adjust', 'Effects', 'Duplicate', 'Replace', 'Crop & mask', 'Reverse', 'Freeze', 'Rejuvini AI'];
  const MOVED = ['#topStrip button', '#stage .view-btn', '#stage .loop-pill', '.trans .tr button'];

  /* short names under the moved buttons */
  const SHORT = [[/version|history/i, 'History'], [/save project|share/i, 'Save as'], [/command/i, 'Search'], [/mix/i, 'Mix'], [/view/i, 'View'], [/loop/i, 'Loop'], [/compare|original/i, 'Compare'], [/timeline tools/i, 'Tracks'], [/magnet/i, 'Magnet'], [/marker/i, 'Marker'], [/fit/i, 'Fit'], [/snap/i, 'Snap'], [/zoom.*out/i, 'Zoom out'], [/zoom.*in/i, 'Zoom in']];
  const short = (n) => (SHORT.find((x) => x[0].test(n)) || [0, n])[1];
  /* the chosen clip, or else the one under the playhead on the main track */
  function current() {
    const f = S.sel && M.findClip(S.p, S.sel); if (f) return f.c;
    const main = M.mainTrack(S.p), t = S.eng.t;
    return main && (main.clips.find((c) => t >= c.start && t < c.start + c.dur) || main.clips[0]);
  }
  function keyframe() {
    const c = S.p && current(); if (!c || c.type === 'audio') { U.toast('Add a clip first'); return; }
    U.edit(() => { M.toggleKf(c, Math.min(Math.max(S.eng.t - c.start, 0), c.dur)); });
    U.toast(M.hasKf(c) ? 'Keyframe set. Move the playhead and change the clip' : 'Keyframe removed');
  }

  let watching = null;
  function arrange() {
    const bar = $('#tools'); if (!bar || !phone.matches || !S.p) return;
    if (watching) watching.disconnect();
    const label = (b) => b.textContent.trim(), picked = !!(S.sel || (S.multi && S.multi.length));
    bar.querySelectorAll('.tool-group,.ph-moved,.ph-edit').forEach((n) => n.remove());
    if (!picked) {
      bar.prepend(h('button', { type: 'button', class: 'tool ph-edit', onclick: () => { const c = current(); if (c) U.selectClip(c.id); else U.openTool('media'); } }, U.I('scissors', 22), h('span', null, 'Edit')));
      MOVED.forEach((q) => document.querySelectorAll(q).forEach((src) => {
        if (src.hidden) return;
        const name = (src.getAttribute('aria-label') || src.title || src.textContent).trim().replace(/ (on|off)$/i, '');
        const icon = src.querySelector('svg'), b = h('button', { type: 'button', class: 'tool ph-moved' + (src.classList.contains('on') ? ' on' : ''), 'aria-label': short(name), title: name, onclick: (e) => { e.stopPropagation(); src.click(); setTimeout(arrange, 0); } });
        b.append(icon ? icon.cloneNode(true) : U.I('layers', 22), h('span', null, short(name)));
        bar.append(b);
      }));
    }
    const order = picked ? CLIP : HOME, tools = Array.from(bar.querySelectorAll(':scope > .tool'));
    const rank = (b) => { const i = order.indexOf(label(b)); return i < 0 ? order.length : i; };
    tools.map((b, i) => [b, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).forEach(([b]) => bar.append(b));
    watching = watching || new MutationObserver(() => arrange());
    watching.observe(bar, { childList: true });
  }

  function timelineStart() {
    const inner = $('#tlInner'), lane = inner && inner.querySelector('.tl-lane.k-main'); if (!lane || !phone.matches) return;
    const main = M.mainTrack(S.p); if (!main || !main.clips.length) return;
    const stop = (e) => e.stopPropagation();
    const chip = (icon, text, fn) => h('button', { type: 'button', onpointerdown: stop, onclick: (e) => { e.stopPropagation(); fn(); } }, U.I(icon, 18), h('span', null, text));
    lane.append(h('div', { class: 'ph-start', style: 'left:' + (S.vw / 2 - 128) + 'px' },
      chip(main.muted ? 'mute' : 'volume', main.muted ? 'Unmute' : 'Mute', () => { U.edit(() => { main.muted = !main.muted; }); U.toast(main.muted ? 'Clip sound off' : 'Clip sound on'); }),
      cover()));
  }
  /* the thumbnail: opens the cover editor; shows the chosen picture once there is one */
  function cover() {
    const b = h('button', { type: 'button', class: 'ph-cover' + (S.p.cover ? ' has' : ''), onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); if (root.EdCover) root.EdCover(); } }, U.I('image', 18), h('span', null, S.p.cover ? 'Cover' : 'Add cover'));
    if (S.p.cover) b.style.backgroundImage = 'linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url("' + S.p.cover + '")';
    return b;
  }

  function keyButton() {
    const undo = $('#btnUndo'); if (!undo || $('#btnKey')) return;
    const b = h('button', { type: 'button', id: 'btnKey', class: 'ibtn', 'aria-label': 'Add keyframe', title: 'Keyframe', onclick: keyframe }, U.I('diamond', 20), h('i', { 'aria-hidden': 'true' }, '+'));
    undo.parentNode.insertBefore(b, undo);
  }

  /* the frame around the picture, as calm as it can be: close and search, quality and Export; time over the ruler */
  function frame() {
    if (!phone.matches) return;
    const top = $('#studio .top'), exp = $('#btnExport'), tl = $('#tl'), time = document.querySelector('.tc'), close = $('#btnClose');
    if (close && !close.dataset.x) { close.dataset.x = '1'; close.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'; }
    if (top && exp && !$('#phSearch')) {
      const search = h('button', { type: 'button', id: 'phSearch', class: 'ibtn', 'aria-label': 'Find a tool', onclick: (e) => { e.stopPropagation(); const b = $('#btnCmd'); if (b) b.click(); } });
      search.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
      $('#btnClose').after(search);
      exp.before(h('button', { type: 'button', id: 'phQuality', onclick: () => exp.click() }, 'Quality ▾'));
    }
    if (tl && time && time.parentNode !== tl) tl.append(time);
    if (!$('#phAi')) {
      const ai = h('button', { type: 'button', id: 'phAi', 'aria-label': 'Ask Rejuvini', onclick: () => aiMenu() });
      ai.append(h('img', { src: 'assets/rejuvini-mark.svg', alt: '' }));
      ai.addEventListener('pointerdown', (e) => e.stopPropagation());
      $('#tl').append(ai);
    }
  }

  /* keyframe belongs to editing: shown only while a clip is selected, "-" when the playhead sits on a keyframe, otherwise "+" */
  function keyState() {
    const b = $('#btnKey'); if (!b) return;
    const f = S.p && S.sel && M.findClip(S.p, S.sel), on = !!(f && f.c.type !== 'audio');
    /* hold "Original" to compare: offered once the chosen clip has colour changes */
    document.body.classList.toggle('ph-graded', !!(on && (Object.keys(f.c.adj || {}).length || (f.c.filter && f.c.filter !== 'none'))));
    b.classList.toggle('ph-on', on); if (!on) return;
    const has = M.hasKfAt(f.c, Math.min(Math.max(S.eng.t - f.c.start, 0), f.c.dur));
    b.querySelector('i').textContent = has ? '\u2212' : '+';
    b.setAttribute('aria-label', has ? 'Remove keyframe' : 'Add keyframe'); b.title = b.getAttribute('aria-label');
  }

  /* 00:13 / 00:31, and dots half way between the ruler times */
  const pad = (n) => { if (n && /^\d:/.test(n.textContent)) n.textContent = '0' + n.textContent; };
  function clockWatch() {
    ['#tcur', '#ttot'].forEach((q) => { const n = $(q); if (!n || n.dataset.w) return; n.dataset.w = '1'; new MutationObserver(() => { if (!phone.matches) return; pad(n); if (q === '#tcur') keyState(); }).observe(n, { childList: true }); pad(n); });
  }
  function ruler() {
    if (!phone.matches) return;
    const tk = document.querySelectorAll('#tlInner .tl-ruler .tk'); tk.forEach((n) => { const m = /^(\d+)s$/.exec(n.textContent); if (m) n.textContent = '00:' + m[1].padStart(2, '0'); else pad(n); });
    if (tk.length > 1) tk[0].parentNode.style.setProperty('--half', ((tk[1].offsetLeft - tk[0].offsetLeft) / 2) + 'px');
  }

  /* the rows under the main track are fixed: audio then text, each a solid bar with its icon before the playhead.
     The timeline only scrolls up and down when there are more tracks than fit. */
  function rows() {
    const inner = $('#tlInner'), sc = $('#tlScroll'); if (!inner || !sc || !phone.matches) return;
    const ghosts = Array.from(inner.querySelectorAll('.tl-ghost')), audio = ghosts.find((g) => /audio/i.test(g.textContent)), text = ghosts.find((g) => /text/i.test(g.textContent));
    if (audio && text) inner.insertBefore(audio, text);
    ghosts.forEach((g) => { const b = g.querySelector('button'); if (b) { b.style.marginLeft = '0'; b.style.left = (S.vw / 2 + 4) + 'px'; } if (b && !g.querySelector('.ph-ico')) g.prepend(h('i', { class: 'ph-ico', 'aria-hidden': 'true', style: 'left:' + (S.vw / 2 - 56) + 'px' }, U.I(g === audio ? 'music' : 'text', 20))); });
    sc.classList.toggle('ph-fixed', inner.querySelectorAll(':scope > .tl-lane, :scope > .tl-ghost').length <= 3);
    if (sc.classList.contains('ph-fixed')) sc.scrollTop = 0;
  }

  /* on the picture: remove, edit and copy sit on the corners of a selected text, sticker or overlay (resize is the fourth) */
  function corners() {
    const box = $('#selbox'); if (!box) return;
    const f = S.p && S.sel && M.findClip(S.p, S.sel), on = !!(f && phone.matches && (f.c.type === 'text' || f.c.type === 'sticker' || f.tr.kind === 'overlay'));
    box.classList.toggle('ph-box', on);
    if (!on || box.querySelector('.ph-corner')) return;
    const press = (names) => { const t = Array.from(document.querySelectorAll('#tools .tool')).find((b) => names.includes(b.textContent.trim())); if (t) t.click(); };
    [['tl', 'Delete', '<path d="M7 7l10 10M17 7L7 17"/>', ['Delete']], ['tr', 'Edit', '<path d="M5 19l1-4L16 5l3 3L9 18z"/>', ['Edit', 'Style', 'Shape', 'Animation', 'Animate']], ['bl', 'Duplicate', '<path d="M9 9h10v10H9zM5 15V5h10"/>', ['Duplicate']]].forEach(([at, name, path, names]) => {
      const b = h('button', { type: 'button', class: 'ph-corner ' + at, 'aria-label': name, onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); press(names); } });
      b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
      box.append(b);
    });
  }

  /* with a panel open the timeline is short: keep the main track fully in view unless a clip on a lower track is chosen */
  function keepMainInView() {
    if (!phone.matches || !S.p || !S.tool) return;
    const f = S.sel && M.findClip(S.p, S.sel); if (f && f.tr.kind !== 'main') return;
    setTimeout(() => { const sc = $('#tlScroll'); if (sc) sc.scrollTop = 0; }, 350);
  }

  /* the AI button: one short, clear list of what it can do */
  function aiMenu() {
    let m;
    const go = (name, hint, tool) => (U.PANELS[tool] ? h('button', { type: 'button', class: 'ph-ai-item', 'data-ai': tool, onclick: () => { m.close(); U.openTool(tool); } }, h('b', null, name), h('small', null, hint)) : null);
    m = U.modal([h('h3', null, 'Rejuvini AI'), h('div', { class: 'ph-ai-list' },
      go('Ask Rejuvini', 'Say what to change and it edits', 'agent'), go('Captions', 'Words on screen from speech', 'captions'), go('Cut to the beat', 'Match cuts to the music', 'beats'),
      go('Auto zoom', 'Punch in on your shots', 'punch'), go('AI video', 'Make a clip from words', 'aivideo'), go('Talking photo', 'Make a picture speak', 'talk'))]);
    m.card.classList.add('ph-aicard');
  }

  /* the first screen: one big New video, four shortcuts, then the projects */
  function home() {
    const body = $('#homeBody'); if (!body || !phone.matches || body.querySelector('.ph-quick') || !body.querySelector('.pcard.new')) return;
    const press = (id) => () => { const b = $('#' + id); if (b) b.click(); };
    const tile = (icon, name, fn, extra) => h(extra ? 'label' : 'button', Object.assign({ class: 'ph-q' }, extra ? {} : { type: 'button', onclick: fn }), h('i', null, U.I(icon, 22)), h('span', null, name), extra || null);
    const src = $('#autoStyle'); let auto = null;
    if (src) { const sel = src.cloneNode(true); sel.removeAttribute('id'); sel.className = ''; sel.onchange = () => { src.value = sel.value; sel.value = ''; src.dispatchEvent(new Event('change')); }; auto = tile('sparkles', 'Auto edit', null, sel); }
    const row = h('div', { class: 'ph-quick' }, auto, tile('film', 'Templates', press('btnTpl')), tile('download', 'Import', press('btnImport')), tile('smile', 'Help', press('btnHelp')));
    const grid = body.querySelector('.pgrid'), title = h('h2', { class: 'ph-title' }, 'Projects');
    grid.querySelector('.pcard.new b').textContent = 'New video';
    body.prepend(row); row.after(title);
    body.classList.toggle('ph-few', grid.querySelectorAll('.pcard:not(.new)').length < 6);
  }
  new MutationObserver(home).observe($('#homeBody'), { childList: true, subtree: true });

  /* add media: the two choices people need; the rare importers sit behind one line */
  function tidyPicker() {
    const kinds = document.querySelector('#sheet .ph-kinds'); if (!kinds || !phone.matches) return;
    const box = kinds.parentNode, note = kinds.nextElementSibling; if (!note || box.querySelector('.ph-more')) return;
    const rest = []; let n = note.nextElementSibling; while (n) { rest.push(n); n = n.nextElementSibling; }
    if (rest.length) box.append(h('details', { class: 'ph-more' }, h('summary', null, 'More ways to import'), ...rest));
  }
  new MutationObserver(() => setTimeout(tidyPicker, 0)).observe($('#sheet'), { childList: true, subtree: true });

  frame(); keyButton(); /* the fixed parts of the screen are arranged before anything is shown */
  U.hooks.afterTools.push(() => { frame(); arrange(); corners(); keyState(); keepMainInView(); });
  U.hooks.afterSheet = U.hooks.afterSheet || [];
  const picker = () => document.body.classList.toggle('ph-picker', phone.matches && S.tool === 'media' && document.body.classList.contains('sheet-open'));
  new MutationObserver(picker).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(picker).observe($('#sheet'), { childList: true, subtree: true });
  const add = $('#btnAdd'); if (add) add.addEventListener('click', () => { if (phone.matches) S.mediaTab = 'dev'; }, true);
  U.hooks.afterTimeline.push(() => { keyButton(); frame(); clockWatch(); timelineStart(); rows(); ruler(); keyState(); });
  phone.addEventListener('change', () => { if (S.p) { U.renderTools(); U.renderTimeline(); } });
})(window);
