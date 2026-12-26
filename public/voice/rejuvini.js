/* "Rejuvini" inside The District: hears its name, shows the sphere and talks. Same ears, orb and voice as Genesis Home. */
(function (root) {
  'use strict';
  const d = root.document, Speech = root.SpeechRecognition || root.webkitSpeechRecognition, BACKUP = 'genesis.ai.wake.backup';
  let ear = null, mic = null, denied = false, netDown = 0, open = false, fetching = null;
  const stored = () => { try { return root.localStorage.getItem(BACKUP) === '1'; } catch (_) { return false; } };
  const offline = () => root.navigator.onLine === false || Date.now() < netDown;
  /* Android chimes each time its speech service starts, so once the phone can listen by itself it does: silently */
  const local = () => stored() && (!Speech || offline() || /Android/i.test(root.navigator.userAgent));
  const el = (tag, cls, text) => { const n = d.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const SEE = 'district.rejuvini.see', LOWER = 'district.rejuvini.lower', BEST = 'district.rejuvini.best';
  const VOICES = ['gemini-4-live', 'gemini-3.8-live', 'gemini-3.8-live-extended-thinking'];
  const read = (k) => { try { return root.localStorage.getItem(k); } catch (_) { return null; } };
  const keep = (k, v) => { try { root.localStorage.setItem(k, v); } catch (_) { /* private mode */ } };
  const FRIEND = 'Forget the video app: the person is playing The District, a 3D town with parkour races (Rift Run), a drift circuit and a co-op sanctuary. You are their gaming friend. Talk the way a close friend does over your shoulder: relaxed, quick, funny when it fits, honest when they are throwing it away. Never use stock phrases or repeat yourself; "bro" now and then, not every line. One short line at a time. You get pictures of their game: coach from what you actually see (line, drift, jumps, obstacles, what to do next). Never invent what you cannot see. Keys: WASD move, Space jump, C slide, Shift dash, E portal.';
  const NUDGE = '(Automatic check, not the player speaking. From the latest picture, give one very short useful tip or reaction. Do not mention this message.)';
  const style = el('style');
  /* nothing exists on screen until it is called; then only a small light at the side that lets the game through */
  style.textContent = '.rj{position:fixed;right:10px;top:38%;z-index:2147481500;display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none;font:600 12px system-ui,sans-serif;color:#eef2fc;text-shadow:0 1px 3px #000;text-align:right}'
    + '.rj button{pointer-events:auto;cursor:pointer;background:transparent;border:0;padding:0;color:inherit;font:inherit}.rj-orb{width:96px;height:96px}.rj-orb canvas{width:100%;height:100%;display:block}'
    + '.rj-line{max-width:190px}.rj-line:empty{display:none}.rj-line button{margin-left:8px;min-width:24px;min-height:24px}';
  d.head.append(style);

  /* a picture of the game, taken just after a frame is drawn */
  function frame(done) {
    root.requestAnimationFrame(() => {
      const src = Array.from(d.querySelectorAll('canvas')).filter((c) => !c.closest('.rj')).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (!src || !src.width) return;
      try { const k = Math.min(1, 640 / Math.max(src.width, src.height)), cv = el('canvas'); cv.width = Math.round(src.width * k); cv.height = Math.round(src.height * k); cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height); done(cv.toDataURL('image/jpeg', 0.6).split(',')[1]); } catch (_) { /* not drawable */ }
    });
  }

  async function call(first) {
    if (open) return;
    open = true; quiet();
    let handle = null, orbFx = null, idle = 0, eyes = 0, ticks = 0, last = Date.now();
    const box = el('div', 'rj'), orb = el('button', 'rj-orb'), line = el('div', 'rj-line');
    orb.type = 'button'; orb.setAttribute('aria-label', 'Rejuvini. Tap to send away.'); line.setAttribute('aria-live', 'polite');
    const done = () => { if (!box.isConnected) return; root.clearTimeout(idle); root.clearInterval(eyes); if (handle) handle.stop(); if (orbFx) orbFx.remove(); box.remove(); open = false; };
    orb.onclick = done; box.append(orb, line); d.body.append(box); orbFx = root.GenesisOrb.make(box, orb, { edge: false });
    const see = () => {
      if (!handle || d.hidden) return;
      ticks++;
      frame((data) => { if (handle) handle.see(data); });
      if (handle.busy()) last = Date.now(); else if (ticks > 2 && Date.now() - last > 15000) { last = Date.now(); handle.say(NUDGE); }
    };
    const watch = () => { if (!eyes) eyes = root.setInterval(see, 2500); };
    function askToSee() {
      if (read(SEE) === '1') { watch(); return; }
      if (read(SEE) === '0') return;
      const yes = el('button', '', 'Yes'), no = el('button', '', '×'); yes.type = no.type = 'button'; no.setAttribute('aria-label', 'No');
      yes.onclick = () => { keep(SEE, '1'); line.textContent = ''; watch(); }; no.onclick = () => { keep(SEE, '0'); line.textContent = ''; };
      line.replaceChildren('Want me watching your run? Frames go to Google Gemini.', yes, no);
    }
    function lower(name) {
      const rank = VOICES.indexOf(name), best = read(BEST) === null ? NaN : Number(read(BEST));
      if (rank < 0) return;
      if (!(best <= rank)) { keep(BEST, String(rank)); return; }
      if (rank === best || read(LOWER) === new Date().toDateString()) return;
      const x = el('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = () => { keep(LOWER, new Date().toDateString()); line.textContent = ''; };
      line.replaceChildren('A lighter model has the mic for now.', x);
    }
    await root.GenesisVoice.start({
      first,
      started: (h) => { if (box.isConnected) handle = h; else h.stop(); },
      model: (name) => { askToSee(); lower(name); },
      level: (v) => orbFx.level(v),
      state: (t, mode) => {
        orb.dataset.mode = mode; root.clearTimeout(idle);
        /* words only when something is wrong */
        if (mode === 'idle') { line.textContent = t; idle = root.setTimeout(done, 6000); }
      },
      heard: (t) => { last = Date.now(); if (/\b(bye|go away|that'?s enough|stop talking)\b/i.test(t)) done(); },
      said: () => {}, turn: () => {}, end: done,
      token: async () => {
        const t = root.districtToken && await root.districtToken();
        const fail = (code, message) => Object.assign(new Error(message), { code });
        if (!t) throw fail('sign_in', 'Sign in, and I am right here.');
        const r = await root.fetch('/api/voice/live', { method: 'POST', signal: AbortSignal.timeout(30000), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify({ context: FRIEND }) });
        const j = await r.json().catch(() => null);
        if (r.status === 401) throw fail('sign_in', 'Sign in, and I am right here.');
        if (!r.ok || !j || !j.ok) throw fail((j && j.code) || 'failed', (j && j.error) || 'Voice did not start.');
        return j.sessions;
      }
    });
  }
  function quiet() { if (ear) ear.abort(); if (mic) mic.stop(); }
  function cloud() {
    if (!Speech || ear) return;
    const w = new Speech(); ear = w; w.lang = 'en-NG'; w.continuous = true; w.interimResults = true; w.maxAlternatives = 5;
    let timer = 0, rest = '';
    w.onresult = (e) => {
      const n = e.results.length, r = e.results[n - 1], all = Array.from(r, (x) => x.transcript);
      if (n > 1) all.push(e.results[n - 2][0].transcript + ' ' + r[0].transcript);
      const hit = all.map((t) => root.GenesisWake.match(t)).find((x) => x !== null);
      if (hit === undefined) return;
      rest = hit;
      if (!timer) timer = root.setTimeout(() => call(rest.split(/\s+/).length > 2 ? rest : ''), r.isFinal ? 0 : 350);
    };
    w.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') denied = true; if (e.error === 'network') netDown = Date.now() + 30000; };
    w.onend = () => { if (ear === w) ear = null; root.setTimeout(wake, 150); };
    try { w.start(); } catch (_) { ear = null; }
  }
  function wake() {
    if (!root.GenesisWake || d.hidden || open || denied) { quiet(); return; }
    if (!local()) { if (mic && mic.state() !== 'off') mic.stop(); cloud(); return; }
    if (ear) ear.abort();
    if (!mic) mic = root.GenesisWake.create({ heard: (rest) => call(rest), wanted: () => local() && !open && !d.hidden });
    mic.start();
  }
  function prepare() {
    const c = root.navigator.connection;
    if (fetching || stored() || offline() || (c && (c.saveData || (c.effectiveType && c.effectiveType !== '4g')))) return;
    fetching = root.GenesisWake.download((s) => { if (s === 'ready') { try { root.localStorage.setItem(BACKUP, '1'); } catch (_) { /* private mode */ } } });
  }
  d.addEventListener('pointerdown', () => {
    if (!denied) { wake(); return; }
    const q = root.navigator.permissions && root.navigator.permissions.query({ name: 'microphone' });
    if (q) q.then((p) => { if (p.state !== 'denied') { denied = false; wake(); } }).catch(() => {});
  }, true);
  root.addEventListener('online', () => { netDown = 0; });
  root.setInterval(wake, 1200);
  root.setTimeout(prepare, 15000);
})(window);
