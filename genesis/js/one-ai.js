/* Genesis AI everywhere: one assistant for the whole app. Writing skills live in SKILLS; all run through the same gateway task.
   It writes text only: it cannot see or hear anyone's videos, and it says so. */
(function (root) {
  'use strict';
  const d = root.document; if (!d || root.GenesisAssistant) return;
  const page = (root.location.pathname.split('/').pop() || 'home').replace('.html', '');
  const VOICE = 'You are Genesis AI, the writing assistant inside Genesis, an app for creators to record, edit, meet and share. Write in plain, specific, natural language in the language and tone the person uses (including Nigerian Pidgin). Lead with the result, no preamble. No hype, no clichés, no invented facts, numbers or features; put [add detail] where a fact is missing. You cannot see or hear their videos. Task: ';
  /* [group, name, what to type, instruction, pages where it is suggested first] */
  const SKILLS = [
    ['Video', 'Teleprompter script', 'What is the video about?', 'Write only the spoken script: a hook, then short sentences, no headings, under 180 words.', 'studio take'],
    ['Video', 'Opening hooks', 'Topic of your video', 'Give 6 different first lines that earn the next three seconds.', 'studio editor-pro'],
    ['Video', 'Video ideas', 'Your niche or audience', 'Give 8 concrete video ideas, one line each.', 'home studio'],
    ['Video', 'Shot list', 'What are you filming?', 'Write a numbered shot list with framing and what happens.', 'studio direct'],
    ['Video', 'Edit plan', 'Describe your footage and goal', 'Write a short ordered editing plan: cuts, pacing, text, sound.', 'editor-pro library'],
    ['Publish', 'Titles', 'What is in the video?', 'Give 7 titles under 60 characters, different angles.', 'library take editor-pro'],
    ['Publish', 'Captions', 'What is the post about?', 'Write 3 social captions with different moods.', 'library take image'],
    ['Publish', 'Hashtags', 'Topic and platform', 'Give 12 relevant hashtags on one line, mixing broad and niche.', 'library take'],
    ['Publish', 'Video description', 'Key points of the video', 'Write a searchable description under 120 words.', 'library'],
    ['Publish', 'Thumbnail text', 'What is the video about?', 'Give 8 thumbnail headlines of 2 to 4 words.', 'editor-pro image'],
    ['Publish', 'Posting plan', 'What you make and how often', 'Write a simple one-week posting plan.', 'home me'],
    ['Write', 'Rewrite', 'Paste your text', 'Rewrite it clearly. Keep the meaning and the writer’s voice.', ''],
    ['Write', 'Fix grammar', 'Paste your text', 'Correct grammar and spelling only. Change nothing else.', ''],
    ['Write', 'Shorten', 'Paste your text', 'Cut it to about half without losing facts.', ''],
    ['Write', 'Translate', 'Text, then the language you want', 'Translate faithfully into the language named. If none is named, ask.', ''],
    ['Write', 'Email', 'Who it is to and what you need', 'Write a short email with a subject line.', 'settings me'],
    ['Write', 'Message reply', 'Paste the message and your answer', 'Write a natural reply.', 'call'],
    ['You', 'Profile bio', 'Who you are and what you make', 'Write 3 bios under 150 characters.', 'profile me'],
    ['You', 'Channel names', 'What your channel is about', 'Suggest 10 short names. Say that availability needs checking.', 'profile'],
    ['You', 'Brand pitch', 'You, the brand, your audience', 'Write a short, honest sponsorship pitch.', 'me subscription'],
    ['Together', 'Meeting agenda', 'Purpose and length of the meeting', 'Write a timed agenda.', 'call direct'],
    ['Together', 'Meeting follow-up', 'Paste your notes', 'Summarise decisions and actions with owners.', 'call'],
    ['Together', 'Invite', 'Event, time and who it is for', 'Write a warm short invite.', 'call home'],
    ['Together', 'Interview questions', 'Guest and topic', 'Write 8 open questions in a natural order.', 'studio call'],
    ['Audio', 'Voiceover script', 'What should the voice say?', 'Write a voiceover script with short speakable sentences.', 'audio mix editor-pro'],
    ['Audio', 'Lyrics and jingles', 'Theme, mood, language', 'Write original lyrics or a jingle. Never reproduce existing songs.', 'audio mix']
  ];
  const el = (tag, props, ...kids) => { const e = d.createElement(tag); Object.assign(e, props || {}); e.append(...kids.filter(Boolean)); return e; };
  const btn = (text, fn, cls) => el('button', { type: 'button', textContent: text, className: cls || '', onclick: fn });
  const load = (src) => new Promise((ok, no) => d.head.append(el('script', { src, onload: ok, onerror: no })));
  async function ready() {
    const vs = () => root.VS || {};
    if (!vs().config) await load('js/config.js');
    if (!vs().auth) { await load('js/supabase-loader.js'); await load('js/auth.js'); }
    if (!root.GenesisAI) await load('js/services/genesis-ai.js');
  }

  d.head.append(el('style', { textContent: `
.ga{box-sizing:border-box;width:min(100vw,520px);max-width:100vw;height:min(86dvh,720px);margin:auto auto 0;padding:0;border:0;border-top:2px solid #E2B86B;border-radius:24px 24px 0 0;background:#0B1224;color:#F4F6FC;font:15px/1.45 system-ui}
.ga[open]{display:flex;flex-direction:column}.ga::backdrop{background:#0009}
.ga header{display:flex;gap:8px;align-items:center;padding:14px 16px}.ga h2{flex:1;margin:0;font-size:20px}
.ga .body{flex:1;overflow:auto;padding:0 16px calc(20px + env(safe-area-inset-bottom,0px))}
.ga button{min-height:44px;padding:0 14px;border:1px solid #31406B;border-radius:12px;background:none;color:inherit;font:600 14px system-ui;cursor:pointer}
.ga button.main{background:#E2B86B;border-color:#E2B86B;color:#15120B}
.ga input,.ga textarea{box-sizing:border-box;width:100%;padding:12px;border:1px solid #31406B;border-radius:12px;background:#121C38;color:inherit;font:16px system-ui}
.ga h3{margin:18px 0 2px;font-size:13px;color:#E2B86B}
.ga .row{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #1F2B4E;border-radius:0;padding:0 2px}
.ga .acts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.ga .out{white-space:pre-wrap;user-select:text}.ga small{display:block;opacity:.7;margin:10px 0}
.ga-fab{position:fixed;right:12px;bottom:calc(88px + env(safe-area-inset-bottom,0px));z-index:40;min-height:48px;padding:0 18px;border-radius:24px;border:2px solid #E2B86B;background:#0F2F87;color:#fff;font:700 14px system-ui;cursor:pointer}
.ga button:focus-visible,.ga-fab:focus-visible{outline:3px solid #8FB0FF;outline-offset:2px}` }));

  let target = null, busy = false, run = 0;
  d.addEventListener('focusin', (e) => { const t = e.target; if (t.matches && !t.closest('.ga') && t.matches('textarea,input:not([type]),input[type=text]') && !t.readOnly) target = t; });

  const title = el('h2', { id: 'ga-title' }), body = el('div', { className: 'body' });
  const back = btn('Back', () => home());
  const dlg = el('dialog', { className: 'ga' }, el('header', null, back, title, btn('Close', () => dlg.close())), body);
  dlg.setAttribute('aria-labelledby', 'ga-title');

  function home() {
    run++; busy = false; back.hidden = true; title.textContent = 'Genesis AI';
    const search = el('input', { type: 'search', placeholder: 'What do you need help with?' }), list = el('div');
    search.setAttribute('aria-label', 'Search skills');
    const row = (s) => btn(s[1], () => skill(s), 'row');
    const draw = () => {
      const q = search.value.trim().toLowerCase(); list.textContent = '';
      const hits = SKILLS.filter((s) => (s[0] + ' ' + s[1] + ' ' + s[2]).toLowerCase().includes(q));
      const here = q ? [] : SKILLS.filter((s) => s[4].split(' ').includes(page)).slice(0, 4);
      if (here.length) list.append(el('h3', { textContent: 'For this screen' }), ...here.map(row));
      [...new Set(hits.map((s) => s[0]))].forEach((g) => list.append(el('h3', { textContent: g }), ...hits.filter((s) => s[0] === g).map(row)));
      if (q) list.append(btn('Ask Genesis: ' + search.value.trim(), () => skill(ASK, search.value.trim()), 'row'));
    };
    search.oninput = draw; draw();
    body.textContent = ''; body.append(search, list);
  }
  const ASK = ['Ask', 'Ask anything', 'Your question', 'Answer briefly and helpfully. If it is about the app and you are not sure a feature exists, say so.', ''];

  function skill(s, preset) {
    run++; busy = false; back.hidden = false; title.textContent = s[1];
    const input = el('textarea', { rows: 4, maxLength: 2500, placeholder: s[2], value: preset || (target && /Rewrite|Fix|Shorten|Translate/.test(s[1]) ? target.value.slice(0, 2500) : '') });
    input.setAttribute('aria-label', s[2]);
    const out = el('div', { className: 'out' }), acts = el('div', { className: 'acts' });
    out.setAttribute('role', 'status');
    let asked = '', answer = '';
    async function send(change) {
      const q = change ? asked : input.value.trim();
      if (!q || busy) { if (!q) input.focus(); return; }
      const mine = ++run; busy = true; go.disabled = true; acts.hidden = true; out.textContent = 'Writing…';
      try {
        await ready();
        const messages = [{ role: 'user', content: q }];
        if (change) messages.push({ role: 'assistant', content: answer.slice(0, 3000) }, { role: 'user', content: change });
        const r = await root.GenesisAI.complete({ task: 'app-assist', system: VOICE + s[3], messages });
        if (mine !== run) return;
        asked = q; answer = r.text; out.textContent = answer; results();
      } catch (e) {
        if (mine !== run) return;
        out.textContent = (e && e.message) || 'AI did not load. Check your connection and try again.'; acts.hidden = !answer;
      }
      busy = false; go.disabled = false;
    }
    function results() {
      const field = target && target.isConnected ? target : d.getElementById('prompterScript');
      const put = field && btn(field.id === 'prompterScript' ? 'Use in teleprompter' : 'Put in text box', () => {
        field.value = field.maxLength > 0 ? answer.slice(0, field.maxLength) : answer;
        field.dispatchEvent(new Event('input', { bubbles: true })); dlg.close();
      }, 'main');
      const copy = btn('Copy', async () => { try { await navigator.clipboard.writeText(answer); copy.textContent = 'Copied'; } catch (_) { copy.textContent = 'Press and hold the text to copy'; } });
      acts.textContent = ''; acts.hidden = false;
      acts.append(...[put, copy, ...['Shorter', 'More casual', 'More formal', 'In Pidgin', 'Try another'].map((c) => btn(c, () => send(c === 'Try another' ? 'Give a clearly different version.' : 'Redo it: ' + c.toLowerCase() + '.')))].filter(Boolean));
    }
    const go = btn('Write it', () => send(), 'main');
    body.textContent = ''; body.append(input, el('div', { className: 'acts' }, go), out, acts, el('small', { textContent: 'What you type is sent to an AI service. Leave out private details.' }));
    input.focus();
  }

  function open() { if (!dlg.isConnected) d.body.append(dlg); home(); if (!dlg.open) dlg.showModal(); }
  root.GenesisAssistant = { open, SKILLS };
  if (page !== 'editor-pro') { const fab = btn('✦ Genesis AI', open, 'ga-fab'); d.body.append(fab); }
})(window);
