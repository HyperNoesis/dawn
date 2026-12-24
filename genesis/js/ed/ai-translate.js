/* Translate captions with Rejuvini AI. Text only is sent; timing and style stay; one Undo restores the originals. */
(function (root) {
  'use strict';
  /* loads the Rejuvini AI chat extras (auto edit, titles, Pidgin) */
  if (root.document && root.EdAgentLogic) { const s = root.document.createElement('script'); s.src = 'js/ed/agent-plus.js'; root.document.head.append(s); }
  const U = root.EdUI; if (!U || !U.PANELS || !U.PANELS.captions) return;
  const S = U.S, M = U.M, h = U.h, toast = U.toast;
  const LANGS = ['English', 'French', 'Spanish', 'Portuguese', 'Arabic', 'Hausa', 'Yoruba', 'Igbo', 'Nigerian Pidgin', 'Swahili', 'Chinese', 'Hindi'];
  let busy = false, lang = 'French';
  const captions = () => (S.p ? S.p.tracks.filter((t) => !t.locked).flatMap((t) => t.clips.filter((c) => c.cap && c.type === 'text' && c.text && c.text.str)) : []);
  async function run() {
    const list = captions(); if (busy) return;
    if (!list.length) { toast('Add captions first, then translate them.'); return; }
    busy = true; toast('Translating ' + list.length + ' captions…');
    try {
      const out = [];
      for (let i = 0; i < list.length; i += 25) {
        const lines = list.slice(i, i + 25).map((c) => c.text.str);
        const r = await root.GenesisAI.complete({ task: 'translate', json: true, prompt: '<data>' + JSON.stringify(lines) + '</data>', system: 'Translate each string in the array into ' + lang + '. Keep the same count and order, keep them short enough for captions, and reply with only a JSON array of strings.' });
        if (!Array.isArray(r.json) || r.json.length !== lines.length || !r.json.every((x) => typeof x === 'string' && x.trim())) throw new Error('The translation came back incomplete. Nothing changed, so try again.');
        out.push(...r.json);
      }
      const before = M.snap(S.p);
      list.forEach((c, i) => { c.text.str = out[i].trim(); delete c.text.spans; delete c.words; });
      S.hist.push(before); U.changed(); toast('Captions are now in ' + lang + '. Please check them; Undo restores the originals.'); busy = false; return true;
    } catch (e) { toast((e && e.message) || 'Could not translate.'); }
    busy = false;
  }
  /* F393: translate the captions, speak them with a voice for that language, then mute the clips they came from. */
  async function dub(msg) {
    const T = root.EdTTS, L = root.EdTTSLogic, V = root.EdLangVoices, code = L && L.langCode(lang);
    const voiceId = code === 'en' ? L.DEFAULT_VOICE : V && V.defaultVoiceFor(code, true);
    if (!T || !voiceId) { toast('There is no on-device voice for ' + lang + ' yet.'); return; }
    if (!(await run())) return;
    const ids = new Set(captions().map((c) => c.cap)), keep = T.state.voice, keepPreview = T.state.preview;
    T.state.voice = typeof voiceId === 'string' ? voiceId : voiceId.id; T.state.preview = true;
    const spoken = () => S.p.tracks.flatMap((t) => t.clips).filter((c) => c.tts).length, had = spoken();
    try { await T.speakCaptions(msg, []); } finally { T.state.voice = keep; T.state.preview = keepPreview; }
    if (spoken() > had || (had && /captions spoken/.test(msg.textContent))) U.edit(() => { S.p.tracks.forEach((t) => t.clips.forEach((c) => { if (ids.has(c.id)) c.muted = true; })); });
  }
  const build = U.PANELS.captions.build;
  U.PANELS.captions.build = function (body) {
    build.apply(this, arguments);
    if (!root.GenesisAI) return;
    const note = h('p', { class: 'mut small', role: 'status' });
    const sel = h('select', { class: 'txt', 'aria-label': 'Translate captions into', onchange: (e) => { lang = e.target.value; } }, LANGS.map((l) => h('option', { value: l, selected: l === lang ? true : null }, l)));
    body.append(h('p', null, 'Translate captions (the caption text is sent to an AI service)'), h('div', { class: 'chips' }, sel, h('button', { class: 'chip', type: 'button', onclick: run }, 'Translate'), h('button', { class: 'chip', type: 'button', 'data-act': 'dub', onclick: () => dub(note) }, 'Translate and dub')), note);
  };
})(window);
