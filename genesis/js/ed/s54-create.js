/* Step 3.20: Rejuvini AI, one tool in the Editor with five parts (logic: s54-create-logic.js).
   Shorts, Rough cut, Post copy, Thumbnails, Backdrops. Everything that can run on this device does. Claude (GenesisAI, through the gateway)
   is offered only as an upgrade, only when it is really on, and only after a clear yes. Only text leaves the device: never video, audio or pictures. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdCreateLogic, C = root.EdCaptions, T = root.EdTranscript;
  if (!U || !U.PANELS || !L || !C || !T) return;
  const S = U.S, M = U.M, h = U.h, toast = U.toast, Store = U.Store, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  const ST = { view: 'hub', ai: null, aiAt: 0, busy: null, shorts: null, cut: null, post: { platform: 'tiktok', tone: 'natural', note: '', result: null, pick: 0 }, thumb: null, back: { desc: '', recipe: 'gold-studio', colors: null, seed: 7, ratio: '16:9', why: '' }, made: [], note: '' };
  const SIZES = { '16:9': { w: 1280, h: 720, n: 'YouTube' }, '9:16': { w: 1080, h: 1920, n: 'Vertical' }, '1:1': { w: 1080, h: 1080, n: 'Square' } };
  const GOLD = '#D6AD70';

  /* ---------- small things ---------- */
  const IC = {
    shorts: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="m11 9.5 3 2.5-3 2.5z"/>', cut: '<circle cx="6" cy="6" r="2.6"/><circle cx="6" cy="18" r="2.6"/><path d="M20 5 8.2 15.8M20 19 8.2 8.2"/>',
    post: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14 7 3 3"/>', thumb: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10.5" r="1.8"/><path d="m21 16-5-4.5L7 19"/>',
    back: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15c4-5 7 1 11-3 3-3 5-1 7 0"/>', spark: '<path d="m12 3 1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    chev: '<path d="m9 6 6 6-6 6"/>', left: '<path d="m15 18-6-6 6-6"/>', check: '<path d="M20 6 9 17l-5-5"/>'
  };
  const ico = (n, s) => { const e = h('span', { class: 'gx-ic', 'aria-hidden': 'true' }); e.innerHTML = '<svg viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (IC[n] || '') + '</svg>'; return e; };
  const chip = (label, on, fn, attrs) => h('button', Object.assign({ class: 'chip' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', onclick: fn }, attrs || {}), label);
  const sect = (t, sub) => h('div', { class: 'gx-sect' }, h('b', null, t), sub ? h('span', null, sub) : null);
  const note = (t, cls) => h('p', { class: 'gx-note ' + (cls || '') }, t);
  const lead = (t) => h('p', { class: 'gx-note lead' }, t);
  const fmt = L.fmt;
  const word = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const AI = () => root.GenesisAI;
  const reasonText = (r) => ({ off: 'Rejuvini AI is not switched on for this app yet.', budget: 'The AI budget for this app is used up for now.', down: 'The AI service is not answering right now.', offline: 'You are offline.', none: 'AI is not set up in this build.', missing: 'AI is not part of this build.' }[r] || 'Rejuvini AI is not available right now.');
  async function aiState(fresh) { const A = AI(); if (!A) return (ST.ai = { ready: false, reason: 'missing' }); const c = await A.check({ fresh: !!fresh }); ST.aiAt = Date.now(); return (ST.ai = c); }
  const aiReady = () => !!(ST.ai && ST.ai.ready);
  const go = (v) => { ST.view = v; ST.note = ''; U.renderSheet(); };
  const redraw = () => { if (S.tool === 'genai') U.renderSheet(); };

  /* The clip these tools work on: the selected video, else the longest video on the main track. */
  function target() {
    if (!S.p) return null; const f = U.selClip(); if (f && f.c.type === 'video') return f.c;
    const main = M.mainTrack(S.p).clips.filter((c) => c.type === 'video'); return main.sort((a, b) => b.dur - a.dur)[0] || null;
  }
  const nameOf = (c) => (S.p.assets[c.assetId] && S.p.assets[c.assetId].name) || 'Clip';
  const useNo = (c) => (c.rev || M.hasCurve(c) ? 'Turn off reverse and the speed curve on this clip first.' : '');
  async function blobOf(c) { return S.blobs[c.assetId] || (await (await fetch(S.eng.assets[c.assetId].url)).blob()); }
  const wordsOf = (c) => T.forClip(S.p, c).map((w) => ({ text: w.text, start: w.start, end: w.end }));
  const copyText = (t) => (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText ? root.navigator.clipboard.writeText(t) : new Promise((ok, no) => { const a = h('textarea', { readonly: true }); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); const r = document.execCommand && document.execCommand('copy'); a.remove(); r ? ok() : no(new Error('Copy is not available here.')); }));
  function saveBlob(blob, name) { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
  async function shareBlob(blob, name) { const f = new File([blob], name, { type: blob.type }); if (root.navigator && root.navigator.canShare && root.navigator.canShare({ files: [f] })) { try { await root.navigator.share({ files: [f] }); return true; } catch (e) { if (e && e.name === 'AbortError') return true; } } saveBlob(blob, name); return false; }

  /* Run something long with a visible message and an optional cancel. The panel shows ST.busy until it ends. */
  async function run(label, fn) {
    if (ST.busy) return null; let stop = false; ST.busy = { msg: label, cancel: () => { stop = true; ST.busy && (ST.busy.msg = 'Stopping…'); } }; redraw();
    const say = (m) => { if (ST.busy) ST.busy.msg = m; const n = document.querySelector('[data-gx-busy]'); if (n) n.textContent = m; };
    try { return await fn(say, () => stop); } catch (e) { if (!(e && e.cancelled)) toast((e && e.message) || 'Something went wrong.'); return null; } finally { ST.busy = null; redraw(); }
  }

  /* ---------- the words: heard on this device, saved with the video ---------- */
  async function listen(c, say, stopped) {
    const have = wordsOf(c); if (have.length) return have;
    const cap = S.cap || { model: 'tiny', lang: 'auto' }, span = c.dur * c.speed; say('Listening to the video on this device…');
    const audio = await C.decode16k(await blobOf(c), c.in, span);
    const r = await C.transcribe(audio, { model: cap.model || 'tiny', lang: cap.lang || 'auto', onProgress: (p) => say(p && p.text ? p.text : 'Listening…') });
    if (stopped()) throw Object.assign(new Error('Cancelled'), { cancelled: true });
    const words = r.words.map((w) => ({ text: w.text, start: w.start + c.in, end: w.end + c.in })); if (!words.length) throw new Error('No speech was found in this video.');
    T.save(S.p, c, words); U.queueSave(); return wordsOf(c);
  }

  /* ---------- AI: honest status, a clear yes first, text only ---------- */
  function consent(what) {
    return new Promise((res) => {
      let m; const done = (v) => { res(v); m.close(); };
      m = U.modal([h('h3', null, 'Send text to Rejuvini AI?'), h('p', null, 'To do this, Genesis sends ' + what + ' to Rejuvini AI, which uses Claude.'), h('p', { class: 'mut' }, 'Only text is sent. Your video, audio and pictures stay on this device. You can turn this off any time at the bottom of Rejuvini AI.'),
        h('div', { class: 'mbtns' }, h('button', { class: 'btn', type: 'button', onclick: () => done(false) }, 'Not now'), h('button', { class: 'btn key', type: 'button', 'data-act': 'ai-allow', onclick: () => done(true) }, 'Allow and continue'))], { onClose: () => res(false) });
    });
  }
  /* Returns the reply, or null when the person said no or AI is off (the reason is shown, never hidden). */
  async function ask(task, prompt, what, opt) {
    const A = AI(); const st = await aiState(true); if (!st.ready) { toast(reasonText(st.reason) + ' This still works on your device.'); redraw(); return null; }
    if (!A.hasConsent()) { if (!(await consent(what))) return null; A.setConsent(true); }
    try { const r = await A.complete(opt && opt.messages ? { task, messages: opt.messages, json: true } : { task, prompt, json: true }); ST.left = r.remainingToday; if (r.truncated && !r.json) throw new Error('The AI reply was cut short. Try again.'); return r; }
    catch (e) { toast(e && e.message ? e.message : 'AI did not answer. Try again.'); return null; }
  }
  const textLine = (words) => word(words.length, 'word') + ' of text from your video';

  /* ---------- panel ---------- */
  const FEATURES = [
    { id: 'shorts', icon: 'shorts', name: 'Shorts', line: 'Finds the best 20 to 60 second moments and builds them as vertical shorts, captions included.', tag: 'On device, AI picks optional' },
    { id: 'cut', icon: 'cut', name: 'Rough cut', line: 'Keeps your best take of every retake, and removes dead air and ums. You review every choice.', tag: 'On device, AI settles close calls' },
    { id: 'post', icon: 'post', name: 'Post copy', line: 'Titles, caption and hashtags for TikTok, Reels, Shorts, YouTube, X and LinkedIn.', tag: 'AI writes, plain draft without it' },
    { id: 'thumb', icon: 'thumb', name: 'Thumbnails', line: 'Picks your sharpest, best lit frames, then composes one with a headline over a backdrop.', tag: 'On device, AI headlines optional' },
    { id: 'backdrop', icon: 'back', name: 'Backdrops', line: 'Twelve designed backdrops, or describe a mood and let AI choose the colours.', tag: 'On device, AI choice optional' }
  ];
  const TITLES = { hub: 'Rejuvini AI', shorts: 'Shorts', cut: 'Rough cut', post: 'Post copy', thumb: 'Thumbnails', backdrop: 'Backdrops' };

  function status() {
    const A = AI(), st = ST.ai, ready = aiReady(), on = ready && A && A.hasConsent();
    const dot = h('i', { class: 'gx-dot ' + (!st ? 'wait' : ready ? 'on' : 'off') });
    const head = !st ? 'Checking Rejuvini AI…' : ready ? 'Rejuvini AI is on' : 'Rejuvini AI is off';
    const sub = !st ? '' : ready ? (on ? 'Text only is sent, and only when you tap an AI button.' + (ST.left != null ? ' ' + ST.left + ' left today.' : '') : 'It asks before it sends anything.') : reasonText(st.reason) + ' Everything below still works on your device.';
    return h('div', { class: 'gx-status', role: 'status', 'aria-live': 'polite' }, dot, h('img', { src: 'assets/rejuvini-mark.svg', width: 18, height: 18, alt: '' }), h('div', null, h('b', null, head), h('span', null, sub)));
  }
  function hub(body, c) {
    if (!ST.ai || Date.now() - ST.aiAt > 30000) { ST.aiAt = Date.now(); aiState().then(redraw, redraw); }
    body.append(status());
    body.append(c ? h('p', { class: 'gx-working' }, 'Working on ', h('b', null, nameOf(c)), ' · ' + fmt(c.dur)) : note('Add a video to the timeline to begin. Backdrops work without one.'));
    FEATURES.forEach((f) => body.append(h('button', { class: 'gx-card', type: 'button', 'data-feature': f.id, onclick: () => go(f.id) }, h('span', { class: 'gx-cico' }, ico(f.icon, 24)), h('span', { class: 'gx-ctext' }, h('b', null, f.name), h('span', null, f.line), h('em', null, f.tag)), ico('chev', 18))));
    const A = AI(), on = !!(A && A.hasConsent()), sw = h('input', { type: 'checkbox', 'data-act': 'ai-consent', 'aria-label': 'Allow sending text to Rejuvini AI', onchange: (e) => { A && A.setConsent(e.target.checked); redraw(); } }); sw.checked = on; if (!A) sw.disabled = true;
    body.append(h('label', { class: 'gx-consent' }, sw, h('span', null, h('b', null, 'Allow sending text to Rejuvini AI'), h('small', null, 'Only the words from your video go, never video, audio or pictures. Off means Genesis asks every time.'))));
  }
  const back = (body) => body.append(h('button', { class: 'gx-back', type: 'button', 'data-act': 'gx-back', onclick: () => go('hub') }, ico('left', 18), h('img', { src: 'assets/rejuvini-mark.svg', width: 18, height: 18, alt: '' }), 'Rejuvini AI'));
  function busyCard(body) {
    body.append(h('div', { class: 'gx-busy' }, h('div', { class: 'spin' }), h('p', { 'data-gx-busy': '1' }, ST.busy.msg), ST.busy.cancel ? h('button', { class: 'btn', type: 'button', 'data-act': 'gx-cancel', onclick: () => ST.busy && ST.busy.cancel() }, 'Cancel') : null));
  }
  const needClip = (body) => { body.append(note('Add a video to the timeline first, or tap the clip you want to use.')); };
  const pending = (body, c, why, fn) => { body.append(note(why), h('button', { class: 'btn key big', type: 'button', 'data-act': 'gx-listen', onclick: fn }, 'Listen to this video')); body.append(note('Listening runs on this device. The first time it downloads the speech model (about 40 MB) and keeps it.', 'small')); };

  /* ---------- 1. Shorts ---------- */
  const shortStyles = () => C.STYLES.filter((s) => ['bold', 'words', 'karaoke', 'classic', 'gold'].includes(s.id));
  function shortsView(body, c) {
    back(body); if (!c) return needClip(body); const no = useNo(c); if (no) return body.append(note(no));
    let st = ST.shorts; if (!st || st.clipId !== c.id) st = ST.shorts = { clipId: c.id, cands: null, ai: {}, sel: new Set(), style: 'bold', caps: true, reframe: true };
    const words = wordsOf(c);
    body.append(lead('Finds clips of about 20 to 60 seconds that open well and end cleanly.'));
    if (c.dur < 25) return body.append(note('This video is too short for shorts. They need at least about 25 seconds of speech.'));
    if (!words.length) return pending(body, c, 'Genesis needs the words to judge moments.', () => run('Listening…', async (say, stopped) => { await listen(c, say, stopped); ST.shorts = null; ST.shorts = { clipId: c.id, cands: null, ai: {}, sel: new Set(), style: 'bold', caps: true, reframe: true }; }));
    if (!st.cands) {
      body.append(note(word(words.length, 'word') + ' heard.'), h('button', { class: 'btn key big', type: 'button', 'data-act': 'shorts-find', onclick: () => { st.cands = L.shortCandidates(words); st.sel = new Set(st.cands.slice(0, 3).map((x) => x.id)); if (!st.cands.length) toast('No clear moments of 20 seconds or more were found.'); redraw(); } }, 'Find the best moments'));
      return;
    }
    if (!st.cands.length) return body.append(note('No clear moments of 20 seconds or more were found. Try a video with more continuous talking.'), h('button', { class: 'btn', type: 'button', onclick: () => { st.cands = null; redraw(); } }, 'Try again'));
    const order = st.cands.slice().sort((a, b) => (st.ai[b.id] ? 1 : 0) - (st.ai[a.id] ? 1 : 0) || b.score - a.score);
    const aiBtn = h('button', { class: 'btn', type: 'button', 'data-act': 'shorts-ai', disabled: !aiReady() || Object.keys(st.ai).length ? true : null, onclick: async () => {
      const r = await ask('shorts-pick', L.shortsPrompt(st.cands), word(st.cands.length, 'short passage') + ' from your video'); if (!r) return;
      const picks = L.parseShortsReply(r.json, st.cands); if (!picks) { toast('AI did not give usable picks. Your on-device order stays.'); return; }
      picks.forEach((p) => { st.ai[p.id] = p; }); st.sel = new Set(picks.slice(0, 3).map((p) => p.id)); redraw(); } }, Object.keys(st.ai).length ? 'AI picks marked' : 'Improve picks with AI');
    body.append(h('div', { class: 'gx-row' }, aiBtn, h('button', { class: 'btn', type: 'button', onclick: () => { st.cands = null; st.ai = {}; redraw(); } }, 'Search again')));
    if (!aiReady() && ST.ai) body.append(note(reasonText(ST.ai.reason) + ' Your on-device order is used.', 'small'));
    order.forEach((x) => {
      const a = st.ai[x.id], on = st.sel.has(x.id), title = a ? a.title : x.title;
      body.append(h('div', { class: 'gx-clip' + (on ? ' on' : ''), 'data-short': x.id },
        h('button', { class: 'gx-pick', type: 'button', 'aria-pressed': on ? 'true' : 'false', 'aria-label': (on ? 'Selected: ' : 'Select: ') + title, onclick: () => { on ? st.sel.delete(x.id) : st.sel.add(x.id); redraw(); } }, on ? ico('check', 16) : null),
        h('div', { class: 'gx-ctext' }, h('b', null, title), h('span', { class: 'gx-meta' }, fmt(x.start) + ' to ' + fmt(x.end) + ' · ' + Math.round(x.dur) + 's', a ? h('em', { class: 'gx-badge' }, 'AI pick') : null),
          a && a.why ? h('span', { class: 'gx-why' }, a.why) : null, h('div', { class: 'chips small' }, x.reasons.slice(0, 3).map((r) => h('span', { class: 'gx-tag' }, r))), x.warns.length ? h('span', { class: 'gx-warn' }, x.warns[0]) : null, h('span', { class: 'gx-quote' }, x.text.slice(0, 140) + (x.text.length > 140 ? '…' : '')))));
    });
    body.append(sect('How they are made'), h('div', { class: 'chips' }, chip('Captions', st.caps, () => { st.caps = !st.caps; redraw(); }, { 'data-opt': 'caps' }), chip('Follow the speaker', st.reframe, () => { st.reframe = !st.reframe; redraw(); }, { 'data-opt': 'reframe' })));
    if (st.caps) body.append(h('div', { class: 'chips' }, shortStyles().map((s) => chip(s.n, st.style === s.id, () => { st.style = s.id; redraw(); }, { 'data-style': s.id }))));
    const n = st.sel.size;
    body.append(h('button', { class: 'btn key big', type: 'button', 'data-act': 'shorts-make', disabled: n ? null : true, onclick: () => makeShorts(c, st) }, n ? 'Make ' + word(n, 'short') : 'Select a moment'), note('Each short becomes its own vertical project. Your current project is not changed.', 'small'));
    if (ST.made.length) { body.append(sect('Made just now')); ST.made.forEach((m) => body.append(h('button', { class: 'gx-made', type: 'button', onclick: () => U.openProject(m.p) }, ico('shorts', 18), h('span', null, m.p.name), h('em', null, 'Open')))); }
  }
  async function makeShorts(c, st) {
    const picks = st.cands.filter((x) => st.sel.has(x.id)).sort((a, b) => a.start - b.start); if (!picks.length) return;
    await run('Building ' + word(picks.length, 'short') + '…', async (say) => {
      const asset = S.p.assets[c.assetId], blob = await blobOf(c); let off = null;
      if (!(await Store.getMedia(c.assetId))) await Store.putMedia(c.assetId, blob, { name: nameOf(c) });
      if (st.reframe && asset.w && asset.h && asset.w > asset.h && S.eng.assets[c.assetId] && Store.saliency) { try { say('Finding where the speaker is…'); const pt = await Store.saliency(S.eng.assets[c.assetId].url, asset.dur || c.dur, 8); off = M.reframeOffset(pt.x, pt.y, asset.w / asset.h, 9 / 16); } catch (_) { off = null; } }
      const made = [];
      for (let i = 0; i < picks.length; i++) {
        const x = picks[i], a = st.ai[x.id], name = (a ? a.title : x.title).slice(0, 48) || 'Short ' + (i + 1); say('Building short ' + (i + 1) + ' of ' + picks.length + '…');
        const p = M.newProject(name, '9:16'); p.assets[c.assetId] = JSON.parse(JSON.stringify(asset));
        const lim = asset.dur || c.in + c.dur * c.speed, from = clamp(x.start, 0, Math.max(0, lim - 1)), to = Math.min(x.end, lim), clip = M.baseClip({ type: 'video', assetId: c.assetId, start: 0, dur: to - from, in: from, fit: 'fill' });
        if (off) { clip.tf.x = off.x; clip.tf.y = off.y; } M.addClip(p, clip, { at: 0 });
        if (st.caps) { const inside = wordsOf(c).filter((w) => w.start >= from - 0.05 && w.end <= to + 0.05); C.place(clip, C.group(inside), st.style).forEach((cc) => M.addClip(p, cc)); }
        p.updated = Date.now(); await Store.putProject(p); made.push({ p });
      }
      ST.made = made; toast(word(made.length, 'short') + ' ready. Open one to polish it, then export.');
    });
  }

  /* ---------- 2. Rough cut ---------- */
  function cutView(body, c) {
    back(body); if (!c) return needClip(body); const no = useNo(c) || (!T.canCut(S.p, c.id) ? 'Rough cut works on video on the main track, and the track must be unlocked.' : ''); if (no) return body.append(note(no));
    let st = ST.cut; if (!st || st.clipId !== c.id) st = ST.cut = { clipId: c.id, res: null, o: { retakes: true, silences: true, fillers: true, maxPause: 0.9 }, applied: null };
    const words = wordsOf(c);
    body.append(lead('Review first. Nothing changes until you tap Apply, and Undo brings it all back.'));
    if (ST.note) body.append(note(ST.note, 'ok'));
    if (!words.length) return pending(body, c, 'Genesis needs the words to find retakes and ums.', () => run('Listening…', async (say, stopped) => { await listen(c, say, stopped); }));
    const analyse = () => { st.res = L.roughCut(words, st.o); st.groups = st.res.groups; redraw(); };
    body.append(sect('What to clean up'), h('div', { class: 'chips' }, chip('Retakes', st.o.retakes, () => { st.o.retakes = !st.o.retakes; st.res = null; redraw(); }, { 'data-opt': 'retakes' }), chip('Dead air', st.o.silences, () => { st.o.silences = !st.o.silences; st.res = null; redraw(); }, { 'data-opt': 'silences' }), chip('Ums and uhs', st.o.fillers, () => { st.o.fillers = !st.o.fillers; st.res = null; redraw(); }, { 'data-opt': 'fillers' })));
    if (st.o.silences) body.append(h('div', { class: 'chips' }, [[0.6, 'Pauses over 0.6s'], [0.9, 'Over 0.9s'], [1.5, 'Over 1.5s']].map(([v, n]) => chip(n, st.o.maxPause === v, () => { st.o.maxPause = v; st.res = null; redraw(); }, { 'data-pause': v }))));
    if (!st.res) return body.append(h('button', { class: 'btn key big', type: 'button', 'data-act': 'cut-analyse', onclick: analyse }, 'Review what would change'));
    const res = st.res, ranges = L.rangesFor(words, res.groups, st.o), saved = ranges.reduce((n, r) => n + (r.b - r.a), 0);
    body.append(h('div', { class: 'gx-sum' }, h('b', null, saved >= 0.5 ? 'Saves about ' + saved.toFixed(1) + ' seconds' : 'Nothing to cut'), h('span', null, [res.stats.retakesCut ? word(res.stats.retakesCut, 'weaker take') : '', res.stats.fillerCount && st.o.fillers ? word(res.stats.fillerCount, 'um') : '', res.stats.silenceSec > 0.3 ? res.stats.silenceSec.toFixed(1) + 's of dead air' : ''].filter(Boolean).join(' · ') || 'This video is already tight.')));
    if (res.groups.length) {
      body.append(sect('Retakes', 'Tap the take you want to keep.'));
      res.groups.forEach((g) => body.append(h('div', { class: 'gx-group', 'data-group': g.id }, h('p', { class: 'gx-why' }, (g.byAI ? 'AI chose: ' : 'Kept: ') + g.reason + (g.ambiguous ? ' · close call' : '')),
        g.takes.map((t, i) => h('button', { class: 'gx-take' + (i === g.pick ? ' keep' : ''), type: 'button', 'aria-pressed': i === g.pick ? 'true' : 'false', 'data-take': i, onclick: () => { g.pick = i; g.ambiguous = false; g.byAI = false; g.reason = 'your choice'; redraw(); } }, h('span', { class: 'gx-tt' }, (i === g.pick ? 'Keep' : 'Cut') + ' · ' + fmt(t.start)), h('span', null, t.text.slice(0, 110)))))));
      const close = res.groups.filter((g) => g.ambiguous).length;
      body.append(h('button', { class: 'btn', type: 'button', 'data-act': 'cut-ai', disabled: !close || !aiReady() ? true : null, onclick: async () => {
        const r = await ask('roughcut-judge', L.judgePrompt(res.groups), 'the wording of ' + word(close, 'repeated line') + ' from your video'); if (!r) return; const n = L.applyJudge(res.groups, r.json); toast(n ? 'AI settled ' + word(n, 'close call') + '. Check them below.' : 'AI could not decide. Your on-device picks stay.'); redraw(); } }, close ? 'Ask AI about ' + word(close, 'close call') : 'No close calls'));
      if (!aiReady() && ST.ai && close) body.append(note(reasonText(ST.ai.reason), 'small'));
    }
    body.append(h('button', { class: 'btn key big', type: 'button', 'data-act': 'cut-apply', disabled: ranges.length ? null : true, onclick: () => applyCut(c, ranges, saved) }, ranges.length ? 'Apply ' + word(ranges.length, 'cut') : 'Nothing to apply'));
  }
  function applyCut(c, ranges, saved) {
    const clipId = c.id; let n = 0;
    U.edit(() => {
      const had = S.p.tracks.some((t) => t.clips.some((x) => x.cap === clipId)), before = new Set(); S.p.tracks.forEach((t) => t.clips.forEach((x) => before.add(x.id)));
      n = M.cutRanges(S.p, clipId, ranges);
      if (n && had) { const pieces = []; S.p.tracks.forEach((t) => { if (t.kind === 'main') t.clips.forEach((x) => { if (x.id === clipId || !before.has(x.id)) pieces.push(x.id); }); }); S.p.tracks.forEach((t) => { t.clips = t.clips.filter((x) => x.cap !== clipId); }); T.recaption(S.p, pieces, S.cap && S.cap.style); }
      S.sel = null;
    });
    ST.cut = null; ST.note = n ? 'Cut ' + word(n, 'section') + ', about ' + saved.toFixed(1) + ' seconds. Undo brings it back.' : 'Nothing was cut.'; U.renderSheet();
  }

  /* ---------- 3. Post copy ---------- */
  function postView(body, c) {
    back(body); const P = ST.post, plat = L.platformOf(P.platform); body.append(lead('Written from what is said in the video.'));
    if (!c) return needClip(body); const words = wordsOf(c);
    if (!words.length) return pending(body, c, 'Genesis needs the words to write about the video.', () => run('Listening…', async (say, stopped) => { await listen(c, say, stopped); }));
    body.append(h('div', { class: 'chips' }, L.PLATFORMS.map((p) => chip(p.name, P.platform === p.id, () => { P.platform = p.id; P.result = null; redraw(); }, { 'data-platform': p.id }))), h('div', { class: 'chips' }, L.TONES.map((t) => chip(t[1], P.tone === t[0], () => { P.tone = t[0]; redraw(); }, { 'data-tone': t[0] }))));
    const nt = h('input', { class: 'txt', type: 'text', maxlength: 300, placeholder: 'Anything to mention? (optional)', 'aria-label': 'Note for the writer', value: P.note, oninput: (e) => { P.note = e.target.value; } });
    body.append(nt, h('div', { class: 'gx-row' },
      h('button', { class: 'btn key', type: 'button', 'data-act': 'post-ai', disabled: aiReady() ? null : true, onclick: async () => { const r = await ask('post-writer', L.postPrompt({ platform: P.platform, tone: P.tone, text: L.transcriptText(words), note: P.note }), textLine(words)); if (!r) return; const post = L.parsePostReply(r.json, P.platform); if (!post) { toast('AI did not give a usable post. Try again.'); return; } P.result = post; P.pick = 0; P.draft = false; P.text = null; redraw(); } }, 'Write with AI'),
      h('button', { class: 'btn', type: 'button', 'data-act': 'post-draft', onclick: () => { const d = L.postFallback(words, P.platform); if (!d) { toast('There are not enough words for a draft.'); return; } P.result = d; P.pick = 0; P.draft = true; P.text = null; redraw(); } }, 'Quick draft')));
    if (!aiReady() && ST.ai) body.append(note(reasonText(ST.ai.reason) + ' A quick draft from your own words still works.', 'small')); else body.append(note('Write with AI sends ' + textLine(words) + '. Nothing else.', 'small'));
    if (!P.result) return;
    const out = L.composePost(P.result, P.pick, P.platform), value = P.text != null ? P.text : out.text;
    body.append(sect(P.draft ? 'Draft from your own words' : 'Written by AI', P.draft ? 'Plain and honest. Edit it, or use Write with AI for a stronger version.' : 'Check it reads like you before you post.'));
    if (P.result.titles.length > 1 || plat.title) body.append(h('div', { class: 'gx-opts' }, P.result.titles.map((t, i) => h('button', { class: 'gx-opt' + (i === P.pick ? ' on' : ''), type: 'button', 'data-title': i, 'aria-pressed': i === P.pick ? 'true' : 'false', onclick: () => { P.pick = i; P.text = null; redraw(); } }, t))));
    if (plat.title) body.append(h('label', { class: 'gx-lab' }, 'Title', h('input', { class: 'txt', type: 'text', value: out.title, 'aria-label': 'Title', readonly: true })), note(out.title.length + ' of ' + plat.titleLimit + ' characters', 'small'));
    const ta = h('textarea', { class: 'txt area', rows: 9, 'aria-label': plat.title ? 'Description' : 'Post', 'data-post': '1', oninput: (e) => { P.text = e.target.value; cnt.textContent = e.target.value.length + ' of ' + plat.limit + ' characters'; cnt.classList.toggle('over', e.target.value.length > plat.limit); } }); ta.value = value;
    const cnt = h('p', { class: 'gx-note small' + (value.length > plat.limit ? ' over' : '') }, value.length + ' of ' + plat.limit + ' characters');
    body.append(ta, cnt, h('div', { class: 'gx-row' }, h('button', { class: 'btn key', type: 'button', 'data-act': 'post-copy', onclick: () => copyText((plat.title ? out.title + '\n\n' : '') + ta.value).then(() => toast('Copied'), (e) => toast(e.message)) }, 'Copy'), h('button', { class: 'btn', type: 'button', onclick: () => { P.text = null; redraw(); } }, 'Reset')));
  }

  /* ---------- backdrops (shared by Backdrops and Thumbnails) ---------- */
  const lumOf = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
  function paint(cv, w, hh, recipe, colors, seed) { cv.width = w; cv.height = hh; L.drawBackdrop(cv.getContext('2d'), w, hh, recipe, { colors, seed }); return cv; }
  const thumbCache = {};
  function swatch(r) { const k = r.id; if (!thumbCache[k]) thumbCache[k] = paint(document.createElement('canvas'), 160, 90, r, null, 5).toDataURL('image/jpeg', 0.7); return thumbCache[k]; }
  function recipeGrid(get, set) {
    return h('div', { class: 'gx-recipes', role: 'group', 'aria-label': 'Backdrop' }, L.RECIPES.map((r) => h('button', { class: 'gx-rcp' + (get() === r.id ? ' on' : ''), type: 'button', 'data-recipe': r.id, 'aria-pressed': get() === r.id ? 'true' : 'false', onclick: () => set(r.id) }, h('img', { src: swatch(r), alt: '', width: 160, height: 90 }), h('span', null, r.name))));
  }
  function colourRow(get, set) {
    const cols = get() || L.recipeOf(ST.__rid).colors;
    return h('div', { class: 'gx-cols' }, ['Dark', 'Middle', 'Accent'].map((n, i) => { const inp = h('input', { type: 'color', 'aria-label': n + ' colour', value: cols[i] || '#000000', onchange: (e) => { const base = get() || L.recipeOf(ST.__rid).colors.slice(); base[i] = e.target.value; set(base); } }); return h('label', { class: 'gx-col' }, inp, h('span', null, n)); }), h('button', { class: 'chip', type: 'button', onclick: () => set(null) }, 'Reset colours'));
  }
  function backdropView(body) {
    back(body); const B = ST.back; ST.__rid = B.recipe; body.append(lead('Designed on your device. Save one, use it in a thumbnail, or add it to your project.'));
    const desc = h('input', { class: 'txt', type: 'text', maxlength: 200, placeholder: 'Describe the mood: calm, gold and cream', 'aria-label': 'Describe the backdrop', value: B.desc, oninput: (e) => { B.desc = e.target.value; } });
    body.append(desc, h('div', { class: 'gx-row' }, h('button', { class: 'btn key', type: 'button', 'data-act': 'bd-ai', disabled: aiReady() ? null : true, onclick: async () => { if (!B.desc.trim()) { toast('Describe the mood first.'); return; } const r = await ask('backdrop-prompt', L.backdropPrompt(B.desc), 'your short description'); if (!r) return; const p = L.parseBackdropReply(r.json); if (!p) { toast('AI did not give a usable choice. Pick one below.'); return; } B.recipe = p.recipe; B.colors = p.colors; B.why = p.why; redraw(); } }, 'Choose with AI'),
      h('button', { class: 'btn', type: 'button', onclick: () => { B.seed = 1 + Math.floor(Math.random() * 9999); redraw(); } }, 'Vary')));
    if (!aiReady() && ST.ai) body.append(note(reasonText(ST.ai.reason) + ' Pick a backdrop below.', 'small')); else if (B.why) body.append(note('AI: ' + B.why, 'small'));
    body.append(recipeGrid(() => B.recipe, (id) => { B.recipe = id; B.colors = null; B.why = ''; redraw(); }), colourRow(() => B.colors, (c) => { B.colors = c; redraw(); }));
    body.append(h('div', { class: 'chips' }, Object.keys(SIZES).map((k) => chip(SIZES[k].n + ' ' + k, B.ratio === k, () => { B.ratio = k; redraw(); }, { 'data-ratio': k }))));
    const sz = SIZES[B.ratio], cv = paint(h('canvas', { class: 'gx-prev', 'aria-label': 'Backdrop preview' }), sz.w, sz.h, B.recipe, B.colors, B.seed); body.append(cv);
    const blob = () => new Promise((ok) => cv.toBlob(ok, 'image/png'));
    body.append(h('div', { class: 'gx-row' }, h('button', { class: 'btn key', type: 'button', 'data-act': 'bd-save', onclick: async () => saveBlob(await blob(), 'Genesis backdrop.png') }, 'Save picture'), h('button', { class: 'btn', type: 'button', 'data-act': 'bd-add', disabled: S.p ? null : true, onclick: async () => { await U.importBlobs([{ blob: await blob(), name: 'Backdrop.png' }], { at: S.eng.t }); } }, 'Add to project'), h('button', { class: 'btn', type: 'button', onclick: async () => { await shareBlob(await blob(), 'Genesis backdrop.png'); } }, 'Share')));
  }

  /* ---------- 4. Thumbnails ---------- */
  async function withVideo(c, fn) {
    const url = URL.createObjectURL(await blobOf(c)), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
    try { await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('Could not read the video.')); v.src = url; }); return await fn(v); } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  }
  const seek = (v, t) => new Promise((ok) => { if (Math.abs(v.currentTime - t) < 0.001) { ok(); return; } v.onseeked = ok; v.currentTime = t; setTimeout(ok, 1500); });
  function statsOf(cv) {
    const w = cv.width, hh = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, hh).data, n = w * hh, lum = new Float32Array(n); let sum = 0, sat = 0;
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const r = d[i], g = d[i + 1], b = d[i + 2], y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; lum[j] = y; sum += y; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); sat += mx ? (mx - mn) / mx : 0; }
    const mean = sum / n; let vr = 0; for (let j = 0; j < n; j++) { const q = lum[j] - mean; vr += q * q; }
    let lap = 0, lc = 0; for (let y = 1; y < hh - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x, l = lum[k - 1] + lum[k + 1] + lum[k - w] + lum[k + w] - 4 * lum[k]; lap += l * l; lc++; }
    return { bright: mean, contrast: Math.sqrt(vr / n), sat: sat / n, sharp: clamp(Math.log(1 + (lap / lc) * 65025) / Math.log(401), 0, 1) };
  }
  async function findFaceIn(cv) {
    if (!root.FaceDetector) return undefined;
    try { const fd = new root.FaceDetector({ fastMode: true, maxDetectedFaces: 3 }), f = (await fd.detect(cv))[0]; if (!f) return null; const b = f.boundingBox; return { x: (b.x + b.width / 2) / cv.width, y: (b.y + b.height / 2) / cv.height, w: b.width / cv.width, h: b.height / cv.height }; } catch (_) { return undefined; }
  }
  async function sampleFrames(c, say, stopped) {
    return withVideo(c, async (v) => {
      const span = c.dur * c.speed, lo = c.in + span * 0.04, hi = c.in + span * 0.96, N = Math.min(24, Math.max(8, Math.round(span / 3))), frames = [], cv = document.createElement('canvas'), k = 320 / Math.max(v.videoWidth, 1);
      cv.width = 320; cv.height = Math.max(2, Math.round(v.videoHeight * k)); const x = cv.getContext('2d', { willReadFrequently: true });
      for (let i = 0; i < N; i++) {
        if (stopped()) throw Object.assign(new Error('Cancelled'), { cancelled: true }); say('Looking at frame ' + (i + 1) + ' of ' + N + '…');
        const t = clamp(lo + ((hi - lo) * i) / Math.max(1, N - 1), 0, Math.max(0, v.duration - 0.05)); await seek(v, t); x.drawImage(v, 0, 0, cv.width, cv.height);
        const s = statsOf(cv); s.face = await findFaceIn(cv); frames.push({ t, score: L.frameScore(s), face: s.face, thumb: cv.toDataURL('image/jpeg', 0.72) });
      }
      return L.pickFrames(frames, 6, Math.max(1, span / 14));
    });
  }
  async function grabFrame(c, t) {
    return withVideo(c, async (v) => { await seek(v, t); const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), cv = document.createElement('canvas'); cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k); cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); return cv; });
  }
  /* Take the person out of the frame with the cutout engine, on a short window so it stays quick. The result lives only in this panel. */
  async function cutPerson(c, t, frame, say, stopped) {
    const E = root.EdCutout; if (!E) throw new Error('The cutout engine is not part of this build.'); const id = 'thumb:' + c.assetId, ac = new AbortController(); const tick = setInterval(() => { if (stopped()) ac.abort(); }, 200);
    try {
      await E.run({ assetId: id, url: S.eng.assets[c.assetId].url, from: Math.max(0, t - 0.25), to: t + 0.45, step: 0.1, maxSide: 384, signal: ac.signal, onProgress: (p) => say('Cutting you out… ' + Math.round(p * 100) + '%') });
      const m = E.matteAt(id, t, 0.5); if (!m) throw new Error('No cutout was made for that frame.');
      const pc = document.createElement('canvas'); pc.width = frame.width; pc.height = frame.height; const x = pc.getContext('2d'); x.drawImage(frame, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(E.matteCanvas(m), 0, 0, pc.width, pc.height);
      const d = x.getImageData(0, 0, pc.width, pc.height).data; let x0 = pc.width, x1 = 0, y0 = pc.height, y1 = 0, cnt = 0;
      for (let y = 0; y < pc.height; y += 2) for (let xx = 0; xx < pc.width; xx += 2) if (d[(y * pc.width + xx) * 4 + 3] > 128) { cnt++; if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (cnt < 200) throw new Error('Nobody was found in that frame. Pick another frame.');
      return { cv: pc, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, cx: (x0 + x1) / 2 / pc.width };
    } finally { clearInterval(tick); E.drop(id); }
  }
  function roundRect(x, px, py, w, hh, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + hh, r); x.arcTo(px + w, py + hh, px, py + hh, r); x.arcTo(px, py + hh, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
  function drawHeadline(x, box, text, dark) {
    const words = String(text || '').trim().toUpperCase().split(/\s+/).filter(Boolean); if (!words.length) return;
    const font = (s) => '900 ' + s + 'px Impact, Haettenschweiler, "Arial Black", "Helvetica Neue", sans-serif', best = { s: 0, lines: [words.join(' ')] };
    const splits = (arr, n) => (n === 1 ? [[arr]] : arr.length < n ? [] : [].concat.apply([], arr.slice(1, arr.length - n + 2).map((_, i) => splits(arr.slice(i + 1), n - 1).map((rest) => [arr.slice(0, i + 1)].concat(rest)))));
    for (let n = 1; n <= Math.min(3, words.length); n++) splits(words, n).forEach((sp) => { x.font = font(100); const lines = sp.map((l) => l.join(' ')), wMax = Math.max.apply(null, lines.map((l) => x.measureText(l).width)), s = Math.min((box.w / wMax) * 100, (box.h / (n * 1.04)) * 0.98, box.w * 0.3); if (s > best.s) { best.s = s; best.lines = lines; } });
    const s = best.s, lh = s * 1.04, total = lh * best.lines.length; x.save(); x.font = font(s); x.textBaseline = 'middle'; x.textAlign = 'left'; x.lineJoin = 'round'; x.lineWidth = s * 0.16; x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = s * 0.12; x.shadowOffsetY = s * 0.05;
    best.lines.forEach((l, i) => { const y = box.y + (box.h - total) / 2 + lh * (i + 0.5); x.strokeStyle = dark ? '#000' : '#fff'; x.strokeText(l, box.x, y); x.shadowColor = 'transparent'; x.fillStyle = i === best.lines.length - 1 && best.lines.length > 1 ? GOLD : dark ? '#fff' : '#111'; x.fillText(l, box.x, y); x.shadowColor = 'rgba(0,0,0,0.45)'; });
    x.restore();
  }
  function compose(T) {
    const sz = SIZES[T.ratio], w = sz.w, hh = sz.h, cv = T.cv || (T.cv = h('canvas', { class: 'gx-prev', 'aria-label': 'Thumbnail preview' })), x = (cv.width = w, cv.height = hh, cv.getContext('2d'));
    const r = L.recipeOf(T.recipe), cols = T.colors || r.colors, dark = lumOf(cols[0]) < 0.55; L.drawBackdrop(x, w, hh, r, { colors: cols, seed: T.seed });
    const lay = L.thumbLayout(w, hh, T.person ? { x: T.person.cx } : T.face || null), land = w >= hh;
    if (T.frame) {
      if (T.cutOn && T.person) {
        const p = T.person, bw = p.box.w, bh = p.box.h, s = Math.min((hh * lay.subject.scale) / bh, (w * (land ? 0.62 : 1.1)) / bw), dw = bw * s, dh = bh * s, cx = land ? (lay.subject.align === 'right' ? w * 0.7 : w * 0.3) : w / 2, dx = cx - dw / 2, dy = hh - dh + hh * 0.01;
        x.save(); x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = w * 0.025; x.shadowOffsetY = w * 0.006; x.drawImage(p.cv, p.box.x, p.box.y, bw, bh, dx, dy, dw, dh); x.restore();
      } else {
        const fw = T.frame.width, fh = T.frame.height; let cw = land ? w * 0.52 : w * 0.9, ch = cw * fh / fw; if (ch > hh * (land ? 0.82 : 0.56)) { ch = hh * (land ? 0.82 : 0.56); cw = ch * fw / fh; }
        const cx = land ? (lay.side === 'right' ? lay.pad + cw / 2 + w * 0.02 : w - lay.pad - cw / 2 - w * 0.02) : w / 2, px = cx - cw / 2, py = land ? (hh - ch) / 2 : hh - ch - lay.pad, rad = w * 0.018;
        x.save(); x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = w * 0.03; x.shadowOffsetY = w * 0.01; roundRect(x, px, py, cw, ch, rad); x.fillStyle = '#000'; x.fill(); x.restore();
        x.save(); roundRect(x, px, py, cw, ch, rad); x.clip(); x.drawImage(T.frame, px, py, cw, ch); x.restore(); x.save(); roundRect(x, px, py, cw, ch, rad); x.lineWidth = Math.max(4, w * 0.005); x.strokeStyle = GOLD; x.stroke(); x.restore();
      }
    }
    drawHeadline(x, lay.text, T.headline, dark); return cv;
  }
  async function jpegUnder(cv, max) { for (const q of [0.92, 0.85, 0.78, 0.7, 0.6, 0.5]) { const b = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', q)); if (b && b.size <= max) return b; } return new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.4)); }
  function thumbView(body, c) {
    back(body); if (!c) return needClip(body); const no = useNo(c); if (no) return body.append(note(no));
    let T = ST.thumb; if (!T || T.clipId !== c.id) T = ST.thumb = { clipId: c.id, frames: null, pick: null, frame: null, person: null, cutOn: false, headline: '', heads: [], recipe: 'gold-studio', colors: null, seed: 7, ratio: '16:9', cv: null };
    body.append(lead('Finds your sharpest, best lit frames. Then add a headline and a backdrop.'));
    if (!T.frames) { body.append(h('button', { class: 'btn key big', type: 'button', 'data-act': 'thumb-find', onclick: () => run('Looking at your frames…', async (say, stopped) => { T.frames = await sampleFrames(c, say, stopped); if (!T.frames.length) toast('No usable frames were found.'); else await choose(c, T, T.frames[0], say, stopped); }) }, 'Find the best frames'), note('This happens on your device. Nothing is uploaded.', 'small')); return; }
    body.append(h('div', { class: 'gx-frames' }, T.frames.map((f, i) => h('button', { class: 'gx-frame' + (T.pick === f ? ' on' : ''), type: 'button', 'data-frame': i, 'aria-pressed': T.pick === f ? 'true' : 'false', 'aria-label': 'Frame at ' + fmt(f.t - c.in) + '', onclick: () => run('Preparing the frame…', async (say, stopped) => { await choose(c, T, f, say, stopped); }) }, h('img', { src: f.thumb, alt: '' }), (i === 0 ? h('span', null, 'Best') : null)))), h('button', { class: 'chip', type: 'button', onclick: () => { T.frames = null; T.pick = null; T.frame = null; T.person = null; redraw(); } }, 'Look again'));
    if (!T.frame) return;
    body.append(sect('Headline', 'Two to four words. It stays clear of your face.'));
    const inp = h('input', { class: 'txt', type: 'text', maxlength: 40, value: T.headline, 'aria-label': 'Headline', 'data-headline': '1', oninput: (e) => { T.headline = e.target.value; clearTimeout(T.tm); T.tm = setTimeout(() => { compose(T); }, 120); } });
    body.append(inp, h('div', { class: 'chips' }, T.heads.map((t) => chip(t, T.headline === t, () => { T.headline = t; redraw(); }, { 'data-head': t })), h('button', { class: 'chip', type: 'button', 'data-act': 'head-ai', disabled: aiReady() ? null : true, onclick: async () => { const words = wordsOf(c); if (!words.length) { toast('Listen to the video first (see Shorts or Post copy).'); return; } const r = await ask('headline', L.headlinePrompt(L.transcriptText(words, 3600)), textLine(words)); if (!r) return; const hs = L.parseHeadlines(r.json); if (!hs) { toast('AI did not give usable headlines.'); return; } T.heads = hs.concat(T.heads.filter((x) => !hs.includes(x))).slice(0, 7); T.headline = hs[0]; redraw(); } }, 'Suggest with AI')));
    if (!aiReady() && ST.ai) body.append(note(reasonText(ST.ai.reason) + ' The headlines above come from your own words.', 'small'));
    body.append(sect('Backdrop'), recipeGrid(() => T.recipe, (id) => { T.recipe = id; T.colors = null; redraw(); }), h('div', { class: 'chips' }, Object.keys(SIZES).map((k) => chip(SIZES[k].n + ' ' + k, T.ratio === k, () => { T.ratio = k; redraw(); }, { 'data-ratio': k }))));
    ST.__rid = T.recipe; body.append(colourRow(() => T.colors, (cc) => { T.colors = cc; redraw(); }));
    body.append(h('div', { class: 'chips' }, chip('Cut me out', T.cutOn, async () => { if (T.cutOn) { T.cutOn = false; redraw(); return; } if (!T.person) { await run('Getting ready to cut you out…', async (say, stopped) => { T.person = await cutPerson(c, T.pick.t, T.frame, say, stopped); }); } if (T.person) T.cutOn = true; redraw(); }, { 'data-act': 'cut-out' })), note(T.cutOn ? 'You are cut out of the frame. It looks best when your background is not busy.' : 'Cut me out places you over the backdrop. It takes a few seconds and runs on your device.', 'small'));
    const cv = compose(T); body.append(cv);
    const blob = () => jpegUnder(cv, 2000000);
    body.append(h('div', { class: 'gx-row' }, h('button', { class: 'btn key', type: 'button', 'data-act': 'thumb-save', onclick: async () => saveBlob(await blob(), 'Genesis thumbnail.jpg') }, 'Save thumbnail'), h('button', { class: 'btn', type: 'button', onclick: async () => { await shareBlob(await blob(), 'Genesis thumbnail.jpg'); } }, 'Share')));
  }
  async function choose(c, T, f, say, stopped) {
    say('Preparing the frame…'); T.pick = f; T.frame = await grabFrame(c, f.t); T.face = f.face || null; T.person = null; T.cutOn = false;
    if (!T.heads.length) { const w = wordsOf(c); T.heads = w.length ? L.headlineFallback(w) : []; if (!T.headline) T.headline = T.heads[0] || 'WATCH THIS'; }
    redraw();
  }

  /* ---------- registration ---------- */
  U.PANELS.genai = {
    title: () => TITLES[ST.view] || 'Rejuvini AI', keep: true,
    build(body) {
      const c = target(); body.classList.add('gx'); if (ST.view !== 'hub' && !TITLES[ST.view]) ST.view = 'hub';
      if (ST.busy) { busyCard(body); return; }
      ({ hub, shorts: shortsView, cut: cutView, post: postView, thumb: thumbView, backdrop: backdropView }[ST.view] || hub)(body, c);
    }
  };
  const ROOT = U.kit && U.kit.ROOT; if (ROOT && !ROOT.some((r) => r[0] === 'genai')) { const i = ROOT.findIndex((r) => r[0] === 'captions'); ROOT.splice(i < 0 ? ROOT.length : i + 1, 0, ['genai', 'Rejuvini AI', 'sparkles']); }
  U.hooks.clipActions.push((c, out) => { if (c.type === 'video' && !out.some((o) => o[0] === 'genai')) { const i = out.findIndex((o) => o[0] === 'smart'); out.splice(i < 0 ? out.length : i + 1, 0, ['genai', 'Rejuvini AI', 'sparkles']); } });
  root.EdCreate = { ST, run, listen, target, compose, ask, consent, aiState, reasonText, applyCut, makeShorts, statsOf, drawHeadline };
})(window);
