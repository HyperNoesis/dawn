/* Step 3.16 F503: make a sticker (or a picture or GIF on an overlay track) follow a subject in the footage under it.
   The person picks the subject on a still of the first frame; the footage is then read frame by frame with everything above the main track
   hidden, the subject is followed (s48-track-logic.js), and the result is written as ordinary x and y keyframes, so undo, easing, the curve
   editor, split, copy and export all work on it like on keyframes drawn by hand. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdTrackLogic; if (!U || !U.PANELS || !L) return;
  const S = U.S, M = U.M, h = U.h, toast = U.toast;
  const FW = 192, FPS = 15;
  const NAMES = { s: 'Small', m: 'Medium', l: 'Large' };

  /* run fn with every track above the main footage hidden, then put things back exactly as they were */
  async function bare(fn) {
    const eng = S.eng, was = eng.t, wasPlaying = eng.playing; if (wasPlaying) { eng.pause(); U.updPlay && U.updPlay(); }
    const saved = S.p.tracks.map((tr) => [tr, tr.hidden]);
    S.p.tracks.forEach((tr) => { if (tr.kind !== 'main') tr.hidden = true; });
    try { return await fn(); }
    finally {
      saved.forEach(([tr, v]) => { if (v === undefined) delete tr.hidden; else tr.hidden = v; });
      try { await eng.renderAt(was); } catch (_) { /* the next redraw fixes it */ }
    }
  }
  const sizeOf = () => { const w = S.eng.w, hh = S.eng.h, k = FW / w; return { w: FW, h: Math.max(8, Math.round(hh * k)) }; };
  async function grab(t, cv, x) { await S.eng.renderAt(t); x.drawImage(S.eng.cv, 0, 0, cv.width, cv.height); return x.getImageData(0, 0, cv.width, cv.height); }

  /* where the clip sits at its local time lt, as a share of the frame from the top left */
  function placeAt(c, lt) { return [0.5 + M.propAt(c, 'x', lt), 0.5 + M.propAt(c, 'y', lt)]; }

  /* the whole job. pt: subject as a share of the frame; size: 's' | 'm' | 'l'; startT: timeline time to begin from. onStep(i, n) reports progress and may return true to cancel. */
  /* sample the footage and follow the subject; nothing is written. Positions come back as shares of the frame. */
  async function follow(id, o) {
    const f = M.findClip(S.p, id); if (!f) throw new Error('That clip is gone.');
    const c = f.c, end = c.start + c.dur, t0 = Math.min(Math.max(o.startT == null ? c.start : o.startT, c.start), end - 0.1);
    if (end - t0 < 0.2) throw new Error('Not enough of the clip is left to follow anything.');
    const times = L.sampleTimes(t0, Math.max(t0 + 0.1, end - 0.001), FPS, 240), sz = sizeOf();
    const cv = document.createElement('canvas'); cv.width = sz.w; cv.height = sz.h; const x = cv.getContext('2d', { willReadFrequently: true });
    const frames = [];
    await bare(async () => {
      for (let i = 0; i < times.length; i++) {
        if (o.onStep && o.onStep(i, times.length)) throw Object.assign(new Error('Stopped.'), { cancelled: true });
        const im = await grab(times[i], cv, x); frames.push({ t: times[i], g: L.gray(im.data, cv.width, cv.height) });
      }
    });
    const box = Math.max(8, Math.round(FW * L.SIZES[o.size || 'm'] / 2) * 2);
    const r = L.track(frames, { x: o.pt[0] * sz.w, y: o.pt[1] * sz.h }, { box });
    if (r.flat) throw new Error('There is nothing to follow there: the picture is flat. Pick a spot with more detail.');
    if (r.pts.length < 2) throw new Error('The subject could not be followed from that spot. Try a spot with more detail.');
    return { c, t0, sz, r };
  }
  async function run(id, o) {
    const { c, t0, sz, r } = await follow(id, o);
    const lt0 = t0 - c.start, base = o.merge ? { x: o.pt[0] - 0.5, y: o.pt[1] - 0.5 } : { x: M.propAt(c, 'x', lt0), y: M.propAt(c, 'y', lt0) };
    const k = L.toKeyframes(r.pts.map((p) => ({ t: p.t, x: p.x, y: p.y })), { w: sz.w, h: sz.h, clipStart: c.start, base });
    U.edit(() => {
      const g = M.findClip(S.p, id); if (!g) return;
      delete g.c.motion; g.c.kf = g.c.kf || {};
      if (o.merge) { const keep = (a) => (a || []).filter((q) => q.t < lt0 - 0.001); k.x = keep(g.c.kf.x).concat(k.x); k.y = keep(g.c.kf.y).concat(k.y); } /* F540: keep what was right, replace from here on */
      g.c.kf.x = k.x; g.c.kf.y = k.y; g.c.tracked = { from: Math.round(lt0 * 1000) / 1000, keys: k.x.length };
    });
    return { keys: k.x.length, lostAt: r.lostAt === null ? null : r.lostAt - c.start, flat: r.flat, followed: r.pts[r.pts.length - 1].t - t0 };
  }

  /* F540: put the subject where it really is at timeline time t. shift = true moves every later key by the same amount; otherwise only this moment changes. */
  function correct(id, o) {
    U.edit(() => {
      const g = M.findClip(S.p, id); if (!g) return; const c = g.c, lt = Math.min(Math.max(o.t - c.start, 0), c.dur), nx = o.pt[0] - 0.5, ny = o.pt[1] - 0.5; c.kf = c.kf || {};
      const cx = M.propAt(c, 'x', lt), cy = M.propAt(c, 'y', lt), dx = nx - cx, dy = ny - cy, r5 = (v) => Math.round(v * 1e5) / 1e5, r3 = (v) => Math.round(v * 1e3) / 1e3;
      const fix = (name, nv, d) => {
        let a = (c.kf[name] || []).map((q) => Object.assign({}, q));
        if (!a.length) a = [{ t: 0, v: M.propAt(c, name, 0), e: 'linear' }];
        if (o.shift) a.forEach((q) => { if (q.t > lt + 0.05) q.v = r5(q.v + d); });
        a = a.filter((q) => Math.abs(q.t - lt) > 0.08); a.push({ t: r3(lt), v: r5(nv), e: 'linear' }); a.sort((p, q) => p.t - q.t); c.kf[name] = a;
      };
      fix('x', nx, dx); fix('y', ny, dy); delete c.motion; c.tracked = Object.assign({}, c.tracked || { from: 0 }, { keys: c.kf.x.length, fixed: true });
    });
  }

  function clear(id) {
    U.edit(() => { const g = M.findClip(S.p, id); if (!g) return; delete g.c.motion; if (g.c.kf) { delete g.c.kf.x; delete g.c.kf.y; } delete g.c.tracked; });
  }

  /* the picker: a still of the first frame, tap the subject, choose the patch size, go */
  async function open(id, opt) {
    opt = opt || {}; const f = M.findClip(S.p, id); if (!f) return; const c = f.c;
    let size = 'm', fromPlayhead = !!opt.fix, pt = null, running = false, cancel = false, modal;
    const sz = sizeOf(), cv = h('canvas', { width: 300, height: Math.round(300 * sz.h / sz.w), 'aria-label': 'First frame. Tap the subject to follow.', style: 'width:100%;height:auto;display:block;border-radius:10px;touch-action:none;background:#111' });
    const mark = h('div', { 'data-track-mark': '1', style: 'position:absolute;border:2px solid #D6AD70;border-radius:6px;box-shadow:0 0 0 1px #0008;pointer-events:none' });
    const wrap = h('div', { style: 'position:relative' }, cv, mark);
    const note = h('p', { class: 'mut small', role: 'status', 'aria-live': 'polite' }, 'Tap the thing the sticker should follow.');
    const bar = h('progress', { max: 100, value: 0, hidden: true, style: 'width:100%;height:10px' });
    const startT = () => (fromPlayhead ? Math.min(Math.max(S.eng.t, c.start), c.start + c.dur - 0.1) : c.start);
    const drawMark = () => {
      const w = cv.clientWidth || 300, hh = cv.clientHeight || 169, side = L.SIZES[size] * w;
      Object.assign(mark.style, { width: side + 'px', height: side + 'px', left: pt[0] * w - side / 2 + 'px', top: pt[1] * hh - side / 2 + 'px', display: 'block' });
    };
    const still = async () => {
      await bare(async () => { await S.eng.renderAt(startT()); cv.getContext('2d').drawImage(S.eng.cv, 0, 0, cv.width, cv.height); });
      if (!pt) pt = placeAt(c, startT() - c.start).map((v) => Math.min(0.98, Math.max(0.02, v)));
      drawMark();
    };
    cv.addEventListener('pointerdown', (e) => { if (running) return; const r = cv.getBoundingClientRect(); pt = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; drawMark(); });
    const chip = (label, on, fn, attrs) => h('button', Object.assign({ class: 'chip' + (on ? ' on' : ''), onclick: fn }, attrs || {}), label);
    const sizes = h('div', { class: 'chips', role: 'group', 'aria-label': 'Patch size' }), starts = h('div', { class: 'chips', role: 'group', 'aria-label': 'Start' });
    const redraw = () => {
      sizes.textContent = ''; Object.keys(NAMES).forEach((k) => sizes.append(chip(NAMES[k], size === k, () => { size = k; redraw(); if (pt) drawMark(); }, { 'data-size': k })));
      starts.textContent = ''; starts.append(chip('Clip start', !fromPlayhead, async () => { fromPlayhead = false; redraw(); await still(); }, { 'data-start': 'clip' }),
        chip('Playhead', fromPlayhead, async () => { fromPlayhead = true; redraw(); await still(); }, { 'data-start': 'playhead' }));
    };
    redraw();
    const go = h('button', { class: 'btn key', 'data-act': 'track-go', onclick: async () => {
      if (running || !pt) return; running = true; go.disabled = true; bar.hidden = false; note.textContent = 'Following the subject…';
      try {
        const r = await run(id, { pt, size, startT: startT(), onStep: (i, n) => { bar.value = Math.round(i / n * 100); return cancel; } });
        const secs = (v) => v.toFixed(1) + ' s';
        toast(r.lostAt !== null ? 'Followed it to ' + secs(r.lostAt) + ', then lost it. Position keyframes added up to there.' : 'Followed the subject. ' + r.keys + ' position keyframes added.');
        modal.close(); U.renderSheet(); if (opt.onDone) opt.onDone(r);
      } catch (e) { running = false; go.disabled = false; bar.hidden = true; if (e.cancelled) { note.textContent = 'Stopped. Nothing was changed.'; cancel = false; } else note.textContent = e.message || 'Tracking failed.'; }
    } }, 'Follow it');
    const cancelBtn = h('button', { class: 'btn', 'data-act': 'track-cancel', onclick: () => { if (running) cancel = true; else { modal.close(); if (opt.onCancel) opt.onCancel(); } } }, 'Cancel');
    const fixBtn = (label, act, fn) => h('button', { class: 'btn' + (act === 'fix-here' ? ' key' : ''), 'data-act': act, onclick: async () => { if (running || !pt) return; try { await fn(); modal.close(); U.renderSheet(); } catch (e) { running = false; bar.hidden = true; note.textContent = e.message || 'That did not work.'; } } }, label);
    const fixes = [fixBtn('Fix this moment', 'fix-here', async () => correct(id, { pt, t: S.eng.t })), fixBtn('Move from here on', 'fix-shift', async () => correct(id, { pt, t: S.eng.t, shift: true })),
      fixBtn('Track on from here', 'fix-retrack', async () => { running = true; bar.hidden = false; note.textContent = 'Following the subject…'; const r = await run(id, { pt, size, startT: startT(), merge: true, onStep: (i, n) => { bar.value = Math.round(i / n * 100); return cancel; } }); toast(r.lostAt !== null ? 'Followed to ' + r.lostAt.toFixed(1) + ' s, then lost it.' : 'Tracked on from here.'); })];
    if (opt.fix) note.textContent = 'Tap where the subject really is at the playhead.';
    modal = U.modal([h('h3', null, opt.fix ? 'Fix the track' : 'Choose the subject'), wrap, note, ...(opt.fix ? [h('div', { class: 'sect' }, 'Patch size'), sizes] : [h('div', { class: 'sect' }, 'Patch size'), sizes, h('div', { class: 'sect' }, 'Start from'), starts]), bar,
      h('div', { class: 'mbtns' }, cancelBtn, ...(opt.fix ? fixes : [go]))]);
    await still();
  }

  U.PANELS.track = {
    title: 'Follow a subject', needsSel: true, keep: true,
    build(body) {
      const f = U.selClip(); if (!f) return; const c = f.c;
      body.append(h('p', { class: 'mut' }, 'Pick something in the footage and this ' + (c.type === 'sticker' ? 'sticker' : 'clip') + ' moves with it. The movement becomes ordinary position keyframes you can edit.'),
        h('button', { class: 'btn key big', 'data-act': 'track-open', onclick: () => open(c.id) }, 'Choose subject'),
        h('p', { class: 'mut small' }, 'It follows position only, not size or turning. If the subject leaves the picture or is covered, following stops there.'));
      if (c.tracked) body.append(h('button', { class: 'btn', 'data-act': 'track-fix', onclick: () => open(c.id, { fix: true }) }, 'Fix the track at the playhead'),
        h('p', { class: 'mut small' }, 'Move the playhead to a moment where it drifted, then tap where the subject really is.'));
      if (c.tracked) body.append(h('p', { class: 'mut', 'data-track-info': '1' }, 'Following the footage with ' + c.tracked.keys + ' keyframes.'),
        h('button', { class: 'btn', 'data-act': 'track-clear', onclick: () => { clear(c.id); U.renderSheet(); } }, 'Remove tracking'));
    }
  };

  root.EdTrack = { follow, run, clear, open, placeAt, correct };
})(window);
