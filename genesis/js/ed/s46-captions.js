/* Step 3.10, the controls (logic: s46-logic.js). Added to the Captions panel once captions exist.
   F329 translate captions, F330 auto emoji, F337 speaker labels, F338 profanity bleep, F339 lyrics captions, F340 script-guided correction. */
(function (root) {
  'use strict';
  const U = root.EdUI, M = root.EdModel, O = root.EdCaptionOps, C = root.EdCaptions, L = root.EdCaptionLogic;
  if (!U || !U.PANELS.captions || !L) return;
  const S = U.S, h = U.h, edit = U.edit, toast = U.toast, sect = U.ui.sect;
  const chip = (label, fn, act) => h('button', { class: 'chip', 'data-act': act, onclick: fn }, label);
  const caps = () => O.list(S.p).map((x) => x.c);
  const forget = (c) => { delete c.text.spans; delete c.words; };

  /* ---- F330 ---- */
  function emoji(on) {
    let n = 0;
    edit(() => caps().forEach((c) => { const s = on ? L.addEmoji(c.text.str) : L.stripEmoji(c.text.str); if (s && s !== c.text.str) { c.text.str = s; forget(c); n++; } }));
    toast(n ? (on ? 'Emoji added to ' : 'Emoji removed from ') + n + ' captions' : on ? 'No caption has a word with a matching emoji' : 'No emoji to remove');
  }

  /* ---- F337 ---- */
  const names = () => { const set = new Set(); caps().forEach((c) => { const n = L.labelOf(c); if (n) set.add(n); }); return Array.from(set); };
  const colourFor = (name) => L.PALETTE[Math.max(0, names().indexOf(name)) % L.PALETTE.length];
  function guess(n) {
    const l = caps(); if (!l.length) return;
    const who = L.guessSpeakers(l, 0.8, n);
    edit(() => l.forEach((c, i) => L.setSpeaker(c, 'Speaker ' + (who[i] + 1), L.PALETTE[who[i]])));
    toast('Labels added. This is a guess from the pauses, so check it and fix any that are wrong');
  }
  async function rename(old) {
    const to = await U.askText('Name for ' + old, old); if (!to || to === old) return;
    edit(() => caps().forEach((c) => { if (L.labelOf(c) === old) L.setSpeaker(c, to.replace(/:/g, '').slice(0, 20), colourFor(old)); }));
  }
  function setSelected(name) {
    const f = U.selClip(); if (!f || !f.c.cap) { toast('Select a caption first'); return; }
    edit(() => L.setSpeaker(f.c, name, name ? colourFor(name) : null));
  }

  /* ---- F338 ---- */
  function censor(withBleep) {
    const spans = []; let words = 0;
    edit(() => {
      caps().forEach((c) => { L.badWordIndexes(c.text.str).forEach((i) => { const t = L.wordTime(c, i); spans.push([Math.max(0, t[0] - 0.04), t[1] + 0.04]); words++; }); const m = L.maskText(c.text.str); if (m !== c.text.str) { c.text.str = m; forget(c); } });
      if (!withBleep) return;
      /* the sound under each word is cut out and silenced */
      spans.forEach(([a, b]) => {
        const hit = []; S.p.tracks.forEach((t) => { if (t.kind === 'text' || t.kind === 'fx') return; t.clips.forEach((c) => { if ((c.type === 'video' || c.type === 'audio') && !c.muted && c.start < b - 0.05 && c.start + c.dur > a + 0.05) hit.push(c.id); }); });
        hit.forEach((id) => {
          let f = M.findClip(S.p, id); if (!f) return; let mid = f.c;
          if (a > mid.start + 0.1) { const id2 = M.splitAt(S.p, mid.id, a); if (id2) mid = M.findClip(S.p, id2).c; }
          if (b < mid.start + mid.dur - 0.1) M.splitAt(S.p, mid.id, b);
          mid.muted = true;
        });
      });
    });
    if (!words) { toast('No bad words found in the captions'); return; }
    if (withBleep) {
      const wav = L.bleepWav(spans, M.duration(S.p));
      U.importBlobs([{ blob: new Blob([wav], { type: 'audio/wav' }), name: 'Bleeps.wav' }], { at: 0, audio: true });
    } else toast(words + ' words hidden with stars');
  }

  /* ---- F340 ---- */
  function applyScript(text) {
    const l = caps(); if (!l.length || !String(text).trim()) { toast('Paste the written text first'); return; }
    const fixed = L.correctCaptions(l, text); let n = 0;
    edit(() => fixed.forEach((s, i) => { if (s) { O.setText(S.p, l[i].id, s); n++; } }));
    toast(n ? n + ' captions corrected to match your text. Timing is unchanged' : 'The captions already match your text');
  }

  /* ---- F339 ---- */
  async function lyrics(text, msg, btn) {
    const tg = root.EdExtras.captionTargets().filter((c) => S.blobs[c.assetId]);
    if (!tg.length || !String(text).trim()) { msg.textContent = !tg.length ? 'Select the song clip first.' : 'Paste the lyrics first.'; return; }
    btn.disabled = true; const fresh = [];
    try {
      for (const clip of tg) {
        msg.textContent = 'Listening to the song';
        const audio = await C.decode16k(S.blobs[clip.assetId], clip.in, clip.dur * clip.speed);
        const r = await C.transcribe(audio, { model: S.cap.model, lang: S.cap.lang, onProgress: (p) => { msg.textContent = p.text; } });
        const heard = r.words.map((w) => ({ text: w.text, start: w.start + clip.in, end: w.end + clip.in }));
        fresh.push({ clip, clips: C.place(clip, L.lyricLines(text, heard), S.cap.style) });
      }
      edit(() => {
        if (S.cap.replace) { const ids = new Set(fresh.map((f) => f.clip.id)); S.p.tracks.forEach((t) => { t.clips = t.clips.filter((x) => !(x.cap && ids.has(x.cap))); }); }
        fresh.forEach((f) => f.clips.forEach((c) => M.addClip(S.p, c)));
      });
      const n = fresh.reduce((a, f) => a + f.clips.length, 0);
      msg.textContent = n + ' lyric lines added. Singing is harder to hear than speech, so check the timing.'; U.renderSheet();
    } catch (e) { msg.textContent = 'Lyrics failed: ' + (e && e.message ? e.message : e); } finally { btn.disabled = false; }
  }

  /* ---- F329: the browser's own translator (on this device). Without it, say so. ---- */
  const TO = [['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'], ['it', 'Italian'], ['ar', 'Arabic'], ['hi', 'Hindi'], ['zh', 'Chinese'], ['ja', 'Japanese'], ['ko', 'Korean'], ['ru', 'Russian'], ['tr', 'Turkish'], ['en', 'English']];
  const CODE = { auto: 'en', english: 'en', french: 'fr', spanish: 'es', portuguese: 'pt', arabic: 'ar', german: 'de', italian: 'it', dutch: 'nl', russian: 'ru', turkish: 'tr', hindi: 'hi', urdu: 'ur', indonesian: 'id', chinese: 'zh', japanese: 'ja', korean: 'ko' };
  async function translateTo(target, msg, btn) {
    const T = root.Translator, src = CODE[S.cap.lang];
    if (!T || !T.create) { msg.textContent = 'This browser has no built-in translator, so nothing was sent anywhere. Try recent Chrome on a computer, or use Add English translation above.'; return; }
    if (!src) { msg.textContent = 'Translation from ' + S.cap.lang + ' is not offered by the built-in translator. Use Add English translation above.'; return; }
    if (src === target) { msg.textContent = 'The captions are already in that language.'; return; }
    btn.disabled = true;
    try {
      const av = T.availability ? await T.availability({ sourceLanguage: src, targetLanguage: target }) : 'available';
      if (av === 'unavailable') { msg.textContent = 'This browser cannot translate ' + src + ' to ' + target + '.'; return; }
      msg.textContent = av === 'available' ? 'Translating' : 'Downloading the language pack, once';
      const t = await T.create({ sourceLanguage: src, targetLanguage: target, monitor: (m) => m.addEventListener('downloadprogress', (e) => { msg.textContent = 'Downloading the language pack ' + Math.round(e.loaded * 100) + '%'; }) });
      const l = caps(), out = []; for (const c of l) out.push(await t.translate(L.labelOf(c) ? c.text.str.slice(L.labelOf(c).length + 2) : c.text.str));
      edit(() => l.forEach((c, i) => { const s = String(out[i] || '').trim(); if (s) c.text.str2 = s; }));
      msg.textContent = 'Translated ' + l.length + ' captions, shown under the original. Machine translation makes mistakes, so read it before you publish.';
    } catch (e) { msg.textContent = 'Translation failed: ' + (e && e.message ? e.message : e); } finally { btn.disabled = false; }
  }

  const prev = U.PANELS.captions.build;
  U.PANELS.captions.build = function (body) {
    prev.apply(this, arguments);
    const msg = h('p', { class: 'mut small', 'aria-live': 'polite', 'data-msg': 's46' });
    const lyr = h('textarea', { class: 'txt area', rows: 4, 'aria-label': 'Lyrics', 'data-lyrics': '1', placeholder: 'Paste the lyrics, one line per caption' });
    const goLyr = h('button', { class: 'btn', 'data-act': 'lyrics', onclick: () => lyrics(lyr.value, msg, goLyr) }, 'Make lyric captions');
    body.append(sect('Lyrics for your own song'), h('p', { class: 'mut small' }, 'Select the song clip, paste the words, and each line is timed to the singing.'), lyr, goLyr);
    if (!caps().length) { body.append(msg); return; }
    const scr = h('textarea', { class: 'txt area', rows: 4, 'aria-label': 'Written text', 'data-script': '1', placeholder: 'Paste what was meant to be said' });
    const to = { v: 'es' }, sel = h('select', { class: 'txt', 'aria-label': 'Translate to', 'data-translate-to': '1', onchange: (e) => { to.v = e.target.value; } }, TO.map(([v, n]) => h('option', { value: v }, n)));
    const goTr = h('button', { class: 'chip', 'data-act': 'translate-to', onclick: () => translateTo(to.v, msg, goTr) }, 'Translate');
    const spk = names();
    body.append(sect('Emoji'), h('div', { class: 'chips' }, chip('Add emoji', () => emoji(true), 'emoji-add'), chip('Remove emoji', () => emoji(false), 'emoji-remove')),
      sect('Speakers'), h('div', { class: 'chips' }, chip('Guess 2 speakers', () => guess(2), 'spk-2'), chip('Guess 3', () => guess(3), 'spk-3'), chip('Remove labels', () => { edit(() => caps().forEach((c) => { if (L.labelOf(c)) L.setSpeaker(c, null); })); }, 'spk-clear')),
      spk.length ? h('div', { class: 'chips' }, spk.map((n) => chip('Rename ' + n, () => rename(n), 'spk-rename')).concat(spk.map((n) => chip('Selected: ' + n, () => setSelected(n), 'spk-set')), [chip('Selected: none', () => setSelected(null), 'spk-unset')])) : '',
      sect('Bad words'), h('p', { class: 'mut small' }, 'Finds common swear words in the captions. Check the result: it will miss some and cannot hear what the captions do not say.'),
      h('div', { class: 'chips' }, chip('Hide with stars', () => censor(false), 'bad-mask'), chip('Stars and bleep', () => censor(true), 'bad-bleep')),
      sect('Correct from your text'), scr, h('div', { class: 'chips' }, chip('Fix captions', () => applyScript(scr.value), 'script-fix')),
      sect('Translate captions'), h('div', { class: 'chips' }, sel, goTr), msg);
  };
})(typeof window !== 'undefined' ? window : globalThis);
