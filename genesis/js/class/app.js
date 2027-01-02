/* Genesis Classroom 2.1: list, create, join, roster, leave, remove, archive. The database enforces every rule.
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
  let open = params.get('c') || '', invite = (params.get('join') || '').slice(0, 20);

  const ok = (r) => { if (r.error) throw r.error; return r.data; };
  // One action at a time; the database's refusal is shown as it is.
  async function run(button, work) {
    if (button) button.disabled = true;
    say('');
    try { await work(); await draw(); } catch (e) { say(e.message || 'That did not work. Check your network.'); }
    if (button) button.disabled = false;
  }
  function go(id) { open = id; invite = ''; history.pushState(null, '', 'class.html' + (id ? '?c=' + encodeURIComponent(id) : '')); }
  const button = (text, fn, cls) => el('button', { type: 'button', className: cls || '', textContent: text, onclick: (e) => fn(e.target) });
  // Destructive buttons ask twice.
  const sure = (text, work) => button(text, (b) => { if (b.textContent === text) b.textContent = 'Tap again to confirm'; else run(b, work); });
  function form(fields, label, work) {
    const inputs = fields.map((f) => el('input', Object.assign({ autocomplete: 'off', ariaLabel: f.placeholder }, f)));
    const send = el('button', { className: 'primary', textContent: label });
    return el('form', { onsubmit: (e) => { e.preventDefault(); run(send, () => work(inputs.map((i) => i.value.trim()))); } }, ...inputs, send);
  }
  async function join(code) {
    const id = ok(await sb.rpc('join_class', { code }));
    if (!id) throw new Error('No open class has that code.');
    go(id);
  }

  async function list(app) {
    const rows = ok(await sb.from('classes').select('*').order('archived').order('created_at', { ascending: false }));
    $('title').textContent = 'Classes';
    if (invite) app.append(el('h2', { textContent: 'You were invited' }), button('Join class', (b) => run(b, () => join(invite)), 'primary'));
    if (!rows.length) app.append(el('p', { textContent: 'No classes yet. Create one, or join with a code from your teacher.' }));
    rows.forEach((c) => app.append(el('a', { className: 'card', href: 'class.html?c=' + c.id, textContent: c.name, onclick: (e) => { e.preventDefault(); run(null, async () => go(c.id)); } },
      el('small', { textContent: [c.section, c.owner === me ? 'You teach' : 'Student', c.archived ? 'Archived' : ''].filter(Boolean).join(' · ') }))));
    app.append(el('h2', { textContent: 'Join a class' }), form([{ placeholder: 'Class code', required: true, maxLength: 20, autocapitalize: 'off' }], 'Join', ([code]) => join(code)));
    app.append(el('h2', { textContent: 'Create a class' }), form([{ placeholder: 'Class name', required: true, maxLength: 80 }, { placeholder: 'Section (optional)', maxLength: 40 }], 'Create',
      async ([class_name, class_section]) => go(ok(await sb.rpc('create_class', { class_name, class_section })))));
  }

  async function one(app) {
    const c = ok(await sb.from('classes').select('*').eq('id', open).maybeSingle());
    if (!c) { $('title').textContent = 'Classes'; say('This class is not available to you.'); return; }
    const people = ok(await sb.rpc('class_roster', { cid: c.id })), teaching = c.owner === me;
    $('title').textContent = c.name;
    app.append(el('small', { textContent: [c.section, c.archived ? 'Archived: nobody new can join' : ''].filter(Boolean).join(' · ') }));
    if (teaching && !c.archived) {
      const link = location.origin + location.pathname + '?join=' + c.join_code;
      app.append(el('h2', { textContent: 'Class code' }), el('div', { className: 'card', textContent: c.join_code }),
        el('div', { className: 'tools' }, button('Copy invite link', () => navigator.clipboard.writeText(link).then(() => say('Link copied'), () => say(link)), 'primary'),
          sure('New code', async () => ok(await sb.rpc('reset_class_code', { cid: c.id })))));
    }
    app.append(el('h2', { textContent: 'People (' + people.length + ')' }));
    people.forEach((p) => app.append(el('div', { className: 'row' },
      el('span', { textContent: p.name + (p.user_id === me ? ' (you)' : '') + (p.role === 'teacher' ? ' · teacher' : '') }),
      teaching && p.role === 'student' ? sure('Remove', async () => ok(await sb.from('class_members').delete().eq('class_id', c.id).eq('user_id', p.user_id))) : null)));
    app.append(el('div', { className: 'tools' }, teaching
      ? sure(c.archived ? 'Restore class' : 'Archive class', async () => ok(await sb.from('classes').update({ archived: !c.archived }).eq('id', c.id)))
      : sure('Leave class', async () => { ok(await sb.from('class_members').delete().eq('class_id', c.id).eq('user_id', me)); go(''); })));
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
