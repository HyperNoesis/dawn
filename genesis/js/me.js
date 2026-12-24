/* The Me page: profile, takes and shortcuts, the shared chat room, and Light Hop. */
(async () => {
  const user = await window.VS.renderNav('me');
  if (!user) return;
  const $ = (id) => document.getElementById(id);
  const cfg = window.VS.config || {};
  const guest = !!user.guest, cloud = window.VS.auth.mode === 'supabase';
  const who = user.email || 'guest';
  const AV = 'genesis.avatar.v1:' + who, LINE = 'genesis.me.line.v1:' + who, BEST = 'genesis.lighthop.best.v1:' + who, HIDE = 'genesis.greenroom.hidden.v1:' + who;
  const get = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const set = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); return true; } catch (e) { return false; } };
  const say = (id, text, bad) => { const m = $(id); m.textContent = text; m.classList.toggle('bad', !!bad); };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const me = { name: user.name || 'Creator', username: user.username || '' };

  async function rest(path, opts) {   // same pattern as profile.html: no second Supabase client
    if (!cloud || guest) return null;
    const t = await window.VS.auth.getAccessToken(); if (!t) return null;
    return fetch(cfg.supabaseUrl + '/rest/v1/' + path, Object.assign({}, opts, { headers: Object.assign({ apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, (opts && opts.headers) || {}) }));
  }
  async function myId() {
    try { const t = await window.VS.auth.getAccessToken(); return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (e) { return ''; }
  }

  /* ---------- Mirror ---------- */
  for (let i = 0; i < 12; i++) { const b = el('i'); b.style.setProperty('--a', i * 30 + 'deg'); $('meBulbs').appendChild(b); }
  function identity() {
    $('meName').textContent = me.name;
    $('meHandle').textContent = guest ? 'Guest, saved on this device' : (me.username ? '@' + me.username : user.email || '');
    $('meLine').textContent = get(LINE);
    const src = get(AV), box = $('meAv'); box.textContent = '';
    if (src) { const i = el('img'); i.alt = ''; i.src = src; box.appendChild(i); }
    else box.textContent = me.name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
    $('meNoPhoto').hidden = !src;
  }
  identity();
  const editing = (on) => { $('meForm').hidden = !on; $('meEdit').hidden = on; };
  $('meEdit').addEventListener('click', () => { $('meNameIn').value = me.name; $('meUserIn').value = me.username; $('meLineIn').value = get(LINE); $('meUserRow').hidden = !cloud || guest; $('meNameIn').readOnly = guest; say('meMsg', ''); editing(true); (guest ? $('meLineIn') : $('meNameIn')).focus(); });
  $('meCancel').addEventListener('click', () => { editing(false); $('meEdit').focus(); });
  $('meForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('meNameIn').value.trim(), uname = $('meUserIn').value.trim().replace(/^@+/, '').toLowerCase();
    if (!name) return say('meMsg', 'Add a name first.', true);
    if (cloud && !guest && uname && !/^[a-z0-9_]{3,20}$/.test(uname)) return say('meMsg', 'Username: 3 to 20 letters, numbers or underscore.', true);
    $('meSave').disabled = true;
    try {
      set(LINE, $('meLineIn').value.trim());
      if (!guest && name !== me.name) { await window.VS.auth.updateProfile(name); me.name = name; }
      if (cloud && !guest && uname && uname !== me.username) {
        if (await window.VS.auth.isUsernameAvailable(uname) === false) throw new Error('That username is taken.');
        const r = await rest('profiles?id=eq.' + await myId(), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ username: uname }) });
        if (!r || !r.ok) throw new Error('Could not save the username. Try another one.');
        me.username = uname;
      }
      identity(); editing(false); say('meMsg', 'Saved.');
    } catch (err) { say('meMsg', err.message || 'Could not save. Check your network and try again.', true); }
    $('meSave').disabled = false;
  });
  $('meFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight), c = el('canvas'); c.width = c.height = 256;
      c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 256, 256);
      if (set(AV, c.toDataURL('image/jpeg', 0.85))) { identity(); say('meMsg', 'Photo saved on this device.'); }
      else say('meMsg', 'Could not save that photo. Your storage may be full.', true);
      URL.revokeObjectURL(url); e.target.value = '';
    };
    img.onerror = () => { URL.revokeObjectURL(url); e.target.value = ''; say('meMsg', 'That file is not a picture. Choose a photo.', true); };
    img.src = url;
  });
  $('meNoPhoto').addEventListener('click', () => { set(AV, ''); identity(); say('meMsg', 'Photo removed.'); });

  /* ---------- Shortcuts ---------- */
  function row(list, icon, label, go, note, cls) {
    const li = el('li'), link = typeof go === 'string', n = el(link ? 'a' : 'button', cls);
    if (link) n.href = go; else { n.type = 'button'; n.addEventListener('click', go); }
    n.innerHTML = window.VS.icon(icon, 20);
    n.appendChild(el('span', '', label));
    if (note) n.appendChild(el('small', '', note));
    li.appendChild(n); $(list).appendChild(li); return n;
  }
  row('meTools', 'audio', 'Audio studio', 'audio.html');
  row('meTools', 'users', 'Live call', 'call.html');
  row('meTools', 'environments', 'Rooms and backgrounds', 'environments.html');
  if (guest) row('meAccount', 'user', 'Create an account', 'auth.html?next=me.html');
  const planRow = row('meAccount', 'sparkles', 'Plans', 'subscription.html', 'Free');
  row('meAccount', 'settings', 'Settings', 'settings.html');
  row('meAccount', 'palette', 'Appearance', () => window.VS.openAppearance && window.VS.openAppearance());
  row('meAccount', 'users', 'Invite a creator', async () => {
    const url = new URL('landing.html', location.href).href;
    try {
      if (navigator.share) await navigator.share({ title: 'Genesis', text: 'I make studio-style videos on my phone with Genesis.', url });
      else { await navigator.clipboard.writeText(url); say('meInviteMsg', 'Link copied. Paste it in any chat.'); }
    } catch (e) { if (e.name !== 'AbortError') say('meInviteMsg', 'Copy this link: ' + url); }
  });
  row('meAccount', 'logout', guest ? 'Leave guest mode' : 'Sign out', async () => { await window.VS.auth.signOut(); location.href = 'auth.html'; }, '', 'danger');
  rest('subscriptions?select=plan,expires_at&limit=1').then((r) => r && r.ok ? r.json() : []).then((d) => { if (d[0] && d[0].plan !== 'free' && new Date(d[0].expires_at) > new Date()) planRow.querySelector('small').textContent = 'Pro'; }).catch(() => {});

  /* ---------- Takes and bulbs ---------- */
  (async () => {
    try {
      const recs = await window.VS.storage.listRecordings();
      const week = recs.filter((r) => Date.now() - new Date(r.createdAt).getTime() < 7 * 864e5).length;
      [...$('meBulbs').children].forEach((b, i) => b.classList.toggle('on', i < week));
      $('meLit').textContent = week ? week + (week === 1 ? ' take' : ' takes') + ' this week lit your mirror.' : 'Record a take to light your first bulb.';
      $('meStats').textContent = recs.length ? recs.length + (recs.length === 1 ? ' recording' : ' recordings') + ', ' + week + ' this week.' : '';
      const box = $('meTakes');
      if (!recs.length) box.appendChild(el('p', '', 'Your recordings will show here. Press Record a take to make the first.'));
      recs.slice(0, 3).forEach((r) => {
        const a = el('a'); a.href = 'take.html?id=' + encodeURIComponent(r.id);
        const th = el('span'); if (r.meta && r.meta.thumb) th.style.backgroundImage = 'url("' + String(r.meta.thumb).replace(/"/g, '') + '")';
        a.append(th, el('b', '', (r.meta && (r.meta.title || r.meta.environment)) || 'Recording'));
        box.appendChild(a);
      });
      if (recs.length > 3) { const a = el('a', '', 'All recordings'); a.href = 'library.html'; a.className = 'me-btn'; box.after(a); }
    } catch (e) { $('meStats').textContent = 'Could not read your recordings. Nothing was changed. Reload to try again.'; }
  })();

  /* ---------- Chat ---------- */
  const log = $('chatLog');
  let uid = '', timer = 0, last = '', busy = false;
  const hidden = () => { try { return JSON.parse(get(HIDE) || '[]'); } catch (e) { return []; } };
  function empty(text, link, label) {
    last = ''; log.textContent = '';
    const d = el('div', 'empty'); d.appendChild(el('span', '', text));
    if (link) { const a = el(typeof link === 'string' ? 'a' : 'button', 'me-btn', label); if (typeof link === 'string') a.href = link; else { a.type = 'button'; a.addEventListener('click', link); } d.appendChild(a); }
    log.appendChild(d);
  }
  function draw(list) {
    const off = hidden(), shown = list.filter((m) => !off.includes(m.user_id));
    const key = shown.map((m) => m.id).join() + '|' + off.length; if (key === last) return;
    if (!shown.length) { empty('No messages yet. Say what you are making today.'); last = key; return; }
    const atEnd = !last || log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    last = key; log.textContent = '';
    shown.forEach((m) => {
      const mine = m.user_id === uid, box = el('div', 'me-m' + (mine ? ' mine' : ''));
      box.appendChild(el('small', '', (mine ? 'You' : m.author_name) + ' · ' + new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })));
      box.appendChild(el('p', '', m.body));
      const menu = el('div', 'me-menu'), dots = el('button', 'me-dots', '\u22ee');
      menu.hidden = true; dots.type = 'button'; dots.setAttribute('aria-label', 'Message options');
      dots.addEventListener('click', () => { menu.hidden = !menu.hidden; });
      box.append(dots, menu);
      const act = (label, fn) => { const b = el('button', '', label); b.type = 'button'; b.addEventListener('click', () => { menu.hidden = true; fn(); }); menu.appendChild(b); };
      if (mine) act('Delete', async () => { const r = await rest('greenroom_messages?id=eq.' + m.id, { method: 'DELETE' }).catch(() => null); if (r && r.ok) load(); else say('chatMsg', 'Could not delete. Try again.', true); });
      else {
        act('Add friend', async () => say('chatMsg', ...await ask('friend_request', { p_other: m.user_id })));
        act('Report', async () => { const r = await rest('greenroom_reports', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ message_id: m.id }) }).catch(() => null); const ok = r && (r.ok || r.status === 409); say('chatMsg', ok ? 'Reported. Thank you.' : 'Could not report. Try again.', !ok); });
        act('Block', () => { set(HIDE, JSON.stringify(hidden().concat(m.user_id))); say('chatMsg', 'Blocked on this device.'); load(); });
      }
      log.appendChild(box);
    });
    if (atEnd) log.scrollTop = log.scrollHeight;
  }
  async function load() {
    if (busy) return; busy = true;
    try {
      const r = await rest('greenroom_messages?select=id,user_id,author_name,body,created_at&order=id.desc&limit=50');
      if (!r) { $('chatForm').hidden = true; empty('Sign in again to open the chat.', 'auth.html?next=me.html', 'Sign in'); }
      else if (r.status === 404) { $('chatForm').hidden = true; empty('Chat is not switched on yet. The Genesis team needs to finish setting it up.'); clearInterval(timer); }
      else if (!r.ok) throw new Error(String(r.status));
      else { $('chatForm').hidden = false; draw((await r.json()).reverse()); }
    } catch (e) { $('chatForm').hidden = true; empty('Could not load messages. Check your network.', load, 'Try again'); }
    busy = false;
  }
  async function openChat() {
    clearInterval(timer);
    if (guest) return empty('Chat needs an account, so people know who is talking.', 'auth.html?next=me.html', 'Create an account');
    if (!cloud) return empty('Chat needs online accounts, which are not set up on this copy of Genesis.');
    if (!last) empty('Loading messages…');
    uid = await myId(); await load();
    clearInterval(timer);
    if (!$('p-chat').hidden) timer = setInterval(() => { if (!document.hidden) load(); }, 6000);
  }
  $('chatForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = $('chatIn').value.trim(); if (!body) return;
    $('chatSend').disabled = true; say('chatMsg', '');
    try {
      const r = await rest('greenroom_messages', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ body }) });
      if (!r || !r.ok) { const d = r ? await r.json().catch(() => ({})) : {}; throw new Error(/slow down/i.test(d.message || '') ? 'Slow down a little, then send again.' : 'Not sent. Your message is still here; try again.'); }
      $('chatIn').value = ''; await load(); log.scrollTop = log.scrollHeight;
    } catch (err) { say('chatMsg', err.message === 'Failed to fetch' ? 'Not sent. Check your network and try again.' : err.message, true); }
    $('chatSend').disabled = false;
  });

  /* ---------- Friends ---------- */
  const ANSWER = { sent: 'Friend request sent.', friends: 'You are now friends.', already: 'Already sent, or already friends.', not_found: 'No one has that username. Check the spelling.', self: 'That is your own username.', limit: 'Too many requests waiting. Cancel some first.' };
  let friendsReady = cloud && !guest;
  const rpc = (fn, args) => rest('rpc/' + fn, { method: 'POST', body: JSON.stringify(args || {}) });
  async function ask(fn, args) {   // returns [message, isProblem]
    try {
      const r = await rpc(fn, args); if (!r || !r.ok) throw 0;
      const code = await r.json(); friends();
      return [ANSWER[code] || 'Done.', !['sent', 'friends'].includes(code)];
    } catch (e) { return ['That did not work. Check your network and try again.', true]; }
  }
  function note(text, label, go) {
    const box = $('friendList'); box.textContent = '';
    const d = el('div', 'me-empty'); d.appendChild(el('span', '', text));
    if (label) { const a = el(typeof go === 'string' ? 'a' : 'button', 'me-btn', label); if (typeof go === 'string') a.href = go; else { a.type = 'button'; a.addEventListener('click', go); } d.appendChild(a); }
    box.appendChild(d);
  }
  function person(f) {
    const li = el('li'), id = el('span', 'me-who');
    li.appendChild(el('i', 'me-face', (f.name || '?').trim().charAt(0).toUpperCase()));
    id.appendChild(el('b', '', f.name || 'Creator'));
    id.appendChild(el('small', '', (f.username ? '@' + f.username : '') + (f.state === 'outgoing' ? ' · waiting for reply' : '')));
    li.appendChild(id);
    const btn = (label, fn, cls) => { const b = el('button', 'me-btn ' + (cls || ''), label); b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; try { const r = await rpc(fn, { p_other: f.other_id }); if (!r || !r.ok) throw 0; say('friendMsg', ''); await friends(); } catch (e) { b.disabled = false; say('friendMsg', 'That did not work. Try again.', true); } }); li.appendChild(b); };
    if (f.state === 'incoming') { btn('Accept', 'friend_accept', 'me-btn--people'); btn('Decline', 'friend_remove'); }
    else if (f.state === 'outgoing') btn('Cancel', 'friend_remove');
    else {   // removing a friend takes two taps
      const b = el('button', 'me-btn', 'Remove'); b.type = 'button';
      b.addEventListener('click', async () => { if (b.textContent === 'Remove') { b.textContent = 'Tap to confirm'; return; } const r = await rpc('friend_remove', { p_other: f.other_id }).catch(() => null); if (r && r.ok) friends(); else say('friendMsg', 'That did not work. Try again.', true); });
      li.appendChild(b);
    }
    return li;
  }
  async function friends() {
    const form = $('friendForm');
    form.hidden = true; $('friendShare').hidden = true;
    if (guest) return note('Friends need an account, so people can find you.', 'Create an account', 'auth.html?next=me.html');
    if (!friendsReady) return note('Friends are not available on this copy of Genesis yet.');
    try {
      const r = await rpc('friend_list');
      if (!r) return note('Sign in again to see your friends.', 'Sign in', 'auth.html?next=me.html');
      if (r.status === 404) { friendsReady = false; return note('Friends are not switched on yet. The Genesis team needs to finish setting it up.'); }
      if (!r.ok) throw 0;
      const list = await r.json();
      form.hidden = false; $('friendShare').hidden = !me.username;
      const waiting = list.filter((f) => f.state === 'incoming').length;
      $('friendBadge').textContent = waiting; $('friendBadge').hidden = !waiting;
      if (!list.length) return note(me.username ? 'No friends yet. Add someone by username, or share yours.' : 'No friends yet. Set your username with Edit profile on the You tab, so friends can add you.');
      const box = $('friendList'); box.textContent = '';
      [['incoming', 'Wants to be friends'], ['friend', 'Friends'], ['outgoing', 'Sent']].forEach(([state, title]) => {
        const some = list.filter((f) => f.state === state); if (!some.length) return;
        const ul = el('ul', 'me-list me-people'); some.forEach((f) => ul.appendChild(person(f)));
        box.append(el('h3', '', title), ul);
      });
    } catch (e) { note('Could not load friends. Check your network.', 'Try again', friends); }
  }
  $('friendForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = $('friendIn').value.trim().replace(/^@+/, '').toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(u)) return say('friendMsg', 'Type a username: 3 to 20 letters, numbers or underscore.', true);
    $('friendSend').disabled = true;
    const [text, bad] = await ask('friend_add', { p_username: u });
    say('friendMsg', text, bad); if (!bad) $('friendIn').value = '';
    $('friendSend').disabled = false;
  });
  $('friendShare').addEventListener('click', async () => {
    const text = 'Add me on Genesis: @' + me.username;
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); say('friendMsg', 'Copied. Paste it in any chat.'); } }
    catch (e) { if (e.name !== 'AbortError') say('friendMsg', 'Your username is @' + me.username); }
  });
  // The profiles table is what friends search, so it wins over the copy saved at sign-up.
  if (cloud && !guest) myId().then((id) => rest('profiles?select=username&id=eq.' + id)).then((r) => r && r.ok ? r.json() : []).then((d) => { if (d[0] && d[0].username) { me.username = d[0].username; identity(); } }).catch(() => {}).then(() => { if (friendsReady) friends(); });   // then show any waiting request on the tab

  /* ---------- Light Hop ---------- */
  const G = window.VSLightHop, cv = $('gCanvas'), ctx = cv.getContext('2d');
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let game = G.create(), running = false, raf = 0, prev = 0, flash = 0, takes = 0;
  let best = +get(BEST) || 0; $('gBest').textContent = best;
  function fit() {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    const d = Math.min(2, window.devicePixelRatio || 1); cv.width = r.width * d; cv.height = r.height * d;
    ctx.setTransform(cv.width / G.W, 0, 0, cv.height / G.H, 0, 0); paint();
  }
  const circle = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); };
  function paint() {
    ctx.fillStyle = '#0c0c0d'; ctx.fillRect(0, 0, G.W, G.H);
    ctx.save(); ctx.translate(0, game.cam);
    const a = game.from, b = game.to, p = G.spark(game);
    const cone = ctx.createLinearGradient(0, b.y - 120, 0, b.y);   // the stage light marks where to go
    cone.addColorStop(0, 'rgba(214,173,112,0)'); cone.addColorStop(1, 'rgba(214,173,112,.22)');
    ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(b.x - 8, b.y - 120); ctx.lineTo(b.x + 8, b.y - 120); ctx.lineTo(b.x + G.radius(game.hops), b.y); ctx.lineTo(b.x - G.radius(game.hops), b.y); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#d6ad70'; circle(b.x, b.y, G.radius(game.hops)); ctx.stroke();
    ctx.fillStyle = '#d6ad70'; circle(b.x, b.y, 7); ctx.fill();
    ctx.strokeStyle = '#3a3a40'; circle(a.x, a.y, G.ORBIT); ctx.stroke();
    ctx.fillStyle = '#8f8b83'; circle(a.x, a.y, 7); ctx.fill();
    if (!game.flying && game.hops < 3) { ctx.setLineDash([3, 7]); ctx.strokeStyle = '#8f8b83'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(game.angle) * 70, p.y + Math.sin(game.angle) * 70); ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle = '#fff6e4'; ctx.shadowColor = '#d6ad70'; ctx.shadowBlur = 16; circle(p.x, p.y, 8); ctx.fill(); ctx.shadowBlur = 0;
    if (flash > 0 && !calm) { ctx.strokeStyle = 'rgba(255,246,228,' + flash + ')'; circle(a.x, a.y, G.ORBIT + (1 - flash) * 30); ctx.stroke(); }
    ctx.restore();
  }
  function hud() { $('gScore').textContent = game.score; $('gCombo').textContent = game.streak > 1 ? 'Streak ' + game.streak : ''; }
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.033, (now - prev) / 1000 || 0); prev = now;
    const ev = G.step(game, dt);
    const goal = 340 - game.from.y; game.cam = calm ? goal : game.cam + (goal - game.cam) * Math.min(1, dt * 9);
    flash = Math.max(0, flash - dt * 3);
    if (ev === 'catch' || ev === 'perfect') { hud(); if (ev === 'perfect') flash = 1; if (navigator.vibrate) navigator.vibrate(ev === 'perfect' ? 18 : 8); }
    paint();
    if (ev === 'miss') return end();
    raf = requestAnimationFrame(frame);
  }
  function overlay(title, text, button) { $('gTitle').textContent = title; $('gText').textContent = text; $('gStart').textContent = button; $('gOver').hidden = false; }
  function end() {
    running = false;
    const record = game.score > best; if (record) { best = game.score; set(BEST, String(best)); $('gBest').textContent = best; }
    overlay('Cut!', (record ? 'New best: ' : 'You scored ') + game.score + ' from ' + game.hops + (game.hops === 1 ? ' hop.' : ' hops.'), 'Another take');
  }
  function play(resume) {
    if (!resume) { game = G.create(); takes++; }
    hud(); $('gOver').hidden = true; running = true; prev = performance.now(); cv.focus({ preventScroll: true }); raf = requestAnimationFrame(frame);
  }
  function pause() {
    if (!running) return;
    running = false; cancelAnimationFrame(raf); overlay('Paused', 'Your take is waiting.', 'Resume');
  }
  $('gStart').addEventListener('click', () => play($('gStart').textContent === 'Resume'));
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (running) G.tap(game); });
  cv.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); if (running) G.tap(game); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('resize', fit);

  /* ---------- Tabs ---------- */
  const names = ['you', 'friends', 'chat', 'play'];
  function show(name, focus) {
    names.forEach((n) => { const on = n === name, t = $('t-' + n); t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $('p-' + n).hidden = !on; if (on && focus) t.focus(); });
    history.replaceState(null, '', name === 'you' ? location.pathname + location.search : '#' + name);
    $('mainContent').classList.toggle('on-stage', name !== 'you');
    window.scrollTo(0, 0);
    if (name === 'friends') friends();
    if (name === 'chat') openChat(); else clearInterval(timer);
    if (name === 'play') fit(); else pause();
  }
  names.forEach((n, i) => {
    $('t-' + n).addEventListener('click', () => show(n));
    $('t-' + n).addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); show(names[(i + d + names.length) % names.length], true); } });
  });
  show(names.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'you');
})();
