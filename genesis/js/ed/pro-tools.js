/* Step 1.6 timeline tools in the page: split all, cut, ripple delete, disable, replace, group, link, track mute and solo,
   main-track magnet, in and out range, previous and next cut, J K L shuttle and drag-to-select. Logic: timeline-ops.js. */
(function (root) {
  'use strict';
  const U = root.EdUI, T = root.EdTimeline; if (!U || !T) return;
  const S = U.S, M = U.M, h = U.h, $ = U.$, doc = root.document;
  const ids = () => (S.multi && S.multi.length ? S.multi.slice() : S.sel ? [S.sel] : []);
  const has = () => ids().length > 0;
  const found = () => ids().map((id) => M.findClip(S.p, id)).filter(Boolean);
  const stopPlay = () => { stopShuttle(); if (S.eng.playing) { S.eng.pause(); U.updPlay(); } };
  const redraw = () => { U.renderTimeline(); U.renderTools(); };

  /* ---------- edits ---------- */
  function splitAll() { const n = U.edit(() => T.splitAll(S.p, S.eng.t).length); U.toast(n ? n + (n === 1 ? ' clip split' : ' clips split') : 'Nothing under the playhead to split'); }
  function ripple() { const l = ids(); if (!l.length) return; const r = U.edit(() => { const x = T.rippleDelete(S.p, l); S.sel = null; S.multi = null; return x; }); if (!r.removed) U.toast('Locked tracks are skipped'); }
  function cut() { if (!has()) return; const l = ids(); U.kit.copyClip(); U.edit(() => { U.kit.removeIds(l); S.sel = null; S.multi = null; }); U.toast('Cut. Move the playhead and tap Paste'); }
  function disable() { if (!has()) return; const l = ids(); const off = U.edit(() => T.toggleDisabled(S.p, l)); if (off != null) U.toast(off ? 'Clip off: not shown, not heard, still on the timeline' : 'Clip back on'); }
  function join(kind) {
    const l = ids(); if (l.length < 2) { U.toast('Select at least two clips (Select many)'); return; }
    U.edit(() => { T[kind](S.p, l); S.sel = l[0]; S.multi = null; }); U.toast(kind === 'group' ? 'Grouped: they move and delete together' : 'Linked: they move, split and delete together');
  }
  function release(kind) { const l = ids(); if (!l.length) return; const n = U.edit(() => T[kind](S.p, l)); U.toast(n ? (kind === 'ungroup' ? 'Ungrouped' : 'Unlinked') : 'Nothing to release'); }

  function pickFile(accept) {
    return new Promise((res) => { const i = h('input', { type: 'file', accept, style: 'display:none' }); i.addEventListener('change', () => { res(i.files[0] || null); i.remove(); }); i.addEventListener('cancel', () => { res(null); i.remove(); }); doc.body.append(i); i.click(); });
  }
  async function replace() {
    const f = U.selClip(); if (!f || f.tr.locked) return; const c = f.c, id0 = c.id;
    const file = await pickFile(c.type === 'audio' ? 'audio/*' : 'video/*,image/*'); if (!file) return;
    const done = U.busy('Replacing…'); let info, id;
    try {
      info = await U.Store.probe(file, file.name);
      if ((info.kind === 'audio') !== (c.type === 'audio')) { done(); U.toast(c.type === 'audio' ? 'Pick a sound file' : 'Pick a video or a photo'); return; }
      id = M.uid('a'); await U.Store.putMedia(id, file, { name: file.name }); S.blobs[id] = file;
      const anim = info.kind === 'image' && root.EdAnim ? await root.EdAnim.load(file, file.name) : null;
      S.eng.addAsset(id, { url: info.url, kind: info.kind, img: info.img, anim, dur: anim ? anim.total : info.dur, w: info.w, h: info.h });
    } catch (e) { done(); U.toast((file.name || 'File') + ' could not be read'); return; }
    done();
    U.edit(() => { const x = M.findClip(S.p, id0); if (!x) return; delete x.c.cutout; T.replaceClip(S.p, id0, { id, kind: info.kind, name: file.name, dur: info.dur, w: info.w, h: info.h }); });
    U.toast('Media replaced, your edits are kept');
  }

  /* ---------- magnet, range, cuts ---------- */
  function magnetButton() {
    const b = $('#btnMagnet'); if (!b) return; const on = !S.p || T.magnetOn(S.p);
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Main track magnet on' : 'Main track magnet off'); b.title = b.getAttribute('aria-label');
  }
  function magnet() { const on = U.edit(() => T.toggleMagnet(S.p)); U.toast(on ? 'Magnet on: main clips stay together' : 'Magnet off: main clips can have gaps'); }
  function setIn() { const t = S.eng.t; U.edit(() => T.setRange(S.p, t, S.p.range && t >= S.p.range.out ? M.duration(S.p) : null)); U.toast(S.p.range ? 'Range starts here' : 'Range cleared'); }
  function setOut() { const t = S.eng.t; U.edit(() => T.setRange(S.p, S.p.range && t <= S.p.range.in ? 0 : null, t)); U.toast(S.p.range ? 'Range ends here. Export uses this range' : 'Range cleared'); }
  function clearRange() { if (!S.p.range) return; U.edit(() => T.clearRange(S.p)); U.toast('Range cleared'); }
  function jump(dir) { stopPlay(); U.seekTo(T.jumpCut(S.p, S.eng.t, dir)); }

  /* ---------- F117: J K L ---------- */
  let sh = { dir: 0, speed: 0 }, raf = 0, last = 0;
  function rate(text) { let e = $('.tl-rate'); if (!text) { if (e) e.remove(); return; } if (!e) { e = h('div', { class: 'tl-rate' }); $('#tl').append(e); } e.textContent = text; }
  function stopShuttle() { const was = !!raf; cancelAnimationFrame(raf); raf = 0; sh = { dir: 0, speed: 0 }; rate(''); return was; }
  function step(now) {
    if (now - last >= 60) {
      const t = Math.max(0, Math.min(S.eng.dur, S.eng.t + sh.dir * sh.speed * (now - last) / 1000)); last = now; U.seekTo(t);
      if ((sh.dir < 0 && t <= 0) || (sh.dir > 0 && t >= S.eng.dur)) { stopShuttle(); return; }
    }
    raf = root.requestAnimationFrame(step);
  }
  function shuttle(key) {
    if (S.eng.playing && !sh.speed) sh = { dir: 1, speed: 1 };
    const next = T.shuttle(sh, key); stopShuttle(); sh = next;
    if (!sh.speed) { U.kit.pause(); return; }
    if (sh.dir === 1 && sh.speed === 1) { U.kit.play(); return; }
    U.kit.pause(); rate((sh.dir < 0 ? '−' : '') + sh.speed + '×'); last = root.performance.now(); raf = root.requestAnimationFrame(step);
  }

  /* ---------- toolbar, timeline drawing, menu ---------- */
  function actions(out, f) {
    const c = f.c, at = out.findIndex((a) => a[0] === 'del'), extra = [];
    extra.push(['cut', 'Cut', 'scissors', cut], ['ripple', 'Ripple delete', 'trash', ripple], [c.disabled ? 'enable' : 'disable', c.disabled ? 'Turn on' : 'Turn off', c.disabled ? 'eyeoff' : 'eye', disable]);
    if (c.type === 'video' || c.type === 'image' || c.type === 'audio') extra.push(['replace', 'Replace', 'image', replace]);
    if (c.groupId) extra.push(['ungroup', 'Ungroup', 'layers', () => release('ungroup')]);
    if (c.linkId) extra.push(['unlink', 'Unlink', 'layers', () => release('unlink')]);
    out.splice(at < 0 ? out.length : at + 1, 0, ...extra);
    if (f.tr.kind === 'main' || f.tr.kind === 'overlay' || f.tr.kind === 'audio') out.push(['trkmute', f.tr.muted ? 'Track sound on' : 'Mute track', f.tr.muted ? 'volume' : 'mute', () => U.kit.toggleTrack(f.tr, 'muted')], ['trksolo', f.tr.solo ? 'Solo off' : 'Solo track', 'solo', () => U.kit.toggleTrack(f.tr, 'solo')]);
  }
  function multiActions(list) {
    const cl = found().map((f) => f.c);
    list.push(['ripple', 'Ripple delete', 'trash', ripple], ['cut', 'Cut', 'scissors', cut], ['disable', 'Turn on or off', 'eye', disable], ['group', 'Group', 'layers', () => join('group')], ['link', 'Link', 'layers', () => join('link')]);
    if (cl.some((c) => c.groupId)) list.push(['ungroup', 'Ungroup', 'layers', () => release('ungroup')]);
    if (cl.some((c) => c.linkId)) list.push(['unlink', 'Unlink', 'layers', () => release('unlink')]);
  }
  function decorate(inner, ruler, vw) {
    const r = S.p.range; if (r) ruler.append(h('i', { class: 'tl-range', style: 'left:' + (vw / 2 + r.in * S.pps) + 'px;width:' + Math.max(2, (r.out - r.in) * S.pps) + 'px' }));
    magnetButton();
  }
  /* [label, run, search words, can]: s121-ui.js adds these to the command palette and the shortcut table */
  const cmd = {
    splitall: ['Split all tracks at the playhead', splitAll, 'cut blade'], cut: ['Cut the selected clips', cut, '', has],
    ripple: ['Ripple delete (close the gap)', ripple, 'remove', has], disable: ['Turn off or on the selected clip', disable, 'disable enable hide', has],
    group: ['Group selected clips', () => join('group'), '', has], ungroup: ['Ungroup', () => release('ungroup'), '', has],
    link: ['Link selected clips', () => join('link'), '', has], unlink: ['Unlink', () => release('unlink'), '', has],
    magnet: ['Main track magnet on or off', magnet, 'gap ripple'], rangein: ['Start range at the playhead', setIn, 'in point export'], rangeout: ['End range at the playhead', setOut, 'out point export'],
    rangeclear: ['Clear the range', clearRange, '', () => !!S.p.range], prevcut: ['Go to the previous cut', () => jump(-1), 'edit point'], nextcut: ['Go to the next cut', () => jump(1), 'edit point']
  };
  function menu() {
    stopPlay(); let m;
    const item = (label, icon, fn) => h('button', { class: 'mitem', onclick: () => { m.close(); fn(); } }, U.I(icon, 20), label);
    m = U.modal([h('h3', null, 'Timeline'),
      item('Split all tracks here', 'scissors', splitAll), item('Start range here', 'flag', setIn), item('End range here', 'flag', setOut), S.p.range ? item('Clear range', 'x', clearRange) : null,
      item('Previous cut', 'back', () => jump(-1)), item('Next cut', 'chevron', () => jump(1)), item(T.magnetOn(S.p) ? 'Turn magnet off' : 'Turn magnet on', 'magnet', magnet),
      item('Select many', 'layers', () => { const first = S.sel; S.multi = first ? [first] : []; redraw(); })]);
  }

  /* ---------- F099: drag over empty timeline with a mouse to select several clips ---------- */
  function initMarquee() {
    const inner = $('#tlInner');
    inner.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('.clip, .lnb, .tl-ruler, button')) return;
      const rc = () => inner.getBoundingClientRect(), x0 = e.clientX - rc().left, y0 = e.clientY - rc().top; let box = null;
      const move = (ev) => {
        const x = ev.clientX - rc().left, y = ev.clientY - rc().top; if (!box && Math.hypot(x - x0, y - y0) < 5) return;
        if (!box) { box = h('div', { class: 'tl-marquee' }); inner.append(box); }
        box.style.left = Math.min(x, x0) + 'px'; box.style.top = Math.min(y, y0) + 'px'; box.style.width = Math.abs(x - x0) + 'px'; box.style.height = Math.abs(y - y0) + 'px';
      };
      const up = () => {
        root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up);
        if (!box) return; const b = box.getBoundingClientRect(); box.remove();
        const lanes = Array.from(inner.querySelectorAll('.tl-lane')).filter((l) => { const r = l.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom; }).map((l) => l.dataset.id);
        const at = (px) => (px - rc().left - S.vw / 2) / S.pps, got = T.clipsInRect(S.p, at(b.left), at(b.right), lanes);
        /* the click that follows this drag must not clear what was just selected */
        const eat = (ev) => { ev.stopPropagation(); }; root.addEventListener('click', eat, true); setTimeout(() => root.removeEventListener('click', eat, true), 0);
        S.sel = null; S.multi = got.length ? got : null; redraw(); if (got.length) U.toast(got.length + (got.length === 1 ? ' clip selected' : ' clips selected'));
      };
      root.addEventListener('pointermove', move); root.addEventListener('pointerup', up);
    });
    $('#tlScroll').addEventListener('pointerdown', () => { stopShuttle(); });
  }

  function init() {
    const tl = $('#btnTl'), mg = $('#btnMagnet');
    if (tl) { tl.innerHTML = U.ic('layers', 20); tl.title = 'Timeline tools'; tl.onclick = () => { if (S.p) menu(); }; }
    if (mg) { mg.innerHTML = U.ic('mainlock', 20); mg.onclick = () => { if (S.p) magnet(); }; }
    initMarquee();
  }
  root.EdProTools = { actions, multiActions, decorate, cmd, shuttle, stopShuttle };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
