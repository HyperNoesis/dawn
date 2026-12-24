/* Genesis AI: one assistant, one conversation design, on every screen. In the editor it also edits (plan, Apply, one Undo). */
(function (root) {
  'use strict';
  const d = root.document; if (!d || root.GenesisAssistant) return;
  const page = (root.location.pathname.split('/').pop() || 'home').replace('.html', ''), inEditor = page === 'editor-pro';
  const PENDING = 'genesis.agent.pending.v1', VISION = 'genesis.ai.vision.v1', LOGO = 'assets/genesis-logo-atelier.png';
  const SYSTEM = 'You are Genesis AI, the one assistant inside Genesis, an app to record, edit, call and share video. Write anything asked for (scripts, hooks, titles, captions, hashtags, bios, emails, translations, agendas) and answer questions. Reply in the person’s language, including Nigerian Pidgin. Lead with the result. Plain, specific, no hype, no invented facts or app features. Keep it under 180 words unless asked. You can only edit videos inside the Editor.';
  const IDEAS = {
    'editor-pro': ['Edit this like a viral short', 'Add captions', 'Make it warm and cinematic'],
    studio: ['Write my teleprompter script', 'Give me three opening lines', 'Plan my shots'],
    library: ['Write a title and caption', 'Give me hashtags', 'What should I post next?'],
    call: ['Write a meeting agenda', 'Turn my notes into actions', 'Write an invite'],
    '*': ['Give me video ideas', 'Write a script', 'Help me with a caption']
  }[page] || ['Give me video ideas', 'Write a script', 'Help me with a caption'];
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
.ga{box-sizing:border-box;display:flex;flex-direction:column;color:#EEF1FA;font:16px/1.5 system-ui;background:radial-gradient(120% 60% at 50% 0,#17295C,#0A1022 62%)}
dialog.ga{width:min(100vw,560px);max-width:100vw;height:92dvh;max-height:92dvh;margin:auto auto 0;padding:0;border:0;border-radius:28px 28px 0 0}
dialog.ga:not([open]){display:none}dialog.ga::backdrop{background:#050812b3;backdrop-filter:blur(6px)}
div.ga{height:calc(76dvh - 104px);border-radius:22px;overflow:hidden}div.ga .ga-top{justify-content:flex-end;padding:2px 8px}div.ga .ga-top img,div.ga .ga-top b{display:none}div.ga .ga-hello{font-size:24px}div.ga form{margin-bottom:8px}html body #sheet#sheet:has(.ga){height:76dvh!important;max-height:76dvh!important}
.ga-top{display:flex;align-items:center;gap:10px;padding:14px 18px}.ga-top img{width:24px;height:24px}.ga-top b{flex:1;font-size:16px}
.ga-thread{flex:1;overflow:auto;padding:4px 18px 12px;display:flex;flex-direction:column;gap:14px}
.ga-hello{margin:auto 0 12px;font:400 30px/1.2 Georgia,serif}
.ga button{font:500 14px system-ui;min-height:44px;cursor:pointer;color:inherit;background:none;border:0}
.ga .idea{align-self:flex-start;padding:0 16px;border-radius:22px;background:#ffffff0f}
.ga form .mic{background:#ffffff14;color:inherit}.ga form .mic.on{background:#C0392B}
.ga .me{align-self:flex-end;max-width:85%;padding:10px 15px;border-radius:20px 20px 4px 20px;background:#2A4BC0}
.ga .ai{white-space:pre-wrap;user-select:text}.ga .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;white-space:normal}
.ga .acts button{padding:0 14px;border-radius:12px;background:#ffffff12}
.ga button.gold{background:#E2B86B;color:#15120B;font-weight:700}
.ga ul{margin:10px 0;padding:12px 14px;list-style:none;border-radius:16px;background:#ffffff0d;font-size:14px}
.ga form{display:flex;gap:8px;align-items:flex-end;margin:0 12px calc(12px + env(safe-area-inset-bottom,0px));padding:6px 6px 6px 16px;border:1px solid #ffffff26;border-radius:28px;background:#0D1530}
.ga form:focus-within{border-color:#E2B86B}.ga form textarea{flex:1;width:auto;border:0!important;box-shadow:none;outline:0;resize:none;background:none!important;color:inherit;font:16px/1.4 system-ui;padding:11px 0;max-height:110px}
.ga form button{width:44px;border-radius:50%;background:#E2B86B;color:#15120B;font-size:20px}
.ga-fab{position:fixed;right:14px;bottom:calc(88px + env(safe-area-inset-bottom,0px));z-index:40;width:56px;height:56px;border-radius:50%;border:1px solid #E2B86B;background:#0F2F87;cursor:pointer}.ga-fab img{width:28px;height:28px}
.ga button:focus-visible,.ga-fab:focus-visible{outline:3px solid #8FB0FF;outline-offset:2px}` }));

  let target = null, busy = false, dlg = null;
  const history = [];
  d.addEventListener('focusin', (e) => { const t = e.target; if (t.matches && !t.closest('.ga') && t.matches('textarea,input:not([type]),input[type=text]') && !t.readOnly) target = t; });

  const thread = el('div', { className: 'ga-thread' });
  thread.setAttribute('role', 'log'); thread.setAttribute('aria-live', 'polite');
  const hint = inEditor ? 'Tell me how to edit it' : 'Ask for anything';
  const input = el('textarea', { rows: 1, maxLength: 2500, placeholder: hint });
  input.setAttribute('aria-label', 'Message Genesis AI');
  const send = el('button', { type: 'submit', textContent: '↑' }); send.setAttribute('aria-label', 'Send');
  /* voice: tap the mic, speak, it sends; a spoken question gets a spoken answer */
  const Speech = root.SpeechRecognition || root.webkitSpeechRecognition, voice = root.speechSynthesis;
  let ear = null, spoken = false;
  const hush = () => { if (voice) voice.cancel(); };
  const mic = Speech && el('button', { type: 'button', className: 'mic', textContent: '🎙', onclick: () => {
    if (ear) { ear.stop(); return; }
    if (busy) return;
    hush(); ear = new Speech(); ear.lang = root.navigator.language || 'en-NG'; ear.interimResults = true;
    let heard = '', failed = '';
    ear.onresult = (e) => { heard = Array.from(e.results, (r) => r[0].transcript).join(''); input.value = heard; };
    ear.onerror = (e) => { failed = e.error; };
    ear.onend = () => {
      ear = null; mic.classList.remove('on'); input.placeholder = hint;
      if (failed && failed !== 'aborted') add('ai', failed === 'not-allowed' ? 'Allow the microphone for Genesis, then tap it again.' : 'I did not catch that. Tap the mic and try again, or type it.');
      else if (heard.trim()) { spoken = true; ask(heard); }
    };
    mic.classList.add('on'); input.value = ''; input.placeholder = 'Listening…';
    try { ear.start(); } catch (_) { ear = null; mic.classList.remove('on'); input.placeholder = hint; }
  } });
  if (mic) mic.setAttribute('aria-label', 'Speak to Genesis AI');
  const say = (text) => { if (!voice || !text) return; hush(); const u = new root.SpeechSynthesisUtterance(text.slice(0, 600)); u.lang = root.navigator.language || 'en-NG'; voice.speak(u); };
  const form = el('form', { onsubmit: (e) => { e.preventDefault(); spoken = false; hush(); ask(input.value); } }, input, mic, send);
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  const scroll = () => { thread.scrollTop = thread.scrollHeight; };
  const add = (cls, text) => { const m = el('div', { className: cls, textContent: text }); thread.append(m); scroll(); return m; };
  const acts = (m, ...b) => { m.append(el('div', { className: 'acts' }, ...b)); scroll(); };
  function welcome() {
    thread.textContent = ''; history.length = 0;
    thread.append(el('div', { className: 'ga-hello', textContent: inEditor ? 'How should this feel?' : 'What are we making?' }), ...IDEAS.map((t) => btn(t, () => ask(t), 'idea')));
  }
  const head = (close) => el('div', { className: 'ga-top' }, el('img', { src: LOGO, alt: '' }), el('b', { textContent: 'Genesis' }), btn('New chat', () => { if (!busy) welcome(); }), close);

  /* ---- editor requests: instant ones run on the phone, everything creative goes to the Director ---- */
  const EDIT = /\b(edit|cut|trim|viral|cinematic|transition|zoom|title|vibe|hype|trailer|montage|pace|colou?r|brighter|darker|warmer|look like|feel)\b/i;
  function offer(m, made) {
    m.textContent = (made.plan.reply || 'Here is my plan. Nothing changes until you apply it.');
    m.append(el('ul', null, ...made.lines.map((t) => el('li', { textContent: t }))));
    const yes = btn('Apply edit', () => { yes.disabled = true; if (root.EdDirector.commit(made)) { yes.textContent = 'Applied'; root.EdUI.toast('Edited. One Undo takes it back.'); } else yes.textContent = 'Timeline changed, ask me again'; }, 'gold');
    acts(m, yes);
  }
  function visionChoice(m) {
    let saved = null; try { saved = root.localStorage.getItem(VISION); } catch (_) { /* private mode */ }
    if (saved) return Promise.resolve(saved === '1');
    m.textContent = 'Can I look at your video? I would send up to 8 small still frames to Google Gemini. The video itself stays on your phone.';
    return new Promise((ok) => { const pick = (yes) => { try { root.localStorage.setItem(VISION, yes ? '1' : '0'); } catch (_) { /* private mode */ } m.textContent = 'Working on it…'; ok(yes); }; acts(m, btn('Allow', () => pick(true), 'gold'), btn('Not now', () => pick(false))); });
  }
  async function editorTry(q, m) {
    const U = root.EdUI, L = root.EdAgentLogic, D = root.EdDirector; if (!inEditor || !L || !D) return false;
    const p = L.parse(q), steps = p.matched ? p.steps.filter(L.isEdit) : [];
    if (p.route && !steps.length) {
      if (dlg && dlg.open) dlg.close();
      if (p.route === 'image' && root.EdAIImage) root.EdAIImage.open({ prompt: L.imageIdea(q) }); else { root.EdCreate.ST.view = p.route; U.openTool('genai'); }
      m.textContent = 'Opened it for you.'; return true;
    }
    if (!steps.length && !EDIT.test(q)) return false;
    if (!D.ready()) { m.textContent = 'Add a video to the timeline first, then tell me how it should feel.'; return true; }
    if (steps.length && q.split(/\s+/).length < 9 && !/viral|cinematic|hype|trailer|montage/i.test(q)) { offer(m, { plan: { reply: '', look: steps, cuts: [], moments: [] }, seen: D.sign(), lines: steps.map(L.describe) }); return true; }
    const vision = await visionChoice(m); m.textContent = vision ? 'Watching your frames…' : 'Planning your edit…';
    const made = await D.plan(q, vision);
    if (!made) { m.textContent = 'No edit plan came back. Try saying exactly what should change.'; return true; }
    offer(m, made);
    if (vision && !made.sawPictures) m.append(el('small', { textContent: 'I could not view the frames, so this plan uses light, colour and captions only.' }));
    return true;
  }

  async function ask(raw) {
    const q = String(raw || '').trim(); if (!q || busy) return;
    busy = true; send.disabled = true; input.value = '';
    thread.querySelectorAll('.ga-hello,.idea').forEach((x) => x.remove());
    add('me', q); const m = add('ai', 'Working on it…');
    try {
      if (!inEditor && /\b(edit (my|this|the) video|cut (my|the)|add captions|make it vertical|remove (the )?ums)\b/i.test(q)) {
        m.textContent = 'I do that in the Editor.';
        acts(m, btn('Open the Editor', () => { try { root.localStorage.setItem(PENDING, JSON.stringify({ t: q.slice(0, 400), at: Date.now() })); } catch (_) { /* private mode */ } root.location.href = 'editor-pro.html'; }, 'gold'));
      } else if (!(await editorTry(q, m))) {
        await ready();
        const field = target && target.isConnected && target.value && /\b(this|rewrite|fix|shorten|translate)\b/i.test(q) ? '\n\nText:\n' + target.value.slice(0, 2000) : '';
        history.push({ role: 'user', content: q + field });
        const messages = history.slice(-5);
        while (messages.length > 1 && messages.reduce((n, x) => n + x.content.length, 0) > 5800) messages.splice(0, 2);
        let r; try { r = await root.GenesisAI.complete({ task: 'app-assist', system: SYSTEM, messages }); } catch (e) { history.pop(); throw e; }
        history.push({ role: 'assistant', content: r.text.slice(0, 2500) });
        m.textContent = r.text;
        const put = target && target.isConnected ? target : d.getElementById('prompterScript');
        const copy = btn('Copy', async () => { try { await navigator.clipboard.writeText(r.text); copy.textContent = 'Copied'; } catch (_) { copy.textContent = 'Hold the text to copy'; } });
        acts(m, put && btn(put.id === 'prompterScript' ? 'Use in teleprompter' : 'Put in text box', () => { put.value = put.maxLength > 0 ? r.text.slice(0, put.maxLength) : r.text; put.dispatchEvent(new Event('input', { bubbles: true })); if (dlg) dlg.close(); }, 'gold'), copy);
      }
    } catch (e) { m.textContent = (e && e.message) || 'That did not work. Check your connection and try again.'; }
    busy = false; send.disabled = false; scroll();
    if (spoken) { spoken = false; say(m.firstChild && m.firstChild.textContent); }
  }

  function open() {
    if (!dlg) { dlg = el('dialog', { className: 'ga' }, head(btn('Close', () => dlg.close())), thread, form); dlg.addEventListener('close', () => { if (ear) ear.abort(); hush(); }); dlg.setAttribute('aria-label', 'Genesis AI'); d.body.append(dlg); }
    if (!thread.childElementCount) welcome();
    if (!dlg.open) { dlg.showModal(); dlg.tabIndex = -1; dlg.focus(); }
  }
  root.GenesisAssistant = { open, ask };

  /* every older "Genesis AI" button on the page now opens this one */
  d.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-open-ai]')) { e.preventDefault(); e.stopImmediatePropagation(); open(); } }, true);

  if (inEditor && root.EdUI && root.EdUI.PANELS.agent) {
    const box = el('div', { className: 'ga' }, head(), thread, form);
    root.EdUI.PANELS.agent.build = (body) => { if (!thread.childElementCount) welcome(); body.append(box); const fit = () => { const top = box.getBoundingClientRect().top; if (top > 0) box.style.height = Math.max(260, root.innerHeight - top - 8) + "px"; scroll(); }; root.requestAnimationFrame(fit); root.setTimeout(fit, 400); };
    /* a request typed on the home screen runs once a project is open */
    let wish = ''; try { const j = JSON.parse(root.localStorage.getItem(PENDING) || 'null'); if (j && Date.now() - j.at < 1800000) wish = j.t; root.localStorage.removeItem(PENDING); } catch (_) { /* private mode */ }
    if (wish) { const t = setInterval(() => { if (root.EdUI.S.p) { clearInterval(t); root.EdUI.openTool('agent'); ask(wish); } }, 700); }
  } else if (!inEditor) {
    root.setTimeout(() => { if (d.querySelector('[data-open-ai]')) return; const fab = el('button', { type: 'button', className: 'ga-fab', onclick: open }, el('img', { src: LOGO, alt: '' })); fab.setAttribute('aria-label', 'Genesis AI'); d.body.append(fab); }, 600);
  }
})(window);
