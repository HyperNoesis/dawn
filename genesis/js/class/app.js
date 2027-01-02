/* Genesis Classroom: classes, stream, class call, people, age check. The database enforces every rule.
   Names and class titles go in with textContent only. */
(async function () {
  'use strict';
  const $ = (id) => document.getElementById(id), say = (t) => { $('msg').textContent = t || ''; };
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
  const cfg = (window.VS && window.VS.config) || {};
  if (!window.supabase) return say('Classes need an online account, which is not set up here.');
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const session = (await sb.auth.getSession()).data.session;
  if (!session) { say('Sign in, then open this page or your class link again.'); $('app').append(el('a', { href: 'auth.html', textContent: 'Sign in' })); return; }
  const me = session.user.id, params = new URLSearchParams(location.search);
  let open = params.get('c') || '', invite = (params.get('join') || '').slice(0, 20), tab = 'stream', underAge = false;

  const ok = (r) => { if (r.error) throw r.error; return r.data; };
  // One action at a time; the database's refusal is shown as it is.
  async function run(button, work) {
    if (button) button.disabled = true;
    say('');
    try { await work(); await draw(); } catch (e) { say(e.message || 'That did not work. Check your network.'); }
    if (button) button.disabled = false;
  }
  function go(id) { open = id; invite = ''; tab = 'stream'; history.pushState(null, '', 'class.html' + (id ? '?c=' + encodeURIComponent(id) : '')); }
  const button = (text, fn, cls) => el('button', { type: 'button', className: cls || '', textContent: text, onclick: (e) => fn(e.currentTarget) });
  const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  // Destructive buttons ask twice.
  const sure = (text, work, cls) => button(text, (b) => { if (b.textContent === text) b.textContent = 'Tap again to confirm'; else run(b, work); }, cls);
  function form(fields, label, work, cls = 'primary') {
    const inputs = fields.map((f) => { const { tag, ...props } = f; return el(tag || 'input', Object.assign({ autocomplete: 'off', ariaLabel: f.placeholder }, props)); });
    const send = el('button', { className: cls, textContent: label });
    return el('form', { onsubmit: (e) => { e.preventDefault(); run(send, () => work(inputs.map((i) => (i.type === 'file' ? i.files[0] : i.value.trim())))); } }, ...inputs, send);
  }
  const fold = (label, body) => el('details', {}, el('summary', { textContent: label }), body);
  async function join(code) {
    const id = ok(await sb.rpc('join_class', { code }));
    if (!id) throw new Error('No open class has that code.');
    go(id);
  }

  function ageGate(app) {
    if (underAge) return app.append(el('p', { textContent: 'Classes are for people 18 and older for now. The rest of Genesis is still yours to use.' }));
    app.append(el('p', { textContent: 'Classes are for adults for now. How old are you?' }), el('div', { className: 'tools' },
      button('I am 18 or older', (x) => run(x, async () => ok(await sb.from('class_adults').insert({}))), 'primary'),
      button('I am under 18', (x) => run(x, async () => { underAge = true; }))));
  }

  async function list(app) {
    const rows = ok(await sb.from('classes').select('*').order('archived').order('created_at', { ascending: false }));
    $('title').textContent = 'Classes';
    if (!ok(await sb.from('class_adults').select('user_id')).length) return ageGate(app);
    if (invite) app.append(el('h2', { textContent: 'You were invited' }), button('Join class', (b) => run(b, () => join(invite)), 'primary'));
    if (!rows.length) app.append(el('p', { textContent: 'No classes yet. Join with your teacher’s code, or start your own below.' }));
    const box = el('div', { className: rows.length ? 'list' : '' });
    app.append(box);
    rows.forEach((c) => box.append(el('a', { className: 'item', href: 'class.html?c=' + c.id, onclick: (e) => { e.preventDefault(); run(null, async () => go(c.id)); } },
      el('span', {}, el('b', { textContent: c.name }), el('small', { textContent: [c.section, c.owner === me ? 'You teach' : '', c.archived ? 'Archived' : ''].filter(Boolean).join(', ') })), el('span', { className: 'quiet', textContent: '›' }))));
    app.append(el('h2', { textContent: 'Join a class' }), form([{ placeholder: 'Class code', required: true, maxLength: 20, autocapitalize: 'off' }], 'Join', ([code]) => join(code), invite ? '' : 'primary'));
    app.append(fold('Create a class', form([{ placeholder: 'Class name', required: true, maxLength: 80 }, { placeholder: 'Section (optional)', maxLength: 40 }], 'Create',
      async ([class_name, class_section]) => go(ok(await sb.rpc('create_class', { class_name, class_section }))), '')));
  }

  async function one(app) {
    const c = ok(await sb.from('classes').select('*').eq('id', open).maybeSingle());
    if (!c) { $('title').textContent = 'Classes'; say('This class is not available to you.'); return; }
    const people = ok(await sb.rpc('class_roster', { cid: c.id })), teaching = c.owner === me;
    $('title').textContent = c.name;
    app.append(el('small', { textContent: [c.section, c.archived ? 'Archived' : ''].filter(Boolean).join(', ') }));
    const seg = (id, text) => { const x = button(text, () => { tab = id; run(null, async () => {}); }); x.setAttribute('aria-pressed', String(tab === id)); return x; };
    app.append(el('div', { className: 'tabs' }, seg('stream', 'Stream'), seg('people', 'People (' + people.length + ')')));
    if (tab === 'stream') return stream(app, c, people, teaching);
    if (teaching && !c.archived) {
      const link = location.origin + location.pathname + '?join=' + c.join_code;
      app.append(el('h2', { textContent: 'Class code' }), el('p', { textContent: c.join_code }),
        el('div', { className: 'tools' }, button('Copy invite link', () => navigator.clipboard.writeText(link).then(() => say('Link copied'), () => say(link)), 'primary'),
          sure('New code', async () => ok(await sb.rpc('reset_class_code', { cid: c.id })))));
    }
    const box = el('div', { className: 'list' });
    app.append(el('h2', { textContent: 'In this class' }), box);
    people.forEach((p) => box.append(el('div', { className: 'item' },
      el('span', { textContent: p.name + (p.user_id === me ? ' (you)' : '') + (p.role === 'teacher' ? ' · teacher' : '') }),
      teaching && p.role === 'student' ? sure('Remove', async () => ok(await sb.from('class_members').delete().eq('class_id', c.id).eq('user_id', p.user_id))) : null)));
    app.append(el('div', { className: 'tools' }, teaching
      ? sure(c.archived ? 'Restore class' : 'Archive class', async () => ok(await sb.from('classes').update({ archived: !c.archived }).eq('id', c.id)))
      : sure('Leave class', async () => { ok(await sb.from('class_members').delete().eq('class_id', c.id).eq('user_id', me)); go(''); })));
  }

  /* ---- Class call ---- */
  function calendar(c) {
    const stamp = (d) => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, ''), start = new Date(c.live_at);
    const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Genesis//Classes//EN', 'BEGIN:VEVENT', 'UID:' + c.id + '-' + stamp(start) + '@genesis', 'DTSTAMP:' + stamp(Date.now()),
      'DTSTART:' + stamp(start), 'DTEND:' + stamp(+start + 3600000), 'SUMMARY:' + c.name.replace(/([\\;,])/g, '\\$1').replace(/[\r\n]+/g, ' '),
      'URL:' + new URL('class.html?c=' + c.id, location.href).href, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: 'class.ics' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function liveCard(c, teaching) {
    const next = c.live_at && Date.parse(c.live_at) > Date.now() - 3600000;
    const card = el('section', { className: 'live' }, el('strong', { textContent: next ? 'Next class: ' + when(c.live_at) : 'Class call' }),
      el('small', { textContent: 'Calls are not recorded.' }),
      button(teaching ? 'Start class' : 'Join live', (x) => run(x, async () => { const code = ok(await sb.rpc('class_live', { cid: c.id })); if (!code) throw new Error('This class is closed.'); location.href = 'live.html?room=' + encodeURIComponent(code); }), 'primary'));
    if (next) card.append(button('Add to calendar', () => calendar(c)));
    if (teaching) card.append(fold('Set the next class time', form([{ type: 'datetime-local', placeholder: 'Next class time', required: true }], 'Set time',
      async ([t]) => ok(await sb.from('classes').update({ live_at: new Date(t).toISOString() }).eq('id', c.id)), '')));
    return card;
  }

  /* ---- Stream ---- */
  async function stream(app, c, people, teaching) {
    const posts = ok(await sb.from('posts').select('*, post_comments(*)').eq('class_id', c.id).order('created_at', { ascending: false }).order('created_at', { referencedTable: 'post_comments' }).limit(50));
    const name = (id) => (people.find((p) => p.user_id === id) || {}).name || 'Former member';
    const drop = (table, row) => (teaching || row.author === me ? sure('Delete', async () => ok(await sb.from(table).delete().eq('id', row.id)), 'plain') : null);
    if (!c.archived) app.append(liveCard(c, teaching));
    if (teaching) app.append(el('div', { className: 'tools' }, button(c.students_can_post ? 'Students can post: on' : 'Students can post: off',
      (x) => run(x, async () => ok(await sb.from('classes').update({ students_can_post: !c.students_can_post }).eq('id', c.id))), 'plain')));
    if (!c.archived && (teaching || c.students_can_post)) {
      app.append(fold('Write an announcement', form([
        { tag: 'textarea', placeholder: 'Write an announcement', required: true, maxLength: 4000 },
        { type: 'url', placeholder: 'Link (optional, https)', pattern: 'https://.*', maxLength: 500 },
        { type: 'file', placeholder: 'File (optional, up to 20 MB)' }], 'Post', async ([body, link, file]) => {
        const row = { class_id: c.id, body, link: link || null };
        if (file) {
          if (file.size > 20971520) throw new Error('That file is over 20 MB.');
          row.file_path = c.id + '/' + crypto.randomUUID() + '-' + file.name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);
          row.file_name = file.name.slice(-200);
          ok(await sb.storage.from('class').upload(row.file_path, file));
        }
        ok(await sb.from('posts').insert(row));
      })));
    }
    if (!posts.length) app.append(el('p', { className: 'quiet', textContent: 'Nothing posted yet. Announcements and materials show up here.' }));
    posts.forEach((p) => {
      const post = el('article', { className: 'post' }, el('b', { textContent: name(p.author) }), el('small', { textContent: '  ' + when(p.created_at) }), el('p', { className: 'body', textContent: p.body }));
      if (p.link) post.append(el('p', {}, el('a', { href: p.link, target: '_blank', rel: 'noopener noreferrer', textContent: p.link })));
      if (p.file_path) post.append(button(p.file_name || 'File', (x) => run(x, async () => { location.href = ok(await sb.storage.from('class').createSignedUrl(p.file_path, 60, { download: p.file_name || true })).signedUrl; })));
      p.post_comments.forEach((m) => post.append(el('div', { className: 'comment' }, el('small', { textContent: name(m.author) }), el('p', { textContent: m.body }), drop('post_comments', m))));
      const reply = form([{ placeholder: 'Reply', required: true, maxLength: 2000 }], 'Send', async ([body]) => ok(await sb.from('post_comments').insert({ post_id: p.id, body })), '');
      reply.className = 'reply';
      post.append(reply, el('div', {}, drop('posts', p)));
      app.append(post);
    });
  }

  async function draw() {
    const app = el('div');
    await (open ? one : list)(app);
    $('app').replaceChildren(app);
  }
  $('back').onclick = (e) => { if (!open) return; e.preventDefault(); run(null, async () => go('')); };
  window.onpopstate = () => { open = new URLSearchParams(location.search).get('c') || ''; run(null, async () => {}); };
  run(null, async () => {});
})();
