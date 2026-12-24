/* Genesis AI, new face: a breathing core that shows which engine answered, an engine picker with automatic backup,
   one-tap actions, a clear fallback when the cloud fails, and a floating button in the Editor. Edits still go plan -> Apply -> Undo. */
(function (root) {
  'use strict';
  const U = root.EdUI, A = root.EdAgent; if (!U || !U.PANELS.agent || !A || U.PANELS.agent.fresh) return;
  const S = U.S, h = U.h, d = root.document, KEY = 'genesis.ai.engine';
  const ENGINES = [
    ['auto', 'Auto', 'Recommended. Tries the next engine if one fails.'],
    ['cloudflare', 'Cloudflare GLM', 'First in line on Auto.'],
    ['gemini', 'Gemini Flash-Lite', 'Light and quick, for simple asks.'],
    ['groq', 'Groq GPT-OSS 120B', 'The largest model, for harder questions.']
  ];
  const nameOf = (id) => (ENGINES.find((e) => e[0] === id) || ENGINES[0])[1];
  let pick = 'auto', open = false, last = null, error = '';
  try { pick = root.localStorage.getItem(KEY) || 'auto'; } catch (_) { /* private mode */ }
  const redraw = () => { if (S.tool === 'agent') U.renderSheet(); };

  function hook() {
    const G = root.GenesisAI; if (!G || G.engines) return; G.engines = true;
    const complete = G.complete;
    G.complete = async function (o) {
      const real = o.fetch || root.fetch.bind(root); let got = null;
      const f = async (url, init) => {
        const body = JSON.parse(init.body); if (pick !== 'auto') body.prefer = pick;
        const r = await real(url, Object.assign({}, init, { body: JSON.stringify(body) }));
        try { got = await r.clone().json(); } catch (_) { got = null; }
        return r;
      };
      try { const r = await complete(Object.assign({}, o, { fetch: f })); error = ''; last = { by: got && got.provider, failed: (got && got.failed) || [], left: r.remainingToday }; return r; }
      catch (e) { error = (e && e.message) || 'AI did not answer.'; throw e; }
      finally { setTimeout(redraw, 0); }
    };
  }

  const css = d.createElement('style');
  css.textContent = `
.ag{--gold:#E2B86B;gap:14px}
.ag-head{display:none}
#sheet:has(.ag){height:72dvh!important;max-height:72dvh!important}
.ag .ag-bar{position:static;margin:0;padding:0;background:none;order:9}
.ag>.ag-chips,.ag>.ag-all{order:10}
.gx-hero{display:flex;gap:14px;align-items:center;padding:16px;border-radius:24px 24px 8px 24px;background:linear-gradient(135deg,#17389A,#0B1224 75%);color:#fff}
.gx-core{flex:none;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;background:#0B1224;border:2px solid var(--gold);animation:gxb 2.8s ease-in-out infinite}
.gx-core img{width:34px;height:34px}
@keyframes gxb{0%,100%{box-shadow:0 0 0 0 rgba(226,184,107,.55)}50%{box-shadow:0 0 0 10px rgba(226,184,107,0)}}
.gx-hero h2{margin:0;font-size:23px;line-height:1.1}.gx-hero p{margin:4px 0 0;font-size:13px;opacity:.85}
.gx-engine{display:flex;justify-content:space-between;align-items:center;min-height:48px;padding:0 16px;border-radius:14px;border:1px solid var(--gold);background:none;color:inherit;font:600 14px system-ui;cursor:pointer}
.gx-list{display:flex;flex-direction:column;gap:6px}
.gx-list button{min-height:52px;text-align:left;padding:8px 14px;border-radius:12px;border:1px solid rgba(128,128,128,.35);background:none;color:inherit;font:inherit;cursor:pointer}
.gx-list button[aria-checked=true]{border:2px solid var(--gold);background:rgba(226,184,107,.14)}
.gx-list b{display:block;font-size:14px}.gx-list span{font-size:12px;opacity:.75}
.gx-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.gx-grid button{min-height:56px;padding:10px 12px;border-radius:14px;border:0;background:rgba(108,151,245,.16);color:inherit;font:600 14px system-ui;text-align:left;cursor:pointer}
.gx-grid button:first-child{grid-column:1/-1;background:var(--gold);color:#17150F;font-size:16px}
.gx-warn{padding:12px 14px;border-radius:14px;border-left:4px solid var(--gold);background:rgba(226,184,107,.12);font-size:13px;line-height:1.45}
.gx-fab{position:fixed;right:12px;bottom:calc(150px + env(safe-area-inset-bottom,0px));z-index:30;display:flex;align-items:center;gap:8px;min-height:52px;padding:0 18px 0 8px;border-radius:26px;border:2px solid #E2B86B;background:#0F2F87;color:#fff;font:700 14px system-ui;cursor:pointer;animation:gxb 2.8s ease-in-out infinite}
.gx-fab[hidden]{display:none}.gx-fab img{width:28px;height:28px;border-radius:50%;background:#0B1224;padding:4px}
@media (prefers-reduced-motion:reduce){.gx-core,.gx-fab{animation:none}}`;
  d.head.append(css);
  const logo = () => h('img', { src: 'assets/genesis-logo-atelier.png', alt: '' });

  const build = U.PANELS.agent.build;
  U.PANELS.agent.fresh = true;
  U.PANELS.agent.build = function (body) {
    hook(); build.apply(this, arguments);
    const status = last && last.by ? nameOf(last.by) + ' answered' + (last.failed.length ? ' after ' + last.failed.map(nameOf).join(' and ') + ' failed' : '') + (typeof last.left === 'number' ? '. ' + Math.max(0, last.left) + ' AI requests left today.' : '.') : 'Tell me the change. You approve it before it happens.';
    const hero = h('div', { class: 'gx-hero' }, h('div', { class: 'gx-core' }, logo()), h('div', null, h('h2', null, 'Genesis AI'), h('p', { role: 'status' }, status)));
    const engine = h('button', { class: 'gx-engine', type: 'button', 'aria-expanded': String(open), onclick: () => { open = !open; redraw(); } }, h('span', null, 'Engine: ' + nameOf(pick)), h('span', null, open ? '▴' : '▾'));
    const list = open ? h('div', { class: 'gx-list', role: 'radiogroup', 'aria-label': 'AI engine' }, ENGINES.map(([id, name, line]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === pick), onclick: () => { pick = id; open = false; try { root.localStorage.setItem(KEY, id); } catch (_) { /* private mode */ } redraw(); } }, h('b', null, name), h('span', null, line)))) : null;
    const warn = error ? h('div', { class: 'gx-warn', role: 'alert' }, error + ' The buttons below still work on your phone.') : null;
    const go = (label, say) => h('button', { type: 'button', onclick: () => A.send(say) }, label);
    const grid = !A.ST.msgs.length || error ? h('div', { class: 'gx-grid' }, go('Edit it for me', 'edit it for me'), go('Add captions', 'add captions'), go('Make it vertical', 'make it vertical'), go('Warmer colour', 'make it warmer'), go('Cut ums and pauses', 'remove ums and dead air'), go('Make shorts', 'make shorts from this video')) : null;
    const old = body.querySelector('.ag-empty'); if (old) { const chips = old.parentNode.querySelector('.ag-chips'); if (chips) chips.remove(); old.remove(); }
    const write = root.GenesisAssistant ? h('button', { class: 'gx-engine', type: 'button', onclick: () => root.GenesisAssistant.open() }, 'Write titles, scripts, captions and more') : null;
    const direct = root.EdDirector ? h('button', { class: 'gx-engine', type: 'button', onclick: () => root.EdDirector.open() }, 'Director: describe your edit') : null;
    body.prepend(...[hero, direct, write, engine, list, warn, grid].filter(Boolean));
  };

  const fab = h('button', { class: 'gx-fab', type: 'button', 'aria-label': 'Open Genesis AI', onclick: () => U.openTool('agent') }, logo(), 'Ask AI');
  fab.hidden = true; d.body.append(fab);
  root.setInterval(() => { fab.hidden = !S.p || !!S.tool || !!d.querySelector('dialog[open]'); }, 400);
  redraw();
})(window);
