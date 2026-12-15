/* Steps 2.9 and 2.10, the controls. Drawing lives in text.js, caption logic in caption-ops.js.
   2.9: gradient fill (F277), extra outlines (F286), curve (F291), bubbles (F293), word and letter styles (F294), countdown, scoreboard and ticker (F307).
   2.10: keyword highlight (F316), karaoke sweep (F317), second language (F328). Loads after extras.js. */
(function (root) {
  'use strict';
  const U = root.EdUI, M = root.EdModel, T_ = root.EdText, O = root.EdCaptionOps, C = root.EdCaptions;
  if (!U || !U.PANELS.text || !U.PANELS.captions) return;
  const S = U.S, h = U.h, edit = U.edit, toast = U.toast, UI = U.ui, { slider, chips, swatches, sect } = UI;
  const textClip = () => { const f = U.selClip(); return f && f.c.type === 'text' ? f.c : null; };
  const again = () => U.renderSheet();
  const change = (fn) => { edit(fn); again(); };
  const chip = (label, on, fn, act) => h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(!!on), 'data-act': act, onclick: fn }, label);
  const KEYWORD = '#FFD400';

  /* ---------- F307: live graphics ---------- */
  const GFX = {
    countdown: { n: 'Countdown', dur: 10, str: 'Countdown', t: { size: 48, bold: true, bg: '#000000', bgOp: 0.6 }, g: { type: 'countdown', from: 10 }, y: 0 },
    scoreboard: { n: 'Scoreboard', dur: 10, str: 'Score', t: { size: 20, bold: true, bg: '#111827', bgOp: 0.9 }, g: { type: 'scoreboard', a: 'HOME', b: 'AWAY', as: 0, bs: 0 }, y: -0.38 },
    ticker: { n: 'News ticker', dur: 12, str: 'Your headline goes here', t: { size: 18, bold: true, bg: '#B91C1C', bgOp: 1 }, g: { type: 'ticker', speed: 60 }, y: 0.42 }
  };
  function addGfx(kind) {
    const k = GFX[kind];
    change(() => { const c = M.textClip(S.eng.t, k.str, Object.assign({}, k.t)); c.text.gfx = Object.assign({}, k.g); c.dur = k.dur; c.aIn = 'none'; c.aOut = 'none'; c.tf.y = k.y; M.addClip(S.p, c); S.sel = c.id; S.sub = 'text'; });
  }
  function gfxControls(c) {
    const g = c.text.gfx, box = h('div');
    const set = (k, v) => change(() => { c.text.gfx = Object.assign({}, c.text.gfx, { [k]: v }); });
    const field = (label, k, type) => h('div', { class: 'row' }, h('label', null, label), h('input', { class: 'txt', type: type || 'text', value: g[k] == null ? '' : g[k], 'aria-label': label, 'data-gfx': k, onchange: (e) => set(k, type === 'number' ? Math.max(0, Math.round(+e.target.value) || 0) : e.target.value.slice(0, 16)) }));
    if (g.type === 'countdown') box.append(sect('Countdown'), field('Seconds', 'from', 'number'), h('div', { class: 'chips' }, chip('Count down', !g.up, () => set('up', false)), chip('Count up', g.up, () => set('up', true))));
    if (g.type === 'scoreboard') box.append(sect('Scoreboard'), field('Left team', 'a'), field('Left score', 'as', 'number'), field('Right team', 'b'), field('Right score', 'bs', 'number'), h('p', { class: 'mut small' }, 'To change the score partway, split this clip and edit the second half.'));
    if (g.type === 'ticker') box.append(sect('Ticker'), slider('Speed', 20, 200, 5, () => c.text.gfx.speed || 60, (v) => { c.text.gfx = Object.assign({}, c.text.gfx, { speed: v }); }, (v) => String(Math.round(v))));
    return box;
  }

  /* ---------- F294: style chosen words or letters ---------- */
  function spanControls(c) {
    const T = c.text, mode = S.spanMode || 'word', str = T_.applyCase(T.str, T.case);
    if (!S.spanPick || S.spanPick.id !== c.id || S.spanPick.mode !== mode) S.spanPick = { id: c.id, mode, set: new Set() };
    const pick = S.spanPick.set, units = []; let ink = 0;
    str.split(/\s+/).filter(Boolean).forEach((w) => {
      if (mode === 'word') { const n = T_.inkCount(w); units.push({ s: w, a: ink, b: ink + n }); ink += n; return; }
      T_.graphemes(w).forEach((g) => { units.push({ s: g, a: ink, b: ink + 1 }); ink += 1; });
    });
    const apply = (patch) => {
      if (!pick.size) { toast('Tap a ' + mode + ' first'); return; }
      change(() => {
        let spans = (T.spans || []).slice();
        pick.forEach((i) => {
          const u = units[i]; if (!u) return; const old = T_.styleAt(spans, u.a) || {};
          const next = patch ? Object.assign({}, old, patch(old), { a: u.a, b: u.b, auto: false }) : null;
          const cut = []; /* take [u.a, u.b) out of whatever covered it */
          spans.forEach((s) => { if (s.b <= u.a || s.a >= u.b) { cut.push(s); return; } if (s.a < u.a) cut.push(Object.assign({}, s, { b: u.a })); if (s.b > u.b) cut.push(Object.assign({}, s, { a: u.b })); });
          spans = next ? cut.concat(next) : cut;
        });
        c.text.spans = spans;
      });
    };
    const flip = (k) => apply((old) => ({ [k]: !(old[k] != null ? old[k] : T[k]) }));
    return h('div', { 'data-box': 'spans' }, sect('Style words or letters'),
      h('div', { class: 'chips' }, chip('Words', mode === 'word', () => { S.spanMode = 'word'; again(); }), chip('Letters', mode === 'letter', () => { S.spanMode = 'letter'; again(); })),
      h('div', { class: 'chips' }, units.slice(0, 120).map((u, i) => h('button', { class: 'chip' + (pick.has(i) ? ' on' : ''), 'aria-pressed': String(pick.has(i)), 'data-unit': i, style: (T_.styleAt(T.spans, u.a) || {}).color ? 'color:' + T_.styleAt(T.spans, u.a).color : '', onclick: (e) => { if (pick.has(i)) pick.delete(i); else pick.add(i); e.currentTarget.classList.toggle('on', pick.has(i)); e.currentTarget.setAttribute('aria-pressed', String(pick.has(i))); } }, u.s))),
      h('p', { class: 'mut small' }, 'Colour for the picked ones'), swatches(null, (v) => apply(() => ({ color: v }))),
      h('div', { class: 'chips' }, chip('Bold', false, () => flip('bold')), chip('Italic', false, () => flip('italic')), chip('Underline', false, () => flip('underline')),
        chip('Highlight box', false, () => apply((old) => ({ mark: old.mark ? '' : '#B45309' })), 'span-mark'), chip('Clear picked', false, () => apply(null), 'span-clear')));
  }

  /* ---------- the extra Style controls ---------- */
  function styleControls(c) {
    const T = c.text, set = (patch) => change(() => { Object.assign(c.text, patch); }), box = h('div', { 'data-box': 's29' });
    if (T.gfx && T.gfx.type === 'ticker') return box;
    const rings = () => (c.text.outlines || []);
    box.append(sect('Gradient fill'), h('div', { class: 'chips' }, chip('Gradient', T.grad, () => set({ grad: T.grad ? null : { color: '#FF2D55', angle: 90 } }), 'grad')));
    if (T.grad) box.append(h('p', { class: 'mut small' }, 'Fades from the text colour to this one'), swatches(T.grad.color, (v) => set({ grad: Object.assign({}, c.text.grad, { color: v }) })),
      slider('Gradient angle', 0, 360, 5, () => (c.text.grad && c.text.grad.angle != null ? c.text.grad.angle : 90), (v) => { c.text.grad = Object.assign({}, c.text.grad, { angle: v }); }, (v) => Math.round(v) + '°'));
    box.append(sect('More outlines'), h('div', { class: 'chips' },
      rings().length < 3 ? chip('Add outline', false, () => set({ outlines: rings().concat({ color: ['#000000', '#FF2D55', '#00E5FF'][rings().length], w: 3 }) }), 'add-outline') : null,
      rings().length ? chip('Remove last', false, () => set({ outlines: rings().slice(0, -1) })) : null));
    rings().forEach((q, i) => { const patch = (p) => (c.text.outlines = rings().map((r, j) => (j === i ? Object.assign({}, r, p) : r)));
      box.append(h('p', { class: 'mut small' }, 'Outline ' + (i + 2)), swatches(q.color, (v) => change(() => { patch({ color: v }); })), slider('Outline ' + (i + 2) + ' width', 0.5, 10, 0.5, () => rings()[i].w, (v) => { patch({ w: v }); })); });
    box.append(sect('Curve'), slider('Bend', -100, 100, 1, () => c.text.curve || 0, (v) => { c.text.curve = v; }, (v) => String(Math.round(v))),
      h('p', { class: 'mut small' }, 'Arabic and Indic scripts stay straight so their letters stay joined.'),
      sect('Bubble'), chips([['', 'None'], ['speech', 'Speech'], ['thought', 'Thought'], ['shout', 'Shout'], ['banner', 'Banner']], T.bubble || '', (v) => set(v && !T.bubble && !T.bg && /^#f{6}$/i.test(T.color) ? { bubble: v, color: '#111111' } : { bubble: v })));
    if (T.bubble === 'speech' || T.bubble === 'thought') box.append(chips([['bl', 'Tail bottom left'], ['br', 'Tail bottom right'], ['tl', 'Tail top left'], ['tr', 'Tail top right']], T.tail || 'bl', (v) => set({ tail: v })));
    if (T.bubble) box.append(h('p', { class: 'mut small' }, 'Bubble colour is the Background colour below. White if none.'));
    box.append(sect('Karaoke'), h('div', { class: 'chips' }, chip('Colour sweep', T.kara, () => set({ kara: T.kara ? '' : KEYWORD }), 'kara')));
    if (T.kara) box.append(swatches(T.kara, (v) => set({ kara: v })), h('p', { class: 'mut small' }, c.words ? 'Follows the recorded word timing.' : 'No word timing on this text, so the sweep is spread evenly over the clip.'));
    box.append(spanControls(c));
    return box;
  }

  const origText = U.PANELS.text.build;
  U.PANELS.text.build = function (body) {
    origText.call(this, body); const c = textClip();
    if (!c) { body.append(sect('Live graphics'), h('div', { class: 'chips' }, Object.keys(GFX).map((k) => h('button', { class: 'chip', 'data-gfxadd': k, onclick: () => addGfx(k) }, GFX[k].n)))); return; }
    const sub = S.sub || 'text';
    if (sub === 'style') body.append(styleControls(c));
    if (sub !== 'text') return;
    if (c.text.gfx) body.append(gfxControls(c));
    if (c.text.gfx && c.text.gfx.type !== 'ticker') { const ta = body.querySelector('textarea'); if (ta) ta.hidden = true; return; }
    if (c.text.gfx) return;
    body.append(sect('Second language'), h('textarea', { class: 'txt area', rows: 2, 'aria-label': 'Second language line', placeholder: 'Translation shown underneath', 'data-str2': '1', onchange: (e) => edit(() => { const v = e.target.value.trim(); if (v) c.text.str2 = v; else delete c.text.str2; }) }, c.text.str2 || ''));
    if (c.text.str2) body.append(swatches(c.text.color2 || '#FFD966', (v) => change(() => { c.text.color2 = v; })));
    body.append(sect('Keywords'), h('div', { class: 'chips' }, chip('Highlight keywords', (c.text.spans || []).some((s) => s.auto), () => change(() => { O.highlight(c, (c.text.spans || []).some((s) => s.auto) ? '' : KEYWORD); }), 'keywords')));
  };

  /* ---------- captions: keywords and second language for the whole video ---------- */
  async function translate(btn, msg) {
    const targets = root.EdExtras.captionTargets(); btn.disabled = true; let n = 0;
    try {
      for (const clip of targets) {
        const blob = S.blobs[clip.assetId]; if (!blob || !O.list(S.p).some((q) => q.c.cap === clip.id)) continue;
        const audio = await C.decode16k(blob, clip.in, clip.dur * clip.speed);
        const r = await C.transcribe(audio, { model: S.cap.model, lang: S.cap.lang, task: 'translate', onProgress: (p) => { msg.textContent = p.text; } });
        const items = r.words.map((w) => { const a = M.ltAt(clip, w.start + clip.in), b = M.ltAt(clip, w.end + clip.in); return { text: w.text, start: clip.start + Math.min(a, b), end: clip.start + Math.max(a, b) }; });
        edit(() => { n += O.pairSecond(S.p, items, clip.id); });
      }
      msg.textContent = n ? 'English added under ' + n + ' captions. Check it: machine translation makes mistakes.' : 'Nothing to translate. Create captions first.';
    } catch (e) { msg.textContent = 'Translation failed: ' + (e && e.message ? e.message : e); }
    btn.disabled = false;
  }
  function importSecond() {
    UI.pick('.srt,.vtt,text/plain', false, async (fl) => {
      const items = M.parseSRT((await fl[0].text()).replace(/(\d\d:\d\d)\.(\d{3})/g, '$1,$2')); if (!items.length) { toast('No captions found in that file'); return; }
      let n = 0; change(() => { n = O.pairSecond(S.p, items); }); toast('Second language added to ' + n + ' captions');
    });
  }
  const origCap = U.PANELS.captions.build;
  U.PANELS.captions.build = function (body) {
    origCap.call(this, body);
    if (!O.list(S.p).length) return;
    const msg = h('p', { class: 'mut small', 'aria-live': 'polite' });
    body.append(sect('Keywords'), h('div', { class: 'chips' },
      h('button', { class: 'chip', 'data-act': 'cap-keywords', onclick: () => { let n = 0; edit(() => { n = O.highlightAll(S.p, KEYWORD); }); toast(n + ' words highlighted'); } }, 'Highlight keywords'),
      h('button', { class: 'chip', onclick: () => { edit(() => { O.highlightAll(S.p, ''); }); toast('Highlights removed'); } }, 'Remove highlights')),
      sect('Second language'), h('div', { class: 'chips' },
        h('button', { class: 'chip', 'data-act': 'cap-translate', onclick: (e) => translate(e.currentTarget, msg) }, 'Add English translation'),
        h('button', { class: 'chip', 'data-act': 'cap-second-srt', onclick: importSecond }, 'Import .srt or .vtt'),
        h('button', { class: 'chip', onclick: () => { let n = 0; edit(() => { n = O.clearSecond(S.p); }); toast(n + ' removed'); } }, 'Remove second language')), msg);
  };
})(typeof window !== 'undefined' ? window : globalThis);
