/* 3.21: template gallery (F565), search and categories (F566), save with locked layers (F564). Logic is in s56-tpl-logic.js. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdTplLogic, V = root.EdVersions; if (!U || !L || !V) return;
  const { h, S, M, Store, I, toast } = U, $ = U.$, st = { q: '', cat: 'All' }, draft = { cat: 'Vlog', lock: false };
  const all = async () => L.builtins(M).concat(V.BUILTIN, await Store.listTemplates().catch(() => [])).map(L.normalise);

  function thumb(t) {
    const p = String(t.ratio || '9:16').split(':').map(Number), r = p[0] && p[1] ? p[0] / p[1] : 0.5625, w = r >= 1 ? 64 : Math.round(64 * r), ht = r >= 1 ? Math.round(64 / r) : 64;
    const bars = (t.slots || []).slice(0, 6).map((s) => h('i', { style: 'flex:' + Math.max(1, s.dur) + ';border-radius:2px;background:' + (s.type === 'image' ? '#3F7A5A' : '#3A5A8C') }));
    return h('div', { 'aria-hidden': 'true', style: 'flex:none;display:flex;gap:2px;padding:3px;border-radius:6px;background:#0C0C0D;width:' + w + 'px;height:' + ht + 'px' }, bars.length ? bars : h('i', { style: 'flex:1;border-radius:2px;background:#8C5A3C' }));
  }
  async function use(t, m) {
    const name = await U.askText('Project name', t.name); if (!name) return;
    const clean = Object.assign({}, t); delete clean.mine; const p = V.fromTemplate(clean, name), locked = L.applyLocks(p, M);
    await Store.putProject(p); m.close(); await U.openProject(p, true); S.mediaTab = 'dev'; U.renderSheet();
    toast((t.slots.length ? 'Add ' + t.slots.length + ' clip' + (t.slots.length === 1 ? '' : 's') + ' to fill this template.' : 'Template ready.') + (locked ? ' ' + locked + ' layer' + (locked === 1 ? ' is' : 's are') + ' locked.' : ''));
  }
  function card(t, refresh, getM) {
    const lk = t.locks && t.locks.layers, n = (t.slots || []).length;
    return h('div', { class: 'tplcard', 'data-tpl': t.name, style: 'display:flex;gap:10px;align-items:center;padding:8px;border-radius:10px;background:#1B1B1D' },
      thumb(t),
      h('button', { class: 'tplmain', style: 'flex:1;text-align:left', onclick: () => use(t, getM()) }, h('b', null, t.name),
        h('small', { style: 'display:block' }, [t.ratio, n + ' clip' + (n === 1 ? '' : 's'), (t.layers || []).length + ' text/effects', lk ? 'locked layers' : ''].filter(Boolean).join(' \u00b7 ')), h('small', { class: 'mut' }, t.mine && t.cat === 'Mine' ? 'My template' : t.cat)),
      h('button', { class: 'chip', 'data-act': 'tpl-share', 'aria-label': 'Share ' + t.name + ' as a link', onclick: () => root.EdShare && root.EdShare.share(t) }, 'Share'),
      t.mine ? h('button', { class: 'chip', 'data-act': 'tpl-cat', 'aria-label': 'Change category', onclick: async () => { const o = Object.assign({}, t); delete o.mine; o.cat = L.CATS[(L.CATS.indexOf(t.cat) + 1) % L.CATS.length]; await Store.putTemplate(o); refresh(); } }, 'Category') : '',
      t.mine ? h('button', { class: 'chip', 'aria-label': 'Delete template', onclick: async () => { await Store.delTemplate(t.id); refresh(); } }, I('trash', 16)) : '');
  }
  async function open() {
    let list = await all(), m; const grid = h('div', { class: 'tgrid', style: 'display:grid;gap:8px;max-height:52vh;overflow:auto' }), chips = h('div', { class: 'chips' }), count = h('p', { class: 'mut small', 'aria-live': 'polite' });
    const draw = () => {
      const c = L.counts(list); if (st.cat !== 'All' && !c[st.cat]) st.cat = 'All'; chips.textContent = '';
      ['All'].concat(L.ALL_CATS).forEach((k) => { if (k !== 'All' && !c[k]) return; chips.append(h('button', { class: 'chip' + (st.cat === k ? ' on' : ''), 'data-cat': k, onclick: () => { st.cat = k; draw(); } }, k + ' (' + c[k] + ')')); });
      const r = L.search(list, st.q, st.cat); grid.textContent = ''; r.forEach((t) => grid.append(card(t, refresh, () => m)));
      count.textContent = r.length ? r.length + ' template' + (r.length === 1 ? '' : 's') : 'No templates match. Try another word or category.';
    };
    const refresh = async () => { list = await all(); draw(); };
    const q = h('input', { type: 'search', placeholder: 'Search templates', value: st.q, 'aria-label': 'Search templates', style: 'width:100%;min-height:44px', oninput: () => { st.q = q.value; draw(); } });
    m = U.modal([h('h3', null, 'Template gallery'), h('p', { class: 'mut' }, 'Pick a finished look, then add your own clips. Save your own from the Brand and template tool.'), q, chips, count, grid, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'))]);
    draw();
  }
  const b = $('#btnTpl'); if (b) b.onclick = open;

  /* saving, with a category and optional locked layers, lives in the Brand and template tool */
  const P = U.PANELS && U.PANELS.brand;
  if (P) {
    const orig = P.build;
    P.build = function (body) {
      orig.apply(this, arguments);
      body.append(h('div', null, h('div', { class: 'sect' }, 'Save as template'),
        h('div', { class: 'chips' }, L.CATS.map((c) => h('button', { class: 'chip' + (draft.cat === c ? ' on' : ''), 'data-tpl-cat': c, onclick: () => { draft.cat = c; U.renderSheet(); } }, c))),
        h('div', { class: 'chips' },
          h('button', { class: 'chip' + (draft.lock ? ' on' : ''), 'data-act': 'tpl-lock', 'aria-pressed': String(draft.lock), onclick: () => { draft.lock = !draft.lock; U.renderSheet(); } }, 'Lock text, sticker and effect layers'),
          h('button', { class: 'btn key sm', 'data-act': 'tpl-save', onclick: async () => {
            const n = await U.askText('Template name', S.p.name); if (!n) return; const t = L.makeTemplate(V, S.p, n, draft);
            if (!t.slots.length && !t.layers.length) { toast('Add some clips or text first'); return; }
            await Store.putTemplate(t); toast('Template saved' + (t.locks.layers ? ' with ' + t.locks.layers + ' locked layer' + (t.locks.layers === 1 ? '' : 's') : '') + (t.skipped ? ' (' + t.skipped + ' overlay or audio clip(s) not included)' : ''));
          } }, 'Save template'),
          h('button', { class: 'chip', onclick: open }, 'Open gallery')),
        h('p', { class: 'mut small' }, 'Locked layers sit in their own locked tracks. Whoever uses the template can unlock them with the track lock button.')));
    };
  }
  root.EdTplGallery = { open };
})(window);
