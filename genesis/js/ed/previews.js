/* D11: live effect and transition previews. Each preview is the real engine function (EdEngine._fx / _trans)
   run once on a small sample scene, so a tile shows what the effect does, not a drawing of it (Design Vision v3, section 10).
   The sample scene is flat shapes in token colours. Randomness is seeded so a tile never flickers between renders. */
(function (root) {
  'use strict';
  const W = 96, H = 54;
  const mk = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return { cv, x: cv.getContext('2d'), has: false }; };
  function scene(kind) {
    const s = mk(W, H), x = s.x;
    const pal = kind === 'b' ? { bg: '#3F7A5A', fig: '#F2F0EB', acc: '#D6AD70' } : { bg: '#3A5A8C', fig: '#F2F0EB', acc: '#8C5A3C' };
    x.fillStyle = pal.bg; x.fillRect(0, 0, W, H);
    x.fillStyle = pal.acc; x.fillRect(0, H * 0.72, W, H * 0.28);                 // desk edge
    x.fillStyle = pal.fig; x.beginPath(); x.arc(W * 0.5, H * 0.36, H * 0.17, 0, Math.PI * 2); x.fill();  // head
    x.beginPath(); x.moveTo(W * 0.3, H); x.quadraticCurveTo(W * 0.5, H * 0.46, W * 0.7, H); x.closePath(); x.fill(); // shoulders
    x.fillStyle = '#17130D'; x.fillRect(W * 0.08, H * 0.1, W * 0.14, H * 0.1);   // a block so mirror, shake and wave read
    return s;
  }
  function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function engine() {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const e = Object.create(root.EdEngine.prototype);
    e.cv = cv; e.x = cv.getContext('2d'); e.w = W; e.h = H; e.p = { bg: { color: '#0C0C0D' } };
    e.T = mk(W, H); e.S = mk(W, H); e.G = mk(W, H); e.K = mk(W, H); e.grainTile = null; return e;
  }
  function withSeed(fn) { const r = Math.random; Math.random = seeded(7); try { return fn(); } finally { Math.random = r; } }
  function fx(id) {
    const e = engine(), a = scene('a'); e.x.drawImage(a.cv, 0, 0);
    withSeed(() => { if (id === 'ghost') { e.G.x.globalAlpha = 1; e.G.x.drawImage(scene('b').cv, 0, 0); e.G.has = true; } e._fx({ fx: id, fxi: 80, start: 0 }, 0.18); });
    return e.cv;
  }
  function transition(id) {
    const e = engine(), A = scene('a'), B = scene('b'); e.x.clearRect(0, 0, W, H);
    const p = id === 'black' || id === 'white' ? 0.3 : 0.5;   /* at 50% a dip is an empty frame; sample it while it is still showing the shot */
    withSeed(() => e._trans(id || 'fade', p, A, B)); return e.cv;
  }
  /* Draw a preview into a tile's canvas and return it. kind: 'fx' | 'tr' */
  function tile(kind, id) {
    const out = document.createElement('canvas'); out.width = W; out.height = H; out.className = kind === 'fx' ? 'fxd live' : 'trd live';
    out.setAttribute('role', 'img'); out.setAttribute('aria-label', 'Preview of ' + id);
    try { out.getContext('2d').drawImage(kind === 'fx' ? fx(id) : transition(id), 0, 0); } catch (e) { /* tile stays blank, the name still shows */ }
    return out;
  }
  root.EdPreviews = { W, H, fx, transition, tile, scene };
})(typeof window !== 'undefined' ? window : globalThis);
