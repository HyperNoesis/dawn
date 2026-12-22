/* Auto punch-in: zooms every other main-track shot so jump cuts read as camera changes.
   Uses the clip's own transform (tf.s, tf.y), so preview equals export. c.punch marks what we changed; shots the person framed are left alone. */
(function (root) {
  'use strict';
  const LEVELS = { subtle: 1.08, normal: 1.15, strong: 1.25 };
  const moved = (c) => !!c.motion || ['x', 'y', 's'].some((k) => c.kf && c.kf[k] && c.kf[k].length);
  const untouched = (c) => c.punch || (!c.tf.x && !c.tf.y && c.tf.s === 1);
  const shots = (p) => { const tr = p.tracks.find((t) => t.kind === 'main'); return tr ? tr.clips.filter((c) => c.type === 'video' || c.type === 'image').sort((a, b) => a.start - b.start) : []; };
  function clear(p) { let n = 0; shots(p).forEach((c) => { if (!c.punch) return; c.tf.s = 1; c.tf.y = 0; delete c.punch; n++; }); return n; }
  function apply(p, level) {
    const k = LEVELS[level] || LEVELS.normal; clear(p); let n = 0;
    shots(p).forEach((c, i) => { if (i % 2 === 0 || moved(c) || !untouched(c)) return; c.tf.s = k; c.tf.y = (k - 1) / 6; c.punch = true; n++; }); /* lifted framing keeps faces in view */
    return n;
  }
  const api = { LEVELS, shots, apply, clear };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.EdPunch = api;
  const U = root.EdUI; if (!U || !U.PANELS) return;
  const { h, S } = U;
  U.PANELS.punch = {
    title: () => 'Punch-in',
    build(body) {
      const count = shots(S.p).length;
      body.append(h('small', { class: 'mut' }, count < 2 ? 'Split or cut your video first. Punch-in zooms every other shot.' : 'Zooms every other shot so your cuts look like two cameras. ' + count + ' shots found.'));
      const run = (level) => { let n = 0; U.edit(() => { n = level ? apply(S.p, level) : clear(S.p); }); U.toast(level ? (n ? 'Zoomed ' + n + (n === 1 ? ' shot' : ' shots') : 'No shots to zoom') : 'Punch-in removed'); U.renderSheet(); };
      const row = h('div', { class: 'chips' });
      [['subtle', 'Subtle'], ['normal', 'Normal'], ['strong', 'Strong'], ['', 'Remove']].forEach(([id, label]) => { const b = h('button', { class: 'chip', 'data-punch': id || 'off', onclick: () => run(id) }, label); if (id && count < 2) b.disabled = true; row.append(b); });
      body.append(row);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
