/* Step 3.22 (F552): AI Image in the Editor, inside Genesis AI. FLUX.2 [klein] 4B through the gateway (server/ai-image.js).
   One screen, three jobs: words only = create, one picture = edit it, two to four = combine them. Anything AI makes is labelled
   "AI" with the subject and a blue Beta tag. Pictures leave the device only after a clear yes; the video itself never does. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdAIImageLogic, EC = root.EdCreate;
  if (!U || !U.PANELS || !U.PANELS.genai || !L || !EC) return;
  const S = U.S, h = U.h, toast = U.toast;
  const ST = { prompt: '', style: 'none', ratio: '16:9', big: false, refs: [], busy: null, results: [], cur: null, ai: null, aiAt: 0, left: null, keepSeed: false, sessionPics: false };
  const AI = () => root.GenesisAI;
  const open = () => EC.ST.view === 'image' && S.tool === 'genai';
  const redraw = () => { if (open()) U.renderSheet(); };

  const IC = { image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-4.5L7 20"/><path d="M17.5 3v3M16 4.5h3"/>', left: '<path d="m15 18-6-6 6-6"/>', chev: '<path d="m9 6 6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', frame: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><rect x="8.5" y="8.5" width="7" height="7" rx="1.5"/>', device: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>', again: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>' };
  const ico = (n, s) => { const e = h('span', { class: 'gx-ic', 'aria-hidden': 'true' }); e.innerHTML = '<svg viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (IC[n] || '') + '</svg>'; return e; };
  const beta = () => h('em', { class: 'ai-beta' }, 'Beta');
  const aiLabel = (subject) => h('span', { class: 'ai-label' }, h('i', null, 'AI'), h('b', null, subject));
  const chip = (label, on, fn, attrs) => h('button', Object.assign({ class: 'chip' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', onclick: fn }, attrs || {}), label);
  const sect = (t, sub) => h('div', { class: 'gx-sect' }, h('b', null, t), sub ? h('span', null, sub) : null);
  const note = (t, cls) => h('p', { class: 'gx-note ' + (cls || '') }, t);

  async function state(fresh) { const A = AI(); if (!A || !A.imageCheck) return (ST.ai = { ready: false, reason: 'missing' }); const c = await A.imageCheck({ fresh: !!fresh }); ST.aiAt = Date.now(); return (ST.ai = c); }
  const ready = () => !!(ST.ai && ST.ai.ready);

  /* ---------- pictures in: the frame you see, a file, or an earlier result. All shrunk on this device first. ---------- */
  function drawFit(src, sw, sh) {
    const f = L.fitRef(sw, sh), cv = document.createElement('canvas'); cv.width = f.w; cv.height = f.h; const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, f.w, f.h); x.drawImage(src, 0, 0, f.w, f.h);
    return { url: cv.toDataURL('image/jpeg', 0.9), w: f.w, h: f.h };
  }
  function addRef(r) { if (!L.canAddRef(ST.refs.length)) { toast('Up to ' + L.MAX_REFS + ' pictures.'); return false; } ST.refs.push(r); return true; }
  function addFrame() {
    const cv = document.getElementById('cv'); if (!cv || !cv.width) { toast('Open a project with something on screen first.'); return; }
    try { const r = drawFit(cv, cv.width, cv.height); r.name = 'Frame at ' + (EC && S.eng && typeof S.eng.t === 'number' ? S.eng.t.toFixed(1) + 's' : 'playhead'); if (addRef(r)) redraw(); }
    catch (_) { toast('Could not copy the frame. Try again.'); }
  }
  async function addFiles(files) {
    for (const f of Array.from(files || []).slice(0, L.MAX_REFS)) {
      if (!/^image\//.test(f.type)) { toast((f.name || 'That file') + ' is not a picture.'); continue; }
      try { const bmp = await createImageBitmap(f), r = drawFit(bmp, bmp.width, bmp.height); r.name = f.name || 'Picture'; if (bmp.close) bmp.close(); if (!addRef(r)) break; }
      catch (_) { toast('Could not read ' + (f.name || 'that picture') + '.'); }
    }
    redraw();
  }
  async function addResult(res) {
    try { const bmp = await createImageBitmap(res.blob), r = drawFit(bmp, bmp.width, bmp.height); r.name = 'AI picture'; if (bmp.close) bmp.close(); if (addRef(r)) { toast('Added as image ' + (ST.refs.length - 1) + '. Say what to change.'); redraw(); } }
    catch (_) { toast('Could not use that picture.'); }
  }

  /* ---------- a clear yes before anything leaves the device ---------- */
  function ask(withPics) {
    return new Promise((res) => {
      let m; const done = (v) => { res(v); m.close(); };
      m = U.modal([h('h3', null, 'Make a picture with AI?'),
        h('p', null, withPics ? 'Genesis sends your words and the ' + (ST.refs.length === 1 ? 'reference picture' : ST.refs.length + ' reference pictures') + ' (small copies, up to 512 pixels) to Genesis AI, which uses the FLUX.2 Klein picture model.' : 'Genesis sends your words to Genesis AI, which uses the FLUX.2 Klein picture model.'),
        h('p', { class: 'mut' }, 'Your video and your other pictures stay on this device. What comes back is a new picture you can keep or throw away.'),
        h('div', { class: 'mbtns' }, h('button', { class: 'btn', type: 'button', onclick: () => done(false) }, 'Not now'), h('button', { class: 'btn key', type: 'button', 'data-act': 'aiimg-allow', onclick: () => done(true) }, 'Allow and continue'))], { onClose: () => res(false) });
    });
  }
  async function consented() {
    const A = AI(), pics = ST.refs.length > 0;
    if (pics ? ST.sessionPics : A.hasImageConsent()) return true;
    if (!(await ask(pics))) return false;
    if (pics) ST.sessionPics = true; A.setImageConsent(true); return true;
  }

  /* ---------- make it ---------- */
  async function make(fresh) {
    if (ST.busy) return;
    if (!L.promptOk(ST.prompt)) { toast('Describe the picture first.'); return; }
    const st = await state(true); if (!st.ready) { toast(L.reasonText(st.reason)); redraw(); return; }
    if (!(await consented())) return;
    const n = ST.refs.length, sz = n === 1 ? L.sizeLike(ST.refs[0].w, ST.refs[0].h, ST.big) : L.sizeFor(ST.ratio, ST.big), ac = new AbortController();
    const seed = ST.keepSeed && ST.cur && !fresh ? ST.cur.seed : undefined;
    ST.busy = { msg: n === 0 ? 'Making your picture…' : n === 1 ? 'Changing your picture…' : 'Combining your pictures…', cancel: () => ac.abort() }; redraw();
    try {
      const r = await AI().image({ prompt: L.buildPrompt(ST.prompt, ST.style, n), width: sz.w, height: sz.h, seed, refs: ST.refs.map((x) => x.url), signal: ac.signal });
      const res = { blob: r.blob, url: URL.createObjectURL(r.blob), seed: r.seed, prompt: ST.prompt, w: r.width, h: r.height, mode: r.mode, at: Date.now() };
      ST.results.unshift(res); while (ST.results.length > 6) { const old = ST.results.pop(); try { URL.revokeObjectURL(old.url); } catch (_) { /* ignore */ } }
      ST.cur = res; ST.left = r.remainingToday;
    } catch (e) { if (!(e && e.code === 'cancelled')) { toast(e && e.message ? e.message : 'AI did not make a picture. Try again.'); if (e && (e.code === 'budget' || e.code === 'daily_limit')) state(true).then(redraw, redraw); } }
    finally { ST.busy = null; redraw(); }
  }
  const saveBlob = (blob, name) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
  async function share(blob, name) { const f = new File([blob], name, { type: blob.type }); if (root.navigator && root.navigator.canShare && root.navigator.canShare({ files: [f] })) { try { await root.navigator.share({ files: [f] }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } saveBlob(blob, name); }
  async function addToProject(res) {
    if (!S.p) { toast('Open a project first.'); return; }
    try { await U.importBlobs([{ blob: res.blob, name: 'AI picture ' + res.seed + '.png' }], { at: S.eng && typeof S.eng.t === 'number' ? S.eng.t : 0 }); toast('Added to your project. It is an AI picture, so label it if you publish it.'); }
    catch (_) { toast('Could not add the picture.'); }
  }

  /* ---------- the screen ---------- */
  const go = (v) => { EC.ST.view = v; EC.ST.note = ''; U.renderSheet(); };
  function view(body) {
    body.append(h('button', { class: 'gx-back', type: 'button', 'data-act': 'gx-back', onclick: () => go('hub') }, ico('left', 18), 'Genesis AI'));
    if (ST.busy) { body.append(h('div', { class: 'gx-busy' }, h('div', { class: 'spin' }), h('p', { 'data-gx-busy': '1' }, ST.busy.msg), h('button', { class: 'btn', type: 'button', 'data-act': 'gx-cancel', onclick: () => ST.busy && ST.busy.cancel() }, 'Cancel'))); return; }
    if (!ST.ai || Date.now() - ST.aiAt > 30000) { ST.aiAt = Date.now(); state().then(redraw, redraw); }
    const n = ST.refs.length, up = ready();
    body.append(h('div', { class: 'ai-head' }, aiLabel('Image'), beta(), h('span', { class: 'ai-model' }, 'FLUX.2 Klein')));
    body.append(h('div', { class: 'gx-status', role: 'status', 'aria-live': 'polite' }, h('i', { class: 'gx-dot ' + (!ST.ai ? 'wait' : up ? 'on' : 'off') }),
      h('div', null, h('b', null, !ST.ai ? 'Checking AI pictures…' : up ? 'AI pictures are on' : 'AI pictures are off'),
        h('span', null, !ST.ai ? '' : up ? (L.when(ST.left) || 'Your words' + (n ? ' and reference pictures' : '') + ' are sent only when you tap Make.') : L.reasonText(ST.ai.reason)))));
    body.append(h('p', { class: 'gx-note lead' }, h('b', null, L.modeName(n) + '. '), L.refHint(n)));

    const ta = h('textarea', { class: 'txt area', rows: 3, maxlength: 600, placeholder: n ? 'e.g. Change the background to a bright modern office' : 'e.g. A calm podcast studio, warm wood, soft light', 'aria-label': 'Describe the picture', 'data-aiimg': 'prompt', oninput: (e) => { ST.prompt = e.target.value; } }); ta.value = ST.prompt;
    body.append(ta);
    const ideas = n ? L.IDEAS_EDIT : L.IDEAS_CREATE;
    body.append(h('div', { class: 'chips' }, ideas.map((x) => chip(x[0].length > 34 ? x[0].slice(0, 32) + '…' : x[0], false, () => { ST.prompt = n ? x[0] + (x[1] ? '. ' + x[1] : '') : x[0]; if (!n && x[1]) ST.style = x[1]; redraw(); }))));
    body.append(sect('Look'), h('div', { class: 'chips' }, L.STYLES.map((s) => chip(s.name, ST.style === s.id, () => { ST.style = s.id; redraw(); }, { 'data-style': s.id }))));

    body.append(sect('Pictures to start from', 'Optional · up to ' + L.MAX_REFS));
    if (n) body.append(h('div', { class: 'ai-refs' }, ST.refs.map((r, i) => h('div', { class: 'ai-ref' }, h('img', { src: r.url, alt: 'Image ' + i + ': ' + r.name }), h('span', null, 'image ' + i), h('button', { class: 'ai-x', type: 'button', 'aria-label': 'Remove image ' + i, onclick: () => { ST.refs.splice(i, 1); redraw(); } }, ico('x', 14))))));
    const pick = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: true, hidden: true, onchange: (e) => { addFiles(e.target.files); e.target.value = ''; } });
    body.append(h('div', { class: 'gx-row' },
      h('button', { class: 'btn', type: 'button', 'data-act': 'aiimg-frame', disabled: L.canAddRef(n) ? null : true, onclick: addFrame }, ico('frame', 16), 'Current frame'),
      h('button', { class: 'btn', type: 'button', 'data-act': 'aiimg-file', disabled: L.canAddRef(n) ? null : true, onclick: () => pick.click() }, ico('device', 16), 'From device'), pick));
    if (n) body.append(note('Pictures are shrunk on your device before they are sent, so very fine detail can change.', 'small'));

    if (n !== 1) body.append(sect('Shape'), h('div', { class: 'chips' }, L.RATIOS.map((r) => chip(r.name, ST.ratio === r.id, () => { ST.ratio = r.id; redraw(); }, { 'data-ratio': r.id }))));
    else body.append(note('An edit keeps the shape of image 0.', 'small'));
    const sz = n === 1 ? L.sizeLike(ST.refs[0].w, ST.refs[0].h, ST.big) : L.sizeFor(ST.ratio, ST.big);
    body.append(h('div', { class: 'chips' }, chip('Standard', !ST.big, () => { ST.big = false; redraw(); }, { 'data-size': 'std' }), chip('Large', ST.big, () => { ST.big = true; redraw(); }, { 'data-size': 'big' })), note(sz.w + ' × ' + sz.h + ' · ' + L.costWord(sz.w, sz.h) + (n ? '' : ''), 'small'));

    const label = n === 0 ? 'Make picture' : n === 1 ? 'Change picture' : 'Combine pictures';
    body.append(h('button', { class: 'btn key big', type: 'button', 'data-act': 'aiimg-make', disabled: up && L.promptOk(ST.prompt) ? null : true, onclick: () => make(true) }, label));
    if (!up && ST.ai) body.append(note(L.reasonText(ST.ai.reason) + ' Everything else in Genesis still works on your device.', 'small'));

    const cur = ST.cur;
    if (cur) {
      body.append(sect('Your picture', 'Seed ' + cur.seed));
      body.append(h('div', { class: 'ai-result' }, h('img', { class: 'ai-pic', src: cur.url, alt: 'AI picture: ' + cur.prompt.slice(0, 80), width: cur.w, height: cur.h }), h('span', { class: 'ai-tag' }, h('i', null, 'AI'), 'Image'), beta()));
      body.append(h('div', { class: 'gx-row' }, h('button', { class: 'btn key', type: 'button', 'data-act': 'aiimg-add', disabled: S.p ? null : true, onclick: () => addToProject(cur) }, 'Add to project'), h('button', { class: 'btn', type: 'button', 'data-act': 'aiimg-save', onclick: () => saveBlob(cur.blob, L.fileName(cur.prompt, cur.seed)) }, 'Save')));
      body.append(h('div', { class: 'chips' }, chip('Share', false, () => share(cur.blob, L.fileName(cur.prompt, cur.seed))), chip('Use as a starting picture', false, () => addResult(cur), { 'data-act': 'aiimg-reuse' }), chip('Try another', false, () => make(true), { 'data-act': 'aiimg-another' }), chip('Keep the look', ST.keepSeed, () => { ST.keepSeed = !ST.keepSeed; redraw(); }, { 'data-act': 'aiimg-seed' })));
      body.append(note(ST.keepSeed ? 'Keep the look: the next picture uses the same seed, so small word changes change less.' : 'AI pictures can be wrong or odd. Check them, and label them as AI if you publish them.', 'small'));
      if (ST.results.length > 1) body.append(h('div', { class: 'ai-hist', role: 'group', 'aria-label': 'Earlier pictures' }, ST.results.map((r, i) => h('button', { class: 'ai-h' + (r === cur ? ' on' : ''), type: 'button', 'aria-label': 'Picture ' + (i + 1), onclick: () => { ST.cur = r; redraw(); } }, h('img', { src: r.url, alt: '' })))));
    }
    body.append(note('Made with FLUX.2 [klein] 4B by Black Forest Labs (Apache 2.0), run by Genesis AI. Beta: it will keep improving.', 'small'));
  }

  /* ---------- hooks into the Genesis AI panel ---------- */
  const hubCard = () => h('button', { class: 'gx-card', type: 'button', 'data-feature': 'image', onclick: () => go('image') }, h('span', { class: 'gx-cico' }, ico('image', 24)),
    h('span', { class: 'gx-ctext' }, h('b', null, 'AI Image ', beta()), h('span', null, 'Make a picture from words, change a frame, or combine up to four pictures.'), h('em', null, 'Needs AI · Beta')), ico('chev', 18));
  const bridge = () => h('div', { class: 'ai-bridge' }, sect('AI backdrop', 'Beta'), note('Want a real picture instead of a designed one? Describe it and AI makes one.', 'small'),
    h('button', { class: 'btn', type: 'button', 'data-act': 'bd-aiimage', onclick: () => { const B = EC.ST.back || {}; if (B.desc && !ST.prompt) ST.prompt = B.desc; ST.style = 'studio'; if (B.ratio) ST.ratio = B.ratio; go('image'); } }, aiLabel('Backdrop'), beta()));
  const P = U.PANELS.genai, origBuild = P.build, origTitle = P.title;
  P.title = function () { return EC.ST.view === 'image' ? 'AI Image' : origTitle.apply(this, arguments); };
  P.build = function (body) {
    if (EC.ST.view === 'image') { body.classList.add('gx', 'ai'); view(body); return; }
    origBuild.apply(this, arguments);
    if (EC.ST.view === 'hub') { const a = body.querySelector('[data-feature="backdrop"]'); if (a && !body.querySelector('[data-feature="image"]')) a.after(hubCard()); }
    else if (EC.ST.view === 'backdrop' && !EC.ST.busy) body.append(bridge());
  };
  /* Other tools (the agent, thumbnails) can open it with words already filled in: EdAIImage.open({ prompt, ratio, style }). */
  function openWith(o) { o = o || {}; if (o.prompt) ST.prompt = String(o.prompt).slice(0, 600); if (o.ratio) ST.ratio = o.ratio; if (o.style) ST.style = o.style; EC.ST.view = 'image'; EC.ST.note = ''; U.openTool('genai'); }
  root.EdAIImage = { ST, open: openWith, make, addFrame, addFiles, state };
})(window);
