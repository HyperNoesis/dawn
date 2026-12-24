/* Step 3.21: the Rejuvini AI chat. The small dark-blue Genesis icon in the tool row opens it (nothing sits in the top bar). You type what you want; it shows a plan in plain
   words, each change with its own tick; you tap Apply; it is one edit, so one Undo. Most requests are understood on this device, instantly and free (s55-agent-logic.js). Only when nothing matches is Claude
   asked, after a clear yes, with text only, and it can only answer with the same checked actions. It never claims to have done something it did not. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdAgentLogic, C = root.EdCaptions, G = root.EdCreate;
  if (!U || !U.PANELS || !L || !G) return;
  const S = U.S, M = U.M, h = U.h, toast = U.toast, PENDING = 'genesis.agent.pending.v1';
  const LOGO = 'assets/rejuvini-logo.svg';
  const ST = { msgs: [], draft: '', thinking: false };
  /* the small white badge with the dark-blue Genesis mark */
  const logo = (px, cls) => h('span', { class: 'ag-chip' + (cls ? ' ' + cls : ''), style: 'width:' + px + 'px;height:' + px + 'px', 'aria-hidden': 'true' }, h('img', { class: 'ag-logo', src: LOGO, alt: '', width: Math.round(px * 0.62), height: Math.round(px * 0.62), draggable: 'false' }));
  const id = () => 'm' + Math.random().toString(36).slice(2, 8);
  const say = (role, tx, extra) => { const m = Object.assign({ id: id(), role, text: tx }, extra || {}); ST.msgs.push(m); return m; };
  const redraw = () => { if (S.tool === 'agent') U.renderSheet(); };

  /* the clips a plan changes: the selected clip, else every video or picture on an unlocked track */
  function targets() {
    if (!S.p) return { clips: [], scope: '' };
    const f = U.selClip && U.selClip(); if (f && f.c && (f.c.type === 'video' || f.c.type === 'image')) return { clips: [f.c], scope: 'the selected clip' };
    const out = []; S.p.tracks.forEach((t) => { if (!t.locked) t.clips.forEach((c) => { if ((c.type === 'video' || c.type === 'image') && !c.cap) out.push(c); }); });
    return { clips: out, scope: out.length === 1 ? 'your clip' : 'all ' + out.length + ' clips' };
  }
  const hasMedia = () => !!(S.p && S.p.tracks.some((t) => t.clips.some((c) => c.type === 'video' || c.type === 'image')));

  function planMessage(parsed, lead) {
    const edits = parsed.steps.filter(L.isEdit), route = parsed.route;
    const tg = targets();
    if (edits.length && !hasMedia() && edits.some((s) => s.act !== 'ratio' && s.act !== 'capstyle')) {
      return say('bot', 'Add a video to the timeline first, then I can change it.' + (route ? ' I can still open ' + L.VIEWS[route].name + ' for you.' : ''), route ? { plan: { steps: [], route, state: 'route' } } : null);
    }
    const lines = edits.map(L.describe);
    const pic = route === 'image' && !edits.length;
    return say('bot', lead || (edits.length ? 'Here is the plan. Nothing changes until you tap Apply.' : pic ? 'I can make that with AI Image (Beta). It opens with your words filled in, and nothing is sent until you tap Make.' : 'Opening ' + L.VIEWS[route].name + ' for you.'),
      { plan: { text: parsed.text ? L.imageIdea(parsed.text) : '', steps: edits, route, lines, off: {}, scope: edits.some((s) => ['filter', 'adjust', 'volume', 'mute', 'fade'].includes(s.act)) ? tg.scope : '', state: edits.length ? 'ready' : 'route' } });
  }

  async function send(raw) {
    const tx = String(raw || '').trim(); if (!tx || ST.thinking) return; ST.draft = ''; say('user', tx.slice(0, 400));
    const p = L.parse(tx);
    if (p.intent === 'help') { say('bot', L.HELP); redraw(); return; }
    if (p.intent === 'thanks') { say('bot', 'Anytime. Tell me what to change next.'); redraw(); return; }
    if (p.intent === 'undo') { const last = ST.msgs.slice().reverse().find((x) => x.plan && x.plan.state === 'done'); if (last && S.hist.u.length === last.plan.depth) { undo(last); say('bot', 'Done. That change is undone.'); } else say('bot', 'There is nothing of mine to undo here. The Undo button in the Editor still works for anything else.'); redraw(); return; }
    if (p.matched) { planMessage(p); redraw(); return; }
    if (p.unsupported) { say('bot', L.HONEST_NO); redraw(); return; }
    ST.thinking = true; redraw();
    let r = null;
    const prompt = L.aiPrompt(tx, L.facts(S.p, { selected: !!(U.selClip && U.selClip()) }));
    try { r = await G.ask('assist', prompt, 'your message, your last few chat lines and a short summary of the project settings (shape, length, clip count)', { messages: L.buildMessages(ST.msgs.slice(0, -1), prompt) }); } catch (_) { r = null; }
    ST.thinking = false;
    const a = r && L.parseAiReply(r.json);
    if (!a) { say('bot', L.HELP); redraw(); return; }
    if (a.steps.length || a.route) { const m = planMessage({ steps: a.steps, route: a.route }, (a.reply ? a.reply + ' ' : '') + 'Nothing changes until you tap Apply.'); if (m && a.ideas.length) m.ideas = a.ideas; } else { const m = say('bot', a.reply || L.HELP); if (a.ideas.length) m.ideas = a.ideas; }
    redraw();
  }

  function apply(m) {
    const pl = m.plan; if (!pl || pl.state !== 'ready' || !S.p) return;
    const picked = pl.steps.filter((_, i) => !(pl.off && pl.off[i])); if (!picked.length) { toast('Tick at least one change.'); return; }
    const before = M.snap(S.p), tg = targets(); const res = L.applySteps({ M, C, t: S.eng && typeof S.eng.t === 'number' ? S.eng.t : 0 }, S.p, picked, tg.clips);
    if (res.changed) { S.hist.push(before); M.tidy(S.p); U.changed(); if (picked.some((s) => s.act === 'ratio')) U.fitStage(); pl.depth = S.hist.u.length; pl.state = 'done'; toast('Done. Undo is at the top if you change your mind.'); }
    else { pl.state = 'nochange'; }
    pl.notes = res.notes; redraw();
  }
  function undo(m) { const pl = m.plan, b = document.getElementById('btnUndo'); if (pl && pl.state === 'done' && S.hist.u.length === pl.depth && b) { b.click(); pl.state = 'undone'; redraw(); } }
  function openView(view, text) { if (view === 'image' && root.EdAIImage) { root.EdAIImage.open({ prompt: text || '' }); return; } G.ST.view = view; G.ST.note = ''; U.openTool('genai'); }

  function planCard(m) {
    const pl = m.plan; if (!pl) return null;
    const ready = pl.state === 'ready', many = (pl.lines || []).length > 1, off = pl.off || (pl.off = {});
    const rows = (pl.lines || []).map((x, i) => h('li', { class: ready && many ? 'ag-tk' : null },
      ready && many ? h('label', null, h('input', { type: 'checkbox', checked: off[i] ? null : true, 'data-step': String(i), 'aria-label': x, onchange: (e) => { if (e.target.checked) delete off[i]; else off[i] = true; redraw(); } }), h('span', null, x)) : x));
    const out = [];
    if (rows.length) out.push(h('ul', { class: 'ag-steps' + (ready && many ? ' ticks' : '') }, rows), pl.scope ? h('p', { class: 'ag-scope' }, 'Applies to ' + pl.scope + '.') : null);
    const btns = [], nOn = (pl.steps || []).filter((_, i) => !off[i]).length;
    if (ready) btns.push(h('button', { class: 'btn key', type: 'button', 'data-act': 'ag-apply', onclick: () => apply(m) }, nOn < pl.steps.length ? 'Apply ' + nOn + ' of ' + pl.steps.length : 'Apply'), h('button', { class: 'btn', type: 'button', 'data-act': 'ag-skip', onclick: () => { pl.state = 'skipped'; redraw(); } }, 'Not now'));
    if (pl.state === 'done') { out.push(h('p', { class: 'ag-ok' }, 'Applied as one edit.')); if (S.hist.u.length === pl.depth) btns.push(h('button', { class: 'btn', type: 'button', 'data-act': 'ag-undo', onclick: () => undo(m) }, 'Undo')); }
    if (pl.state === 'nochange') out.push(h('p', { class: 'ag-note' }, 'Nothing needed changing.'));
    if (pl.state === 'undone') out.push(h('p', { class: 'ag-note' }, 'Undone.'));
    if (pl.state === 'skipped') out.push(h('p', { class: 'ag-note' }, 'Skipped. Nothing changed.'));
    (pl.notes || []).forEach((n) => out.push(h('p', { class: 'ag-note' }, n)));
    if (pl.route && pl.state !== 'skipped' && pl.state !== 'ready') btns.push(h('button', { class: 'btn' + (pl.state === 'route' ? ' key' : ''), type: 'button', 'data-act': 'ag-open', 'data-view': pl.route, onclick: () => openView(pl.route, pl.text) }, 'Open ' + L.VIEWS[pl.route].name));
    if (pl.route && pl.state === 'ready') out.push(h('p', { class: 'ag-note' }, L.VIEWS[pl.route].name + ' opens after you apply.'));
    if (btns.length) out.push(h('div', { class: 'ag-btns' }, btns));
    return h('div', { class: 'ag-plan' }, out);
  }

  function build(body) {
    body.classList.add('ag'); const A = G.ST.ai;
    if (!A || Date.now() - G.ST.aiAt > 30000) { G.ST.aiAt = Date.now(); G.aiState().then(redraw, redraw); }
    const ready = !!(A && A.ready);
    body.append(h('header', { class: 'ag-head' }, logo(34), h('div', null, h('b', null, 'Rejuvini AI'), h('span', null, ready ? 'Ready. Most things run on your device.' : 'Works on your device. Claude is off for now.'))));
    const ideas = L.suggest(L.facts(S.p, { selected: !!(U.selClip && U.selClip()) }), { used: ST.msgs.filter((x) => x.role === 'user').map((x) => x.text) });
    const list = h('div', { class: 'ag-list', role: 'log', 'aria-live': 'polite' });
    if (!ST.msgs.length) {
      list.append(h('div', { class: 'ag-empty' }, h('b', null, 'What should I do with your video?'), h('span', null, 'Say it in your own words. I show a plan first, and you can always Undo.')),
        h('div', { class: 'ag-chips' }, ideas.map((q) => h('button', { class: 'chip', type: 'button', 'data-quick': q, onclick: () => send(q) }, q))));
    }
    const lastBot = ST.msgs.length ? ST.msgs.map((x) => x.role).lastIndexOf('bot') : -1;
    ST.msgs.forEach((m, i) => list.append(h('div', { class: 'ag-msg ' + m.role }, m.role === 'bot' ? logo(22, 'dot') : null, h('div', { class: 'ag-bubble' }, h('p', null, m.text), planCard(m),
      m.ideas && m.ideas.length && i === lastBot && !ST.thinking ? h('div', { class: 'ag-chips small ideas' }, m.ideas.map((q) => h('button', { class: 'chip', type: 'button', 'data-idea': q, onclick: () => send(q) }, q))) : null))));
    if (ST.thinking) list.append(h('div', { class: 'ag-msg bot' }, logo(22, 'dot'), h('div', { class: 'ag-bubble' }, h('p', { class: 'ag-think' }, 'Thinking…'))));
    body.append(list);
    const inp = h('input', { class: 'txt ag-in', type: 'text', maxlength: 400, placeholder: 'Tell Rejuvini what to do', 'aria-label': 'Message for Rejuvini AI', value: ST.draft, 'data-ag': 'input', enterkeyhint: 'send',
      oninput: (e) => { ST.draft = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); send(ST.draft); } } });
    body.append(h('div', { class: 'ag-bar' }, inp, h('button', { class: 'ag-send', type: 'button', 'data-act': 'ag-send', 'aria-label': 'Send', onclick: () => send(ST.draft) }, '↑')));
    if (ST.msgs.length && ideas.length) body.append(h('div', { class: 'ag-chips small' }, ideas.slice(0, 3).map((q) => h('button', { class: 'chip', type: 'button', onclick: () => send(q) }, q))));
    body.append(h('button', { class: 'ag-all', type: 'button', 'data-act': 'ag-all', onclick: () => { G.ST.view = 'hub'; U.openTool('genai'); } }, 'All Rejuvini AI tools'));
    setTimeout(() => { if (list.scrollIntoView && ST.msgs.length) { const last = list.children[list.children.length - 1]; last && last.scrollIntoView && last.scrollIntoView({ block: 'nearest' }); } }, 0);
  }
  U.PANELS.agent = { title: () => 'Rejuvini AI', keep: true, build };

  /* the tool row and the clip menu: "Rejuvini AI" now opens the chat; the five tools sit one tap away inside it */
  const ROOT = U.kit && U.kit.ROOT;
  if (ROOT) { const i = ROOT.findIndex((r) => r[0] === 'genai'); if (i >= 0) ROOT[i] = ['agent', 'Rejuvini AI', 'sparkles']; else ROOT.splice(Math.max(0, ROOT.findIndex((r) => r[0] === 'captions') + 1), 0, ['agent', 'Rejuvini AI', 'sparkles']); }
  U.hooks.clipActions.push((c, out) => { out.forEach((o) => { if (o[0] === 'genai') { o[0] = 'agent'; } }); });
  U.hooks.afterTools.push(() => {
    const bar = document.getElementById('tools'); if (!bar || !bar.querySelectorAll) return;
    bar.querySelectorAll('.tool').forEach((b) => { if (/Rejuvini AI/.test(b.textContent || '')) { const ic = b.querySelector('.ic'); if (ic && !ic.querySelector('img')) { ic.innerHTML = '<span class="ag-chip"><img class="ag-logo" src="' + LOGO + '" width="14" height="14" alt="" draggable="false"></span>'; b.classList.add('ag-tool'); } b.classList.toggle('on', S.tool === 'agent'); } });
  });
  /* There is no Genesis button in the Editor's top bar any more: the small badge in the tool row (and the clip menu) is the way in. */
  { const old = document.getElementById && document.getElementById('btnAgent'); if (old && old.remove) old.remove(); }

  /* a request typed in the Rejuvini AI sheet (beside Library) waits here until a project is open, then runs once */
  function pending() { try { const j = JSON.parse(localStorage.getItem(PENDING) || 'null'); return j && j.t && Date.now() - j.at < 1800000 ? j : null; } catch (_) { return null; } }
  function takePending() { const j = pending(); if (!j) { try { localStorage.removeItem(PENDING); } catch (_) { /* private mode */ } return false; } if (!S.p) return null; try { localStorage.removeItem(PENDING); } catch (_) { /* private mode */ } U.openTool('agent'); send(j.t); return true; }
  if (pending()) { let told = false, n = 0; const tm = setInterval(() => { n++; const r = takePending(); if (r !== null || n > 1500) clearInterval(tm); else if (!told && n > 3) { told = true; toast('Open or start a project and Genesis will do what you asked.'); } }, 700); }

  root.EdAgent = { ST, send, apply, undo, targets, planMessage };
})(window);
