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
  const CLIP = ['Back', 'Split', 'Delete', 'Edit', 'Style', 'Speed', 'Volume', 'Animation', 'Duplicate', 'Cutout', 'Filters', 'Adjust', 'Effects', 'Duplicate', 'Replace', 'Crop & mask', 'Reverse', 'Freeze', 'Rejuvini AI'];
  const MOVED = ['#topStrip button', '#stage .view-btn', '#stage .loop-pill', '.trans .tr button'];

  /* short names under the moved buttons */
  const SHORT = [[/version|history/i, 'History'], [/save project|share/i, 'Save as'], [/command/i, 'Search'], [/mix/i, 'Mix'], [/view/i, 'View'], [/loop/i, 'Loop'], [/timeline tools/i, 'Tracks'], [/magnet/i, 'Magnet'], [/marker/i, 'Marker'], [/fit/i, 'Fit'], [/snap/i, 'Snap'], [/zoom.*out/i, 'Zoom out'], [/zoom.*in/i, 'Zoom in']];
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
      chip('image', 'Cover', () => {
        const cv = $('#cv'), small = document.createElement('canvas'), k = 360 / Math.max(cv.width, cv.height);
        small.width = Math.round(cv.width * k); small.height = Math.round(cv.height * k); small.getContext('2d').drawImage(cv, 0, 0, small.width, small.height);
        U.edit(() => { S.p.cover = small.toDataURL('image/jpeg', 0.82); }); U.toast('This frame is now your cover');
      })));
  }

  function keyButton() {
    const undo = $('#btnUndo'); if (!undo || $('#btnKey')) return;
    const b = h('button', { type: 'button', id: 'btnKey', class: 'ibtn', 'aria-label': 'Add keyframe', title: 'Keyframe', onclick: keyframe }, U.I('diamond', 20), h('i', { 'aria-hidden': 'true' }, '+'));
    undo.parentNode.insertBefore(b, undo);
  }

  /* the frame around the picture, as calm as it can be: close and search, quality and Export; time over the ruler */
  function frame() {
    if (!phone.matches) return;
    const top = $('#studio .top'), exp = $('#btnExport'), undo = $('#btnUndo'), tl = $('#tl'), time = document.querySelector('.tc'), cmp = document.querySelector('#stage .cmp-btn, .trans .cmp-btn');
    if (top && exp && !$('#phSearch')) {
      const search = h('button', { type: 'button', id: 'phSearch', class: 'ibtn', 'aria-label': 'Find a tool', onclick: (e) => { e.stopPropagation(); const b = $('#btnCmd'); if (b) b.click(); } });
      search.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
      $('#btnClose').after(search);
      exp.before(h('button', { type: 'button', id: 'phQuality', onclick: () => exp.click() }, 'Quality ▾'));
    }
    if (tl && time && time.parentNode !== tl) tl.append(time);
    if (undo && cmp && cmp.parentNode !== undo.parentNode.parentNode) { cmp.textContent = ''; cmp.append(U.I('layers', 20)); undo.parentNode.parentNode.append(cmp); }
    if (!$('#phAi')) {
      const ai = h('button', { type: 'button', id: 'phAi', 'aria-label': 'Ask Rejuvini', onclick: () => U.openTool('agent') });
      ai.append(h('img', { src: 'assets/rejuvini-mark.svg', alt: '' }));
      ai.addEventListener('pointerdown', (e) => e.stopPropagation());
      $('#stage').append(ai);
    }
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

  frame(); keyButton(); /* the fixed parts of the screen are arranged before anything is shown */
  U.hooks.afterTools.push(() => { frame(); arrange(); corners(); keepMainInView(); });
  U.hooks.afterTimeline.push(() => { keyButton(); frame(); timelineStart(); });
  phone.addEventListener('change', () => { if (S.p) { U.renderTools(); U.renderTimeline(); } });
})(window);
