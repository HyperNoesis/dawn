/* Step 3.12, the engine client and the controls (logic: s47-tts-logic.js, engine: tts-worker.js).
   F386 text to speech, F388 voice list with preview, F389 speed and pitch, F391 all captions to speech.
   Voices run on this device (Kokoro-82M). The audio lands on the timeline as ordinary audio clips, so trim, volume, mix and export all work on it. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdTTSLogic, X = () => root.EdLangVoices || null;
  if (!U || !L || !U.PANELS) return;
  const { S, M, h, edit, toast, PANELS } = U, sect = U.ui.sect;
  const READY = 'genesis.tts.ready', READY_L = 'genesis.tts.ready.', PREF = 'genesis.tts', PREVIEW = 'genesis.tts.preview';
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* not saved */ } };

  /* ---------- state the person keeps between sessions ---------- */
  const st = { voice: L.DEFAULT_VOICE, speed: 1, pitch: 0, fit: true, replace: true, text: '', accent: 'all', gender: 'all', lang: 'all', preview: false, busy: false, cancel: false, msg: '' };
  /* English voices (Kokoro) plus the other-language voices (Piper) that are offered: cleared ones, or all of them in preview */
  const pool = () => L.VOICES.concat(X() ? X().offered(st.preview) : []);
  const voiceOf = (id) => pool().find((v) => v.id === id) || null;
  try { const p = JSON.parse(lsGet(PREF) || '{}'); if (voiceOf(p.voice)) st.voice = p.voice; st.speed = L.clampSpeed(p.speed || 1); st.pitch = L.clampPitch(p.pitch || 0); if (p.fit === false) st.fit = false; } catch (_) { /* defaults */ }
  const save = () => lsSet(PREF, JSON.stringify({ voice: st.voice, speed: st.speed, pitch: st.pitch, fit: st.fit }));

  /* ---------- the engine ---------- */
  const E = { worker: null, lworker: null, pending: new Map(), n: 0, custom: null, cache: new Map() };
  /* two engines: Kokoro (English) in tts-worker.js and Piper (other languages) in tts-lang-worker.js */
  function call(msg, onProgress, lang) {
    const key = lang ? 'lworker' : 'worker';
    if (!E[key]) {
      const w = E[key] = new root.Worker(lang ? 'js/ed/tts-lang-worker.js' : 'js/ed/tts-worker.js');
      w.onmessage = (ev) => { const d = ev.data, p = E.pending.get(d.id); if (!p) return; if (d.progress) { if (p.on) p.on(d.progress); return; } E.pending.delete(d.id); if (d.error) p.rej(new Error(d.error)); else p.res(d); };
      w.onerror = (ev) => { const m = (ev && ev.message) || 'The voice engine stopped'; E.pending.forEach((p) => p.rej(new Error(m))); E.pending.clear(); try { w.terminate(); } catch (_) { /* gone */ } E[key] = null; };
    }
    return new Promise((res, rej) => { const id = ++E.n; E.pending.set(id, { res, rej, on: onProgress }); E[key].postMessage(Object.assign({ id }, msg)); });
  }
  const isLang = (id) => !!X() && X().isPiper(id);
  const ready = (id) => !!E.custom || (isLang(id) ? lsGet(READY_L + id) === '1' : lsGet(READY) === '1');
  /* first use asks before a large download; Low data mode asks too. Each other-language voice is its own download. */
  async function allow(what, id) {
    if (ready(id)) return;
    const D = !isLang(id) && root.caches && root.GenesisDownloads;
    if (D && await D.has('voices')) return;   // already downloaded from Downloads: nothing to ask
    const mb = isLang(id) ? X().DOWNLOAD_MB : 115;
    if (!(await U.confirmBox('Download the voice?', 'This voice downloads once (about ' + mb + ' MB) and then works without a connection. ' + what, 'Download'))) throw new Error('cancelled');
    if (root.EdNet) await root.EdNet.gate('The voice', 'about ' + mb + ' MB');
  }
  /* The English voices come through Downloads (progress, Pause, Continue). -> true once they are on the phone. */
  async function fetchVoices(onProgress) {
    const D = root.caches && root.GenesisDownloads; if (!D) return false;
    if (!(await D.has('voices'))) await D.ensure('voices', { onProgress: (s) => { if (onProgress && s.status !== 'done') onProgress(s.status === 'downloading' ? { stage: 'download', pct: s.pct / 100, text: 'Downloading the voices (once)' } : { stage: 'engine', pct: s.pct / 100, text: 'Voices: ' + s.line }); } });
    return D.has('voices');
  }
  /* -> { samples: Float32Array, rate } */
  async function synth(text, voice, speed, onProgress) {
    const key = voice + '|' + speed + '|' + text, hit = E.cache.get(key); if (hit) return hit;
    const r = E.custom ? await E.custom({ text, voice, speed, onProgress }) : await (async () => { const lg = isLang(voice), stored = !lg && await fetchVoices(onProgress), d = await call({ op: 'speak', text, voice, speed, stored }, onProgress, lg); lsSet(lg ? READY_L + voice : READY, '1'); return { samples: d.audio, rate: d.rate }; })();
    E.cache.set(key, r); if (E.cache.size > 24) E.cache.delete(E.cache.keys().next().value);
    return r;
  }
  const spoken = (r) => r.samples.length / r.rate;

  /* ---------- preview (not added to the video) ---------- */
  let ac = null, playing = null;
  function stopPreview() { if (playing) { try { playing.stop(); } catch (_) { /* ended */ } playing = null; } }
  async function play(r) {
    stopPreview(); ac = ac || new (root.AudioContext || root.webkitAudioContext)(); if (ac.state === 'suspended') { try { await ac.resume(); } catch (_) { /* needs a tap */ } }
    const b = ac.createBuffer(1, r.samples.length, r.rate); b.copyToChannel(r.samples, 0);
    const s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.onended = () => { if (playing === s) playing = null; }; s.start(); playing = s;
  }

  /* ---------- putting speech on the timeline ---------- */
  const wavBlob = (r) => new Blob([L.wavBytes(r.samples, r.rate)], { type: 'audio/wav' });
  /* items: [{ r, start, speed, name, capId }]. One undo step for all of them. */
  async function place(items) {
    const staged = [];
    for (const it of items) {
      const blob = wavBlob(it.r), info = await U.Store.probe(blob, it.name + '.wav'), id = M.uid('a');
      await U.Store.putMedia(id, blob, { name: it.name + '.wav' }); S.blobs[id] = blob; staged.push({ it, id, info, dur: spoken(it.r) });
    }
    edit(() => {
      if (st.replaceIds) { st.replaceIds.forEach((cid) => M.removeClip(S.p, cid)); st.replaceIds = null; }
      staged.forEach(({ it, id, info, dur }) => {
        S.eng.addAsset(id, { url: info.url, kind: 'audio', dur });
        S.p.assets[id] = { id, kind: 'audio', name: it.name, dur };
        const sp = it.speed || 1, c = M.baseClip({ type: 'audio', assetId: id, start: it.start, dur: dur / sp, in: 0, speed: sp, keepPitch: true });
        if (st.pitch) c.pitch = st.pitch; c.tts = { v: st.voice, cap: it.capId || null };
        M.addClip(S.p, c);
      });
    });
    return staged.length;
  }
  const label = (t) => 'Voice: ' + t.replace(/\s+/g, ' ').slice(0, 24);

  async function addText(text, at, msg, btns) {
    text = String(text || '').trim(); if (!L.splitText(text).length) { msg.textContent = 'Type some words first.'; return; }
    if (st.busy) return; st.busy = true; btns.forEach((b) => { b.disabled = true; });
    try {
      await allow('', st.voice); const r = await synth(text, st.voice, st.speed, (p) => { msg.textContent = p.text + (p.stage === 'download' ? ' ' + Math.round(p.pct * 100) + '%' : ''); });
      await place([{ r, start: at, speed: 1, name: label(text) }]);
      msg.textContent = 'Added ' + spoken(r).toFixed(1) + ' seconds of speech at ' + at.toFixed(1) + 's. Select it to change volume or trim.'; if (S.tool === 'speech') U.renderSheet();
    } catch (e) { msg.textContent = e.message === 'cancelled' ? 'Nothing was downloaded.' : 'Could not make the speech: ' + (e && e.message ? e.message : e); } finally { st.busy = false; btns.forEach((b) => { b.disabled = false; }); }
  }

  /* F391 */
  const O = () => root.EdCaptionOps, CL = () => root.EdCaptionLogic;
  const capList = () => (O() ? O().list(S.p).map((x) => x.c) : []);
  async function speakCaptions(msg, btns) {
    const caps = capList(); if (!caps.length) { msg.textContent = 'Make captions first.'; return; }
    const plan = L.planCaptions(caps.map((c) => ({ id: c.id, start: c.start, dur: c.dur, text: L.cleanCaption(c.text.str, CL() ? CL().labelOf(c) : null) })));
    if (!plan.length) { msg.textContent = 'The captions have no words to say.'; return; }
    if (st.busy) return; st.busy = true; st.cancel = false; btns.forEach((b) => { b.disabled = true; });
    try {
      await allow('', st.voice);
      const items = []; let over = 0, fast = 0;
      for (let i = 0; i < plan.length; i++) {
        if (st.cancel) throw new Error('stopped');
        const p = plan[i]; msg.textContent = 'Speaking caption ' + (i + 1) + ' of ' + plan.length;
        const r = await synth(p.text, st.voice, st.speed, (q) => { msg.textContent = (q.stage === 'download' ? q.text + ' ' + Math.round(q.pct * 100) + '%' : 'Speaking caption ' + (i + 1) + ' of ' + plan.length); });
        const f = L.fit(spoken(r), p.room, st.fit); if (f.speed > 1) fast++; if (f.over) over++;
        items.push({ r, start: p.start, speed: f.speed, name: label(p.text), capId: p.id });
      }
      st.replaceIds = st.replace ? S.p.tracks.reduce((a, t) => a.concat(t.clips.filter((c) => c.tts && c.tts.cap).map((c) => c.id)), []) : null;
      const n = await place(items);
      msg.textContent = n + ' captions spoken.' + (fast ? ' ' + fast + ' sped up a little to fit their captions.' : '') + (over ? ' ' + over + ' are still longer than their slot and run into the next caption. Shorten those captions or lower the speed.' : '');
      if (S.tool === 'speech') U.renderSheet();
    } catch (e) { msg.textContent = e.message === 'cancelled' ? 'Nothing was downloaded.' : e.message === 'stopped' ? 'Stopped. Nothing was added.' : 'Could not speak the captions: ' + (e && e.message ? e.message : e); } finally { st.busy = false; btns.forEach((b) => { b.disabled = false; }); }
  }

  /* ---------- the panel ---------- */
  const slider = (name, min, max, step, get, set, fmt, act) => {
    const out = h('output'), inp = h('input', { type: 'range', min, max, step, 'data-tts': act, 'aria-label': name });
    inp.value = get(); out.textContent = fmt(get());
    inp.addEventListener('input', () => { set(parseFloat(inp.value)); out.textContent = fmt(get()); save(); });
    return h('div', { class: 'row sl' }, h('label', null, name), inp, out);
  };
  const css = h('style', { id: 's47-css' }, '.vrow{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--raised);margin:6px 0}.vrow.on{border-color:var(--key);box-shadow:inset 0 0 0 1px var(--key)}.vrow .vn{flex:1;min-width:0;text-align:left;background:none;border:0;color:var(--text);font:inherit;padding:2px}.vrow .vn b{display:block}.vrow .vn small{color:var(--mut)}.vrow .tag{font-size:.6875rem;padding:2px 6px;border-radius:5px;border:1px solid var(--line);color:var(--mut)}.vrow .tag.best{color:var(--key);border-color:var(--key)}');
  if (!root.document.getElementById('s47-css')) root.document.head.append(css);

  PANELS.speech = {
    title: 'Text to speech', keep: true,
    build(body) {
      /* the panel is drawn again after every edit, so the message lives in state and goes to whichever copy is on screen */
      const msgEl = h('p', { class: 'mut small', 'aria-live': 'polite', 'data-msg': 's47' }); msgEl.textContent = st.msg;
      const msg = { set textContent(v) { st.msg = v; const el = root.document.querySelector("[data-msg='s47']"); if (el) el.textContent = v; }, get textContent() { return st.msg; } };
      const ta = h('textarea', { class: 'txt area', rows: 4, 'data-tts-text': '1', 'aria-label': 'What the voice says', placeholder: 'Type or paste what the voice should say' });
      ta.value = st.text; const info = h('p', { class: 'mut small' });
      const upd = () => { const w = L.words(ta.value); info.textContent = w ? w + ' words, about ' + L.estimate(ta.value, st.speed).toFixed(0) + ' seconds' : 'About 160 words a minute at normal speed'; };
      ta.addEventListener('input', () => { st.text = ta.value; upd(); }); upd();
      const f = U.selClip(), selText = f && f.c.type === 'text' ? L.cleanCaption(f.c.text.str, CL() && f.c.cap ? CL().labelOf(f.c) : null) : '';
      const addBtn = h('button', { class: 'btn key big', 'data-act': 'tts-add', onclick: () => addText(ta.value, S.eng.t, msg, btns) }, 'Add speech at the playhead');
      const btns = [addBtn];
      body.append(sect('What to say'), ta, info);

      /* F388: voices, grouped by accent and gender, each with a preview */
      const list = h('div', { 'data-voices': '1' });
      const fill = () => {
        list.textContent = '';
        pool().filter((v) => (st.lang === 'all' || v.lang === st.lang) && (st.accent === 'all' || v.accent === st.accent) && (st.gender === 'all' || v.gender === st.gender)).forEach((v) => {
          const pv = h('button', { class: 'chip', 'data-act': 'voice-preview', 'data-voice': v.id, 'aria-label': 'Hear ' + v.name, onclick: async (e) => {
            e.stopPropagation(); if (st.busy) return; st.busy = true; pv.disabled = true;
            try { await allow('Hearing a voice needs it.', v.id); const r = await synth(v.engine === 'piper' ? X().sampleFor(v, L.SAMPLE) : L.SAMPLE, v.id, st.speed, (p) => { msg.textContent = p.text + (p.stage === 'download' ? ' ' + Math.round(p.pct * 100) + '%' : ''); }); msg.textContent = ''; await play(r); }
            catch (err) { msg.textContent = err.message === 'cancelled' ? 'Nothing was downloaded.' : 'Could not play the voice: ' + (err && err.message ? err.message : err); } finally { st.busy = false; pv.disabled = false; }
          } }, 'Hear');
          list.append(h('div', { class: 'vrow' + (st.voice === v.id ? ' on' : ''), 'data-row': v.id },
            h('button', { class: 'vn', 'data-act': 'voice-pick', 'data-voice': v.id, 'aria-pressed': st.voice === v.id ? 'true' : 'false', onclick: () => { st.voice = v.id; save(); fill(); } }, h('b', null, v.name), h('small', null, (v.engine === 'piper' ? X().LANG_NAMES[v.lang] + ' (' + v.accent + ')' : v.accent === 'US' ? 'American' : 'British') + (v.gender ? ' · ' + v.gender : ''))),
            h('span', { class: 'tag' + (v.quality === 'Best' ? ' best' : '') }, v.quality), pv));
        if (v.engine === 'piper') list.lastChild.setAttribute('data-lang', v.lang);
        });
      };
      const filt = (key, items) => h('div', { class: 'chips' }, items.map(([v, n]) => h('button', { class: 'chip' + (st[key] === v ? ' on' : ''), 'data-act': 'voice-filter', 'data-key': key, 'data-val': v, onclick: () => { st[key] = v; U.renderSheet(); } }, n)));
      const langs = X() ? X().languages(st.preview) : [['en', 'English']], more = langs.length > 1;
      body.append(sect('Voice'), h('p', { class: 'mut small' }, ready(st.voice) ? 'Voices are on this device and work offline.' : 'Each voice downloads once (about 115 MB for English, about ' + (X() ? X().DOWNLOAD_MB : 80) + ' MB for another language), then works without a connection.'),
        more ? filt('lang', [['all', 'All languages']].concat(langs)) : '',
        st.lang === 'all' || st.lang === 'en' ? filt('accent', [['all', 'All'], ['US', 'American'], ['UK', 'British']]) : '', filt('gender', [['all', 'Any'], ['Female', 'Female'], ['Male', 'Male']]), list);
      /* The other-language voices need eSpeak NG (GPL-3.0): the switch exists for tests only and is never set in the app. */
      if (X() && window.VS && window.VS.config && window.VS.config.testOtherVoices) body.append(h('label', { class: 'row' }, h('input', { type: 'checkbox', 'data-tts-preview': '1', 'aria-label': 'Other languages (preview)', checked: st.preview ? 'checked' : null, onchange: (e) => { st.preview = e.target.checked; if (!st.preview && !voiceOf(st.voice)) st.voice = L.DEFAULT_VOICE; if (!st.preview) st.lang = 'all'; save(); U.renderSheet(); } }), ' Other languages (preview)'));
      fill();

      /* F389 */
      // F390, basic: a delivery style is a speed and pitch preset, not real emotion.
      body.append(sect('Delivery'), h('div', { class: 'chips' }, [['Normal', 1, 0], ['Calm', 0.9, -1], ['Cheerful', 1.08, 1], ['Excited', 1.18, 2], ['Serious', 0.92, -3]].map((d) => h('button', { class: 'chip' + (st.speed === d[1] && st.pitch === d[2] ? ' on' : ''), 'data-act': 'voice-style', onclick: () => { st.speed = L.clampSpeed(d[1]); st.pitch = L.clampPitch(d[2]); save(); U.renderSheet(); } }, d[0]))));
      body.append(sect('Speed and pitch'),
        slider('Speed', L.SPEED.min, L.SPEED.max, 0.05, () => st.speed, (v) => { st.speed = L.clampSpeed(v); upd(); }, (v) => v.toFixed(2) + 'x', 'speed'),
        slider('Pitch', L.PITCH.min, L.PITCH.max, 1, () => st.pitch, (v) => { st.pitch = L.clampPitch(v); }, (v) => (v > 0 ? '+' : '') + v + ' st', 'pitch'),
        h('p', { class: 'mut small' }, 'Speed changes how fast the voice talks, with no chipmunk effect. Pitch is set on the clip, so you can change it later in Audio. Large pitch moves sound more artificial.'));

      body.append(addBtn);
      if (selText) { const rb = h('button', { class: 'btn', 'data-act': 'tts-read-sel', onclick: () => addText(selText, f.c.start, msg, btns) }, 'Read the selected text at its start'); btns.push(rb); body.append(rb); }

      /* F391 */
      const caps = capList();
      if (caps.length) {
        const fit = h('input', { type: 'checkbox', 'data-tts-fit': '1', 'aria-label': 'Fit each line into its caption' }), rep = h('input', { type: 'checkbox', 'data-tts-replace': '1', 'aria-label': 'Replace earlier caption speech' });
        fit.checked = st.fit; rep.checked = st.replace; fit.onchange = () => { st.fit = fit.checked; save(); }; rep.onchange = () => { st.replace = rep.checked; };
        const go = h('button', { class: 'btn key', 'data-act': 'tts-captions', onclick: () => speakCaptions(msg, btns) }, 'Speak all ' + caps.length + ' captions'); btns.push(go);
        const stop = h('button', { class: 'chip', 'data-act': 'tts-stop', onclick: () => { st.cancel = true; stopPreview(); } }, 'Stop');
        body.append(sect('Captions to speech'), h('p', { class: 'mut small' }, 'Each caption is spoken from where it starts. Audio goes on its own tracks.'),
          h('label', { class: 'row' }, fit, ' Speed a line up (up to 1.5x) so it fits its caption'), h('label', { class: 'row' }, rep, ' Replace speech made from captions before'), h('div', { class: 'chips' }, go, stop));
        const lang = L.langCode(S.cap && S.cap.lang);
        const lk = X() ? X().langKey(S.cap && S.cap.lang) || lang : lang, cv = X() && lk && lk !== 'en' ? X().defaultVoiceFor(lk, st.preview) : null, cur = voiceOf(st.voice);
        if (cv && !(cur && cur.lang === lk)) body.append(h('div', { class: 'row', 'data-tts-lang': '1' }, h('p', { class: 'mut small' }, 'These captions look like ' + L.langName(lk) + '. The selected voice speaks ' + (cur && cur.engine === 'piper' ? X().LANG_NAMES[cur.lang] : 'English') + '.'),
          h('button', { class: 'chip', 'data-act': 'tts-use-lang-voice', onclick: () => { st.voice = cv; save(); U.renderSheet(); } }, 'Use the ' + L.langName(lk) + ' voice ' + voiceOf(cv).name)));
        else if (!cv && lk && lk !== 'en' && !(X() && X().hasVoiceFor(lk, st.preview))) body.append(h('p', { class: 'mut small', 'data-tts-lang': '1' }, 'These captions look like ' + L.langName(lk) + (X() && X().LANG_NAMES[lk] ? '. Turn on "Other languages (preview)" above to pick a ' + L.langName(lk) + ' voice.' : '. There is no voice for it yet, so the voices here will read it with an English accent and mispronounce it.')));
      }
      body.append(msgEl);
    }
  };

  /* ---------- ways in ---------- */
  const open = (text) => { if (text != null) st.text = text; st.msg = ''; U.openTool('speech'); };
  if (PANELS.captions && !PANELS.captions._s47) {
    const b = PANELS.captions.build; PANELS.captions._s47 = true;
    PANELS.captions.build = function (body) { b.apply(this, arguments); if (capList().length) body.append(sect('Read aloud'), h('button', { class: 'chip', 'data-act': 'captions-to-speech', onclick: () => open() }, 'Speak the captions')); };
  }
  U.hooks.afterTools.push(() => {
    const bar = root.document.querySelector('#tools'), f = U.selClip();
    if (!bar || !f || f.c.type !== 'text' || f.tr.locked || bar.querySelector('[data-read-aloud]')) return;
    bar.append(h('button', { class: 'tool', 'data-read-aloud': '1', onclick: () => open(L.cleanCaption(f.c.text.str, CL() && f.c.cap ? CL().labelOf(f.c) : null)) }, U.I('volume', 22), h('span', null, 'Read aloud')));
  });

  root.EdTTS = { setSynth(fn) { E.custom = fn; E.cache.clear(); }, state: st, synth, speakCaptions, E, open };
})(typeof window !== 'undefined' ? window : globalThis);
