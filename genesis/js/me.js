/* The Me page: profile, takes and shortcuts, friends, private messages and the community room. */
(async () => {
  const user = await window.VS.renderNav('me');
  if (!user) return;
  const $ = (id) => document.getElementById(id);
  const cfg = window.VS.config || {};
  const guest = !!user.guest, cloud = window.VS.auth.mode === 'supabase';
  const who = user.email || 'guest';
  const AV = 'genesis.avatar.v1:' + who, LINE = 'genesis.me.line.v1:' + who, HIDE = 'genesis.greenroom.hidden.v1:' + who;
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

  /* ---------- Profile ---------- */
  let uid = cloud && !guest ? await myId() : '';
  const PUB = 'genesis.avatar.public.v1:' + who;
  function identity() {
    $('meName').textContent = me.name;
    $('meHandle').textContent = guest ? 'Guest, saved on this phone' : (me.username ? '@' + me.username : user.email || '');
    $('meLine').textContent = get(LINE);
    const src = get(AV);
    $('meAv').replaceChildren(window.VS.face(me.name, uid, src));
    $('meNoPhoto').hidden = !src && !get(PUB);
    $('mePublish').hidden = !(uid && src && !get(PUB));
    $('mePhotoNote').textContent = !uid ? 'Your photo stays on this phone.' : (get(PUB) || !src ? 'Friends and people in the community room can see your photo.' : 'Only you can see this photo now.');
  }
  identity();
  // Tap any photo to see it properly; changing it is a separate choice (the pencil).
  function view(face, own) {
    const d = el('dialog', 'hub-view'), pic = face.querySelector('img') || (face.tagName === 'IMG' ? face : null), bar = el('div');
    const big = pic ? el('img') : face.cloneNode(true); if (pic) { big.src = pic.src; big.alt = 'Photo'; }
    const shut = () => { d.close(); d.remove(); };
    const add = (label, fn) => { const b = el('button', '', label); b.type = 'button'; b.addEventListener('click', fn); bar.appendChild(b); };
    if (own) add('\u270e Change', () => { shut(); $('meFile').click(); });
    add('Close', shut); d.append(big, bar); d.addEventListener('cancel', () => d.remove()); d.addEventListener('click', (e) => { if (e.target === d) shut(); });
    document.body.append(d); d.showModal();
  }
  $('meView').addEventListener('click', (e) => { e.stopPropagation(); const f = $('meAv').firstElementChild; if (f) view(f, true); });
  document.addEventListener('click', (e) => { const f = e.target.closest && e.target.closest('.face'); if (f && !f.closest('.hub-view, a, #meView')) view(f, false); });
  async function publish() {
    try { await window.VS.avatar.publish(uid, get(AV)); set(PUB, '1'); identity(); say('meMsg', 'Photo saved. Others can see it now.'); }
    catch (e) { set(PUB, ''); identity(); say('meMsg', e.message, true); }
  }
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
    img.onload = async () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight), c = el('canvas'); c.width = c.height = 256;
      c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 256, 256);
      URL.revokeObjectURL(url); e.target.value = '';
      if (!set(AV, c.toDataURL('image/jpeg', 0.85))) return say('meMsg', 'Could not save that photo. Your storage may be full.', true);
      identity();
      if (uid) { say('meMsg', 'Uploading…'); await publish(); } else say('meMsg', 'Photo saved on this phone.');
    };
    img.onerror = () => { URL.revokeObjectURL(url); e.target.value = ''; say('meMsg', 'That file is not a picture. Choose a photo.', true); };
    img.src = url;
  });
  $('mePublish').addEventListener('click', publish);
  $('meNoPhoto').addEventListener('click', async () => {
    try { if (uid) await window.VS.avatar.unpublish(uid); } catch (e) { return say('meMsg', e.message, true); }
    set(AV, ''); set(PUB, ''); identity(); say('meMsg', 'Photo removed.');
  });

  /* ---------- Rows ---------- */
  function row(list, icon, label, go, note, cls) {
    const link = typeof go === 'string', n = el(link ? 'a' : 'button', 'hub-row ' + (cls || ''));
    if (link) n.href = go; else { n.type = 'button'; n.addEventListener('click', go); }
    n.innerHTML = window.VS.icon(icon, 20);
    n.appendChild(el('span', '', label));
    n.appendChild(el('em', '', note || ''));
    $(list).appendChild(n); return n;
  }
  const takes = row('meWork', 'projects', 'Recordings and projects', 'library.html');
  row('meWork', 'environments', 'Rooms and backgrounds', 'environments.html');
  /* everything the app downloads: progress, Pause, Continue, Remove */
  row('meWork', 'download', 'Downloads', () => window.GenesisDownloads && window.GenesisDownloads.open(), 'Models and voices');
  row('meWork', 'users', 'Live call', 'call.html');
  row('meWork', 'users', 'Teams', 'team.html');
  row('meWork', 'video', 'Review links', 'review.html');
  window.VS.storage.listRecordings().then((r) => { takes.querySelector('em').textContent = r.length || ''; }).catch(() => {});
  if (guest) row('meAccount', 'user', 'Create an account', 'auth.html?next=me.html');
  row('meAccount', 'settings', 'Settings', 'settings.html');
  const planRow = row('meAccount', 'sparkles', 'Plans', 'subscription.html', 'Free');
  row('meAccount', 'users', 'Invite a creator', async () => {
    const url = new URL('landing.html', location.href).href;
    try {
      if (navigator.share) await navigator.share({ title: 'Genesis', text: 'I make studio-style videos on my phone with Genesis.', url });
      else { await navigator.clipboard.writeText(url); say('meInviteMsg', 'Link copied. Paste it in any chat.'); }
    } catch (e) { if (e.name !== 'AbortError') say('meInviteMsg', 'Copy this link: ' + url); }
  });
  row('meAccount', 'logout', guest ? 'Leave guest mode' : 'Sign out', async () => { await window.VS.auth.signOut(); location.href = 'auth.html'; }, '', 'danger');
  rest('subscriptions?select=plan,expires_at&limit=1').then((r) => r && r.ok ? r.json() : []).then((d) => { if (d[0] && d[0].plan !== 'free' && new Date(d[0].expires_at) > new Date()) planRow.querySelector('em').textContent = 'Pro'; }).catch(() => {});

  /* ---------- Chat ---------- */
  const log = $('chatLog');
  let timer = 0, last = '', busy = false;
  const hidden = () => { try { return JSON.parse(get(HIDE) || '[]'); } catch (e) { return []; } };
  function empty(text, link, label) {
    last = ''; log.textContent = '';
    const d = el('div', 'hub-pad'); d.appendChild(el('span', '', text));
    if (link) { const a = el(typeof link === 'string' ? 'a' : 'button', 'hub-btn', label); if (typeof link === 'string') a.href = link; else { a.type = 'button'; a.addEventListener('click', link); } d.appendChild(a); }
    log.appendChild(d);
  }
  // Hidden here at once; saved to the account too, so it follows the person, once the blocks table exists.
  async function block(id) {
    set(HIDE, JSON.stringify(hidden().filter((x) => x !== id).concat(id)));
    const r = await rest('blocks', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ blocked: id }) }).catch(() => null);
    return r && (r.ok || r.status === 409) ? 'Blocked.' : 'Blocked on this device only.';
  }
  function draw(list) {
    const off = hidden(), shown = list.filter((m) => !off.includes(m.user_id));
    const key = shown.map((m) => m.id).join() + '|' + off.length; if (key === last) return;
    if (!shown.length) { empty('No messages yet. Say what you are making today.'); last = key; return; }
    const atEnd = !last || log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    last = key; log.textContent = '';
    shown.forEach((m) => {
      const mine = m.user_id === uid, line = el('div', 'hub-m' + (mine ? ' mine' : '')), box = el('div');
      line.append(window.VS.face(mine ? me.name : m.author_name, m.user_id, mine ? get(AV) : ''), box);
      box.appendChild(el('small', '', (mine ? 'You' : m.author_name) + ' · ' + new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })));
      box.appendChild(el('p', '', m.body));
      const menu = el('div', 'hub-menu'), dots = el('button', 'hub-dots', '\u22ee');
      menu.hidden = true; dots.type = 'button'; dots.setAttribute('aria-label', 'Message options');
      dots.addEventListener('click', () => { menu.hidden = !menu.hidden; });
      box.append(dots, menu);
      const act = (label, fn) => { const b = el('button', '', label); b.type = 'button'; b.addEventListener('click', () => { menu.hidden = true; fn(); }); menu.appendChild(b); };
      if (mine) act('Delete', async () => { const r = await rest('greenroom_messages?id=eq.' + m.id, { method: 'DELETE' }).catch(() => null); if (r && r.ok) load(); else say('chatMsg', 'Could not delete. Try again.', true); });
      else {
        act('Add friend', async () => say('chatMsg', ...await ask('friend_request', { p_other: m.user_id })));
        act('Report', async () => { const r = await rest('greenroom_reports', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ message_id: m.id }) }).catch(() => null); const ok = r && (r.ok || r.status === 409); say('chatMsg', ok ? 'Reported. Thank you.' : 'Could not report. Try again.', !ok); });
        act('Block', async () => { say('chatMsg', await block(m.user_id)); load(); });
      }
      log.appendChild(line);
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
    await load();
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
    const d = el('div', 'hub-card hub-pad'); d.appendChild(el('span', '', text));
    if (label) { const a = el(typeof go === 'string' ? 'a' : 'button', 'hub-btn', label); if (typeof go === 'string') a.href = go; else { a.type = 'button'; a.addEventListener('click', go); } d.appendChild(a); }
    box.appendChild(d);
  }
  function person(f) {
    const li = el('div', 'hub-row'), id = el('span');
    li.appendChild(window.VS.face(f.name, f.other_id));
    id.appendChild(el('b', '', f.name || 'Creator'));
    id.appendChild(el('small', '', (f.username ? '@' + f.username : '') + (f.state === 'outgoing' ? ' · waiting for reply' : '')));
    li.appendChild(id);
    const btn = (label, fn, cls) => { const b = el('button', 'hub-btn ' + (cls || ''), label); b.type = 'button'; b.addEventListener('click', fn); li.appendChild(b); return b; };
    const act = (label, fn, cls) => { const b = btn(label, async () => { b.disabled = true; try { const r = await rpc(fn, { p_other: f.other_id }); if (!r || !r.ok) throw 0; say('friendMsg', ''); await friends(); } catch (e) { b.disabled = false; say('friendMsg', 'That did not work. Try again.', true); } }, cls); };
    if (f.state === 'incoming') { act('Accept', 'friend_accept', 'key'); act('Decline', 'friend_remove'); }
    else if (f.state === 'outgoing') act('Cancel', 'friend_remove');
    else {
      btn('Message', () => openDm(f), 'key');
      const menu = el('div', 'hub-menu'); menu.hidden = true;
      btn('\u22ee', () => { menu.hidden = !menu.hidden; }).setAttribute('aria-label', 'More options');
      const item = (label, fn) => { const b = el('button', 'hub-btn', label); b.type = 'button'; b.addEventListener('click', () => { if (b.textContent === label) { b.textContent = 'Tap to confirm'; return; } fn(); }); menu.appendChild(b); };
      item('Remove friend', async () => { const r = await rpc('friend_remove', { p_other: f.other_id }).catch(() => null); if (r && r.ok) friends(); else say('friendMsg', 'That did not work. Try again.', true); });
      item('Block', async () => { const said = await block(f.other_id); await rpc('friend_remove', { p_other: f.other_id }).catch(() => null); say('friendMsg', said); friends(); });
      li.appendChild(menu);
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
      if (!list.length) return note(me.username ? 'No friends yet. Add someone by username, or share yours.' : 'No friends yet. Set your username with Edit profile above, so friends can add you.');
      const box = $('friendList'); box.textContent = '';
      [['incoming', 'Wants to be friends'], ['friend', 'Friends'], ['outgoing', 'Sent']].forEach(([state, title]) => {
        const some = list.filter((f) => f.state === state); if (!some.length) return;
        const ul = el('div', 'hub-card'); some.forEach((f) => ul.appendChild(person(f)));
        box.append(el('h2', '', title), ul);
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

  /* ---------- Private messages ---------- */
  let dmWith = null, dmTimer = 0, dmLast = '';
  function closeDm() { clearInterval(dmTimer); dmWith = null; $('dm').hidden = true; $('friendHome').hidden = false; }
  async function loadDm() {
    const f = dmWith; if (!f) return;
    const o = encodeURIComponent(f.other_id);
    try {
      const r = await rest('direct_messages?select=id,sender,body,created_at&or=(and(sender.eq.' + uid + ',recipient.eq.' + o + '),and(sender.eq.' + o + ',recipient.eq.' + uid + '))&order=id.desc&limit=100');
      if (!r || !r.ok) throw 0;
      const list = (await r.json()).reverse(); if (dmWith !== f) return;
      const key = f.other_id + list.map((m) => m.id).join(); if (key === dmLast) return; dmLast = key;
      const box = $('dmLog'); box.textContent = '';
      if (!list.length) box.appendChild(el('p', 'mut', 'No messages yet. Say hello.'));
      list.forEach((m) => {
        const mine = m.sender === uid, line = el('div', 'hub-m' + (mine ? ' mine' : '')), b = el('div');
        b.append(el('p', '', m.body), el('small', '', new Date(m.created_at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })));
        line.append(window.VS.face(mine ? me.name : f.name, m.sender, mine ? get(AV) : ''), b); box.appendChild(line);
      });
      box.scrollTop = box.scrollHeight;
    } catch (e) { say('dmMsg', 'Could not load messages. Check your network.', true); }
  }
  function openDm(f) {
    dmWith = f; dmLast = ''; $('friendHome').hidden = true; $('dm').hidden = false; say('dmMsg', ''); $('dmIn').value = '';
    $('dmWho').textContent = f.name || 'Creator'; $('dmLog').textContent = 'Loading messages…';
    loadDm(); clearInterval(dmTimer); dmTimer = setInterval(() => { if (!document.hidden) loadDm(); }, 5000);
  }
  $('dmBack').addEventListener('click', closeDm);
  $('dmForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = $('dmIn').value.trim(), f = dmWith; if (!body || !f) return;
    $('dmSend').disabled = true; say('dmMsg', '');
    const r = await rest('direct_messages', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ recipient: f.other_id, body }) }).catch(() => null);
    if (r && r.ok) { $('dmIn').value = ''; await loadDm(); }
    else { const d = r ? await r.json().catch(() => ({})) : {}; say('dmMsg', /not friends/i.test(d.message || '') ? 'You can only message friends.' : /slow down/i.test(d.message || '') ? 'Slow down a little, then send again.' : 'Not sent. Your message is still here; try again.', true); }
    $('dmSend').disabled = false;
  });

  /* ---------- Tabs ---------- */
  const names = ['you', 'friends', 'chat'];
  function show(name, focus) {
    names.forEach((n) => { const on = n === name, t = $('t-' + n); t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $('p-' + n).hidden = !on; if (on && focus) t.focus(); });
    history.replaceState(null, '', name === 'you' ? location.pathname + location.search : '#' + name);
    closeDm();
    document.querySelector('.hub-me').hidden = name !== 'you';
    if (name === 'friends') friends();
    if (name === 'chat') openChat(); else clearInterval(timer);
  }
  names.forEach((n, i) => {
    $('t-' + n).addEventListener('click', () => show(n));
    $('t-' + n).addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); show(names[(i + d + names.length) % names.length], true); } });
  });
  show(names.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'you');
})();
