/* Step 3.13 UI, shown at the bottom of the colour grade controls: log input (F436), skin protect (F433), qualifiers (F425),
   windows (F426), match colour (F432) and export as .cube (F402). Parade (F430) is a tab on the scopes. Logic: s50-colour-pro-logic.js. */
(function (root) {
  'use strict';
  const U = root.EdUI, P = root.EdColourPro, C = root.EdColour; if (!U || !P || !C || !C.buildUI) return;
  const S = U.S, M = U.M, h = U.h, toast = U.toast, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const samp = root.document.createElement('canvas');
  function sampleCv() {
    const cv = S.eng && S.eng.cv; if (!cv || !cv.width) return null; const w = 160, hh = Math.max(1, Math.round(160 * cv.height / cv.width)); samp.width = w; samp.height = hh;
    const x = samp.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, w, hh); try { return x.getImageData(0, 0, w, hh).data; } catch (_) { return null; }
  }
  const label = (cl) => { const a = S.p.assets && S.p.assets[cl.assetId]; return (a && a.name ? a.name : cl.type).slice(0, 18); };

  /* F426: a window is a copy of the clip on the layer above, limited to a soft shape by the mask tools (which can also track it) */
  function addWindow(c) {
    const n = M.clone(c); n.id = M.uid('c'); n.muted = true; n.tr = null; delete n.grade; delete n.linkId; delete n.groupId; delete n.from;
    n.masks = [{ id: 'mk_' + Math.random().toString(36).slice(2, 8), name: 'Window', on: true, shape: 'circle', mode: 'add', role: 'mask', size: 0.5, feather: 40, inv: false, mx: 0, my: 0, rot: 0 }];
    U.edit(() => { const tr = M.laneFor(S.p, 'overlay', n.start, n.dur); tr.clips.push(n); M.tidy(S.p); });
    if (U.selectClip) U.selectClip(n.id); toast('Window added on the layer above. Grade it there, move the shape in Mask, and use Track in Mask to follow a subject');
  }
  /* F432 */
  async function matchTo(c, ref) {
    const eng = S.eng; if (!eng || !eng.cv) { toast('Open the preview first'); return; } const t0 = eng.t;
    try {
      toast('Comparing the two clips…');
      await U.seekTo(ref.start + Math.min(0.2, ref.dur / 2)); await wait(700); const a = sampleCv();
      await U.seekTo(c.start + Math.min(0.2, c.dur / 2)); await wait(700); const b = sampleCv();
      const m = a && b ? P.matchGrade(P.stats(b), P.stats(a)) : null; if (!m) { toast('Could not read the picture. Try again'); return; }
      U.edit(() => { const g = (c.grade = c.grade || {}), w = (g.wheels = g.wheels || {}); ['gain', 'offset'].forEach((k) => { w[k] = w[k] || {}; ['r', 'g', 'b'].forEach((ch, i) => { w[k][ch] = clamp((w[k][ch] || 0) + m[k][i], -1, 1); }); }); });
      toast('Colour matched. Tap again to refine, or Reset colour grade');
    } finally { try { await U.seekTo(t0); } catch (_) { /* leave the playhead */ } }
  }
  /* tap the picture to choose the colour a qualifier selects */
  function pick(q, done) {
    const cv = S.eng && S.eng.cv; if (!cv) return; toast('Tap the picture on the colour you want to select');
    const on = (e) => { e.preventDefault(); e.stopPropagation(); cv.removeEventListener('pointerdown', on, true); const r = cv.getBoundingClientRect(), x = root.document.createElement('canvas'); x.width = cv.width; x.height = cv.height;
      const g = x.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, 0, 0); let px; try { px = g.getImageData(clamp(Math.round((e.clientX - r.left) / r.width * cv.width), 0, cv.width - 1), clamp(Math.round((e.clientY - r.top) / r.height * cv.height), 0, cv.height - 1), 1, 1).data; } catch (_) { return; }
      const hsl = P.toHsl(px[0] / 255, px[1] / 255, px[2] / 255); if (hsl[1] < 0.06) { toast('That spot is grey, so it has no colour to select. Tap a coloured spot'); return; } done(Math.round(hsl[0]), hsl); };
    cv.addEventListener('pointerdown', on, true);
  }
  function download(name, text) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: name }); root.document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

  function section(c, k) {
    const slider = k.slider, edit = k.edit, sec = (t) => h('p', { class: 'mut small', style: 'margin:12px 0 4px;font-weight:600' }, t), G = () => (c.grade = c.grade || {});
    const wrap = h('div', { 'data-part': 'colour-pro' }), chip = (t, on, fn, a) => h('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(!!on), 'data-act': a, onclick: fn }, t);
    wrap.append(sec('Camera log input'), h('div', { class: 'chips' }, [['', 'Standard']].concat(Object.keys(P.LOGS).map((id) => [id, P.LOGS[id][0]])).map(([id, n]) => chip(n, (c.grade && c.grade.log || '') === id, () => edit(() => { if (id) G().log = id; else delete G().log; }), 'log-' + (id || 'none')))),
      h('p', { class: 'mut small' }, 'Pick this when the footage looks flat and grey because it was filmed in a camera log profile.'),
      sec('Skin tone'), slider('Skin tone protect', 0, 100, 1, () => Math.round(((c.grade && c.grade.skin) || 0) * 100), (v) => { G().skin = v / 100; }, (v) => Math.round(v) + '%', 'skin'),
      h('p', { class: 'mut small' }, 'Keeps skin close to how it was filmed while the rest of the grade changes.'), sec('Qualifiers (change one colour only)'));
    const qs = (c.grade && c.grade.qual) || [];
    qs.forEach((_, i) => {
      const Q = () => G().qual[i], S2 = (lbl, key, a, z, st, sc, fmt) => slider(lbl, a, z, st, () => Math.round((Q()[key] != null ? Q()[key] : P.defQual()[key]) * sc), (v) => { Q()[key] = v / sc; }, fmt || ((v) => Math.round(v)), 'q' + i + key);
      wrap.append(h('div', { class: 'qual', 'data-q': i, style: 'border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:8px;margin:6px 0' },
        h('b', null, 'Qualifier ' + (i + 1)),
        h('div', { class: 'chips' }, chip('Pick colour from picture', false, () => pick(Q(), (hue) => edit(() => { Q().hue = hue; Q().hw = Math.min(Q().hw || 25, 25); })), 'q-pick'), chip('Invert', Q().inv, () => edit(() => { Q().inv = !Q().inv; }), 'q-inv'), chip('Remove', false, () => edit(() => { G().qual.splice(i, 1); if (!G().qual.length) delete G().qual; }), 'q-del')),
        S2('Colour (hue)', 'hue', 0, 360, 1, 1, (v) => Math.round(v) + '°'), S2('Width', 'hw', 2, 180, 1, 1, (v) => '±' + Math.round(v) + '°'), S2('Softness', 'soft', 0, 100, 1, 100, (v) => Math.round(v) + '%'),
        S2('Saturation from', 'slo', 0, 100, 1, 100), S2('Saturation to', 'shi', 0, 100, 1, 100), S2('Brightness from', 'llo', 0, 100, 1, 100), S2('Brightness to', 'lhi', 0, 100, 1, 100),
        S2('Shift hue', 'dh', -180, 180, 1, 1, (v) => Math.round(v) + '°'), S2('Saturation', 'ds', -100, 100, 1, 1), S2('Brightness', 'dl', -100, 100, 1, 1)));
    });
    wrap.append(h('div', { class: 'chips' }, chip('Add qualifier', false, () => { if (qs.length >= P.QUAL_MAX) { toast('Up to ' + P.QUAL_MAX + ' qualifiers per clip'); return; } edit(() => { (G().qual = G().qual || []).push(P.defQual()); }); }, 'q-add')),
      sec('Window (change one area only)'), h('div', { class: 'chips' }, chip('Add window', false, () => addWindow(c), 'window-add')),
      h('p', { class: 'mut small' }, 'Copies the clip onto a layer above, limited to a soft circle. Grade the copy, then move the shape and track it in Mask.'));
    const others = []; S.p.tracks.forEach((tr) => tr.clips.forEach((cl) => { if (cl.id !== c.id && (cl.type === 'video' || cl.type === 'image')) others.push(cl); }));
    wrap.append(sec('Match colour to another clip'), others.length ? h('div', { class: 'chips' }, others.slice(0, 8).map((cl, i) => chip((i + 1) + '. ' + label(cl), false, () => matchTo(c, cl), 'match-' + i))) : h('p', { class: 'mut small' }, 'Add a second clip to match against.'),
      sec('Share this grade'), h('div', { class: 'chips' }, chip('Export grade as .cube', false, () => { const g = c.grade; if (!g || C.isIdentity(g)) { toast('Make a grade first (wheels, curves, colours, qualifiers)'); return; } download(((S.p.name || 'grade') + ' grade').replace(/[^\w .-]+/g, ' ').trim() + '.cube', P.toCube(C.build(g), (S.p.name || 'Genesis') + ' grade', 33)); toast('Grade exported as a 33-point .cube file'); }, 'export-cube')));
    return wrap;
  }
  const base = C.buildUI;
  C.buildUI = function (body, c, k) { base.apply(this, arguments); body.append(section(c, k)); };
  root.EdColourProUI = { addWindow, matchTo };
})(typeof window !== 'undefined' ? window : globalThis);
