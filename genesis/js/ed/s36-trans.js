/* Step 2.14: transition easing (F488), direction (F489), sound (F490), favourites (F494). Overlay-track transitions (F493) live in model.js plan().
   A transition is the `tr` object on the clip that follows the cut: { type, dur, ease?, dir?, snd? }.
   Everything here is shared by preview and export: the engine calls prog() and drawDir() from _trans(). */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
  const EM = () => root.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null);
  const FOUR = [['l', 'Left'], ['r', 'Right'], ['u', 'Up'], ['d', 'Down']];
  /* which transitions turn: def is what the transition does with no dir set (so old projects look the same) */
  const DIRS = {
    slideL: { opts: FOUR, def: 'l' }, slideR: { opts: FOUR, def: 'r' }, slideU: { opts: FOUR, def: 'u' }, slideD: { opts: FOUR, def: 'd' },
    wipe: { opts: FOUR, def: 'r' }, zigzag: { opts: FOUR, def: 'r' },
    spin: { opts: [['cw', 'Clockwise'], ['ccw', 'Anticlockwise']], def: 'cw' },
    circle: { opts: [['out', 'Opens'], ['in', 'Closes']], def: 'out' }
  };
  const VEC = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
  const hasDir = (type) => !!DIRS[type];
  function dirOf(type, tr) { const s = DIRS[type]; if (!s) return null; const d = tr && tr.dir; return s.opts.some((o) => o[0] === d) ? d : s.def; }

  /* progress: e = eased, may overshoot (back, bounce) and is used for movement; ea = e kept in 0..1 for opacity and clip shapes;
     pp = progress for the effects that use plain p (dip, flash, glitch, library shaders). With no easing chosen nothing changes: smoothstep, raw p. */
  function prog(tr, p) {
    const s = clamp(p, 0, 1), sm = s * s * (3 - 2 * s), nm = tr && tr.ease;
    if (!nm) return { e: sm, ea: sm, pp: p };
    const M = EM(), e = M ? M.easeFn(nm, s) : sm, ea = clamp(e, 0, 1);
    return { e, ea, pp: ea };
  }

  /* zigzag edge moving in direction d; same maths as the original left-to-right wipe, turned */
  function zigzagPath(x, d, w, h, e) {
    const horiz = d === 'l' || d === 'r', along = horiz ? w : h, cross = horiz ? h : w, amp = along * 0.07, n = 12, edge = e * (along + amp * 4) - amp * 2;
    const P = (a, c) => (d === 'r' ? [a, c] : d === 'l' ? [w - a, c] : d === 'd' ? [c, a] : [c, h - a]);
    x.beginPath(); let q = P(0, 0); x.moveTo(q[0], q[1]);
    for (let i = 0; i <= n; i++) { q = P(edge + (i % 2 ? amp : -amp), i * cross / n); x.lineTo(q[0], q[1]); }
    q = P(0, cross); x.lineTo(q[0], q[1]); x.closePath();
  }

  /* draws the transition when the person chose a direction; false means "use the normal drawing" */
  function drawDir(x, type, tr, A, B, w, h, e, ea) {
    if (!DIRS[type] || !tr || !tr.dir) return false; const d = dirOf(type, tr);
    switch (type) {
      case 'slideL': case 'slideR': case 'slideU': case 'slideD': { const v = VEC[d]; x.drawImage(A, e * v[0] * w, e * v[1] * h); x.drawImage(B, -(1 - e) * v[0] * w, -(1 - e) * v[1] * h); return true; }
      case 'wipe': {
        x.drawImage(A, 0, 0); x.beginPath();
        if (d === 'r') x.rect(0, 0, ea * w, h); else if (d === 'l') x.rect(w - ea * w, 0, ea * w, h); else if (d === 'd') x.rect(0, 0, w, ea * h); else x.rect(0, h - ea * h, w, ea * h);
        x.clip(); x.drawImage(B, 0, 0); return true;
      }
      case 'zigzag': x.drawImage(A, 0, 0); zigzagPath(x, d, w, h, ea); x.clip(); x.drawImage(B, 0, 0); return true;
      case 'spin': { x.drawImage(B, 0, 0); x.globalAlpha = 1 - ea; x.translate(w / 2, h / 2); x.rotate((d === 'ccw' ? -1 : 1) * e * Math.PI); x.scale(1 - e * 0.5, 1 - e * 0.5); x.drawImage(A, -w / 2, -h / 2); return true; }
      case 'circle': {
        const R = Math.hypot(w, h) / 2;
        if (d === 'in') { x.drawImage(B, 0, 0); x.beginPath(); x.arc(w / 2, h / 2, (1 - ea) * R, 0, TAU); x.clip(); x.drawImage(A, 0, 0); } else { x.drawImage(A, 0, 0); x.beginPath(); x.arc(w / 2, h / 2, ea * R, 0, TAU); x.clip(); x.drawImage(B, 0, 0); }
        return true;
      }
    }
    return false;
  }

  /* change a clip's transition type and keep what still applies (duration, easing, sound); direction belongs to the old type */
  function retype(c, id) { const o = c.tr, n = { type: id, dur: o ? o.dur : 0.6 }; if (o && o.ease) n.ease = o.ease; if (o && o.snd) n.snd = o.snd; c.tr = n; return n; }
  /* every property that carries over when a transition is copied to another cut (the sound is added per cut, not copied) */
  const copyOf = (tr) => { const n = { type: tr.type, dur: tr.dur }; if (tr.ease) n.ease = tr.ease; if (tr.dir) n.dir = tr.dir; return n; };

  /* ---------- sound (F490): an ordinary audio clip placed at the cut, tagged trFor so it can be swapped or removed with the transition ---------- */
  const CATS = ['Whooshes', 'Swishes and zips', 'Swipes', 'Reverse whooshes', 'Pops', 'Impacts', 'Shimmers', 'Appear and vanish', 'Bounce spin zoom'];
  const GEN = [0, 1, 3, 4, 5]; /* EdSfx: Whoosh, Pop, Click, Riser, Impact */
  let recP = null;
  function sounds() {
    if (!recP) recP = (typeof fetch === 'function' ? fetch('assets/library/sfx.json').then((r) => { if (!r.ok) throw new Error('x'); return r.json(); }) : Promise.reject(new Error('no fetch')))
      .then((j) => j.sounds.filter((s) => CATS.includes(s.c)).map((s) => ({ id: s.id, n: s.n, cat: s.c, dur: s.d, sync: s.s || 0, src: 'rec' }))).catch(() => { recP = null; return []; });
    return recP.then((rec) => { const S = root.EdSfx, gen = S ? GEN.map((i) => ({ id: 'gen:' + i, n: S.EFFECTS[i].name, cat: 'Generated', dur: S.EFFECTS[i].dur, sync: 0, src: 'gen', i })) : []; return rec.concat(gen); });
  }
  async function blobOf(s) {
    if (s.src === 'gen') { const m = root.EdSfx.make(s.i); return { blob: m.blob, name: m.name }; }
    const r = await fetch('assets/library/sfx/' + s.id + '.mp3'); if (!r.ok) throw new Error('offline');
    return { blob: await r.blob(), name: s.n.replace(/[^\w ,.-]/g, '') + ' (sound).mp3' };
  }
  const linked = (p, c) => p.tracks.flatMap((t) => t.clips).filter((x) => x.trFor === c.id);
  /* where the sound starts: a sound with a peak lands its peak on the cut, the others start with the transition */
  function soundAt(c, s) { const d = c.tr ? c.tr.dur : 0.6; return Math.max(0, c.start - (s && s.sync ? s.sync : d / 2)); }
  function dropSound(p, c) { const M = EM(); linked(p, c).forEach((x) => M.removeClip(p, x.id)); if (c.tr) delete c.tr.snd; }

  const FAV = 'genesis.fav.tr';
  const LS = () => (typeof localStorage !== 'undefined' ? localStorage : null);
  function favs() { try { const v = JSON.parse(LS().getItem(FAV) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; } }
  function setFavs(a) { try { LS().setItem(FAV, JSON.stringify(a)); } catch (_) { /* storage can be full or blocked */ } }
  function toggleFav(id) { const a = favs(), i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else a.push(id); setFavs(a); return i < 0; }

  const api = { DIRS, hasDir, dirOf, prog, zigzagPath, drawDir, retype, copyOf, CATS, sounds, blobOf, linked, soundAt, dropSound, favs, setFavs, toggleFav };
  root.EdTrans = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : this);
