/* Genesis Editor: "Mix" button (W6). Opens the same project as audio lanes in mix.html at the same playhead, and takes a ?t=<seconds> playhead back.
   Uses only EdUI's public surface. Loaded after js/ed/room.js. */
(function (root) {
  'use strict';
  const U = root.EdUI; if (!U) return;
  const S = U.S, h = U.h; let btn = null, pend = null;
  function go() {
    if (!S.p) return; const t = S.eng ? S.eng.t || 0 : 0;
    Promise.resolve(U.Store.putProject(S.p)).catch(() => {}).then(() => { root.location.href = 'mix.html?project=' + encodeURIComponent(S.p.id) + '&t=' + t.toFixed(2); });
  }
  function sync() {
    const ex = root.document.getElementById('btnExport'); if (!ex) return;
    if (!btn) { btn = h('button', { id: 'btnMix', class: 'btn sm', 'aria-label': 'Open in Mix: the same timeline as audio lanes', hidden: true, onclick: go }, 'Mix'); ex.parentNode.insertBefore(btn, ex); }
    let pc = root.document.getElementById('proCount');
    if (!pc) { pc = h('span', { id: 'proCount', class: 'chip pro-count', hidden: true, role: 'status' }); ex.parentNode.insertBefore(pc, ex); }
    const nPro = S.p && S.p.tracks ? S.p.tracks.reduce((n, t) => n + (t.clips || []).filter((c) => c.pro).length, 0) : 0;
    pc.hidden = !nPro; pc.textContent = nPro ? nPro + ' Pro' : ''; if (nPro) pc.setAttribute('aria-label', nPro + ' Pro items in this project');
    btn.hidden = !(S.p && S.p.tracks && S.p.tracks.some((t) => (t.clips || []).some((c) => c.type === 'video' || c.type === 'audio')));
    if (pend != null && S.p && S.eng) { const t = pend; pend = null; S.eng.t = t; try { S.eng.renderAt(t); } catch (_) { /* ignore */ } const sc = root.document.getElementById('tlScroll'); if (sc && S.pps) { sc.scrollLeft = Math.round(t * S.pps); S.lastSet = sc.scrollLeft; } }
  }
  setInterval(sync, 600);
  const bootOrig = U.boot;
  U.boot = function () {
    try { const q = new URLSearchParams(root.location.search), t = parseFloat(q.get('t')); if (q.get('project') && isFinite(t) && t > 0) pend = t; } catch (_) { pend = null; }
    let want = null; try { want = new URLSearchParams(root.location.search).get('sheet'); } catch (_) { want = null; }
    const r = bootOrig.apply(this, arguments);
    if (want === 'audio') { let n = 0; const w = setInterval(() => { if (S.p) { clearInterval(w); try { U.openTool('audio'); } catch (_) { /* ignore */ } } else if (++n > 50) clearInterval(w); }, 100); }
    return r;
  };
  root.EdMixLink = { go, sync };
})(window);
