/* Velocity edits: a speed ramp inside every main-track shot. Each ramp is scaled to average 1x, so shot lengths,
   and therefore cuts made on the beat, stay exactly where they are. */
(function (root) {
  'use strict';
  const STYLES = { punch: ['Punch', [[0, 2.2], [0.35, 0.6], [1, 0.6]]], wave: ['Wave', [[0, 0.5], [0.5, 2], [1, 0.5]]], rush: ['Rush out', [[0, 0.7], [0.65, 0.7], [1, 2.4]]] };
  const norm = (pts) => { let a = 0; for (let i = 1; i < pts.length; i++) a += (pts[i][0] - pts[i - 1][0]) * (pts[i][1] + pts[i - 1][1]) / 2; return pts.map((q) => [q[0], q[1] / a]); };
  const shots = (p) => { const tr = p.tracks.find((t) => t.kind === 'main'); return tr ? tr.clips.filter((c) => c.type === 'video') : []; };
  const free = (c) => !c.rev && !c.remap && (c.velocity || !c.sc);
  function apply(p, id) { let n = 0; shots(p).forEach((c) => { if (!free(c)) return; const s = STYLES[id]; c.sc = s ? norm(s[1]) : null; if (s) c.velocity = id; else delete c.velocity; n++; }); return n; }
  function clear(p) { let n = 0; shots(p).forEach((c) => { if (c.velocity) { c.sc = null; delete c.velocity; n++; } }); return n; }
  const api = { STYLES, norm, apply, clear };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.EdVelocity = api;
  const U = root.EdUI; if (!U || !U.PANELS) return;
  const { h, S } = U;
  U.PANELS.velocity = {
    title: () => 'Velocity',
    build(body) {
      const run = (id) => { let n = 0; U.edit(() => { n = id ? apply(S.p, id) : clear(S.p); }); U.toast(n ? (id ? 'Velocity on ' + n + (n === 1 ? ' shot' : ' shots') : 'Velocity removed') : 'No video shots to change'); U.renderSheet(); };
      body.append(h('small', { class: 'mut' }, 'Ramps the speed inside each shot and keeps your cuts in place. Add music and use Cut to beat first. Clip sound ramps too.'),
        h('div', { class: 'chips' }, ...Object.keys(STYLES).map((id) => h('button', { class: 'chip', 'data-vel': id, onclick: () => run(id) }, STYLES[id][0])), h('button', { class: 'chip', 'data-vel': 'off', onclick: () => run('') }, 'Remove')));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
