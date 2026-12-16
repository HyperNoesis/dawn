// Step 2.14: transition easing (F488), direction (F489), sound (F490), overlay-track transitions (F493), favourites (F494). Pure checks; pixels are in tests/editor_s36_e2e.py.
const assert = require('assert'), path = require('path');
globalThis.window = globalThis;
const M = require(path.join(__dirname, '../../js/ed/model.js')); globalThis.EdModel = M;
const T = require(path.join(__dirname, '../../js/ed/s36-trans.js'));
let n = 0; const ok = (m) => { n++; console.log('PASS ' + m); }; const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, m + ': ' + a + ' vs ' + b);
const rec = () => { const log = []; return new Proxy({ log }, { get: (t, k) => (k === 'log' ? t.log : (...a) => { t.log.push([k].concat(a)); }), set: (t, k, v) => { t.log.push(['set', k, v]); return true; } }); };

/* ---------- easing: no choice = exactly the old curve ---------- */
for (const p of [0, 0.1, 0.37, 0.5, 0.9, 0.999]) { const q = T.prog(null, p), q2 = T.prog({ type: 'fade', dur: 1 }, p); near(q.e, p * p * (3 - 2 * p), 1e-12, 'smoothstep'); assert.strictEqual(q.pp, p, 'plain p untouched'); assert.deepStrictEqual(q, q2); }
ok('no easing chosen leaves every transition as before');
near(T.prog({ ease: 'linear' }, 0.3).e, 0.3, 1e-12, 'linear'); near(T.prog({ ease: 'linear' }, 0.3).pp, 0.3, 1e-12, 'linear pp');
assert(T.prog({ ease: 'in' }, 0.5).e < 0.2 && T.prog({ ease: 'out' }, 0.5).e > 0.8, 'in is slow first, out is fast first');
assert.strictEqual(T.prog({ ease: 'hold' }, 0.99).e, 0);
let over = false; for (let p = 0; p <= 1; p += 0.01) { const q = T.prog({ ease: 'back' }, p); assert(q.ea >= 0 && q.ea <= 1 && q.pp >= 0 && q.pp <= 1, 'opacity and clip stay in 0..1'); if (q.e > 1.001) over = true; }
assert(over, 'back overshoots for movement'); near(T.prog({ ease: 'bz:0.2,0.9,0.8,0.1' }, 1).e, 1, 1e-6, 'custom curve ends at 1'); near(T.prog({ ease: 'bz:0.2,0.9,0.8,0.1' }, 0).e, 0, 1e-6, 'custom curve starts at 0');
assert(T.prog({ ease: 'bounce' }, 0.3).ea <= 1); ok('easing presets and custom curve');

/* ---------- direction ---------- */
assert.strictEqual(T.dirOf('slideL', null), 'l'); assert.strictEqual(T.dirOf('slideD', {}), 'd'); assert.strictEqual(T.dirOf('wipe', {}), 'r'); assert.strictEqual(T.dirOf('spin', { dir: 'x' }), 'cw', 'junk falls back'); assert.strictEqual(T.dirOf('fade', { dir: 'l' }), null);
assert(T.hasDir('circle') && T.hasDir('zigzag') && !T.hasDir('zoom') && !T.hasDir('gl.Accordion'));
const D = (type, tr, e, ea) => { const x = rec(); const r = T.drawDir(x, type, tr, 'A', 'B', 100, 200, e, ea == null ? e : ea); return { r, log: x.log }; };
assert.strictEqual(D('wipe', {}, 0.5).r, false, 'no dir chosen: normal drawing');
assert.deepStrictEqual(D('wipe', { dir: 'r' }, 0.25).log.find((q) => q[0] === 'rect'), ['rect', 0, 0, 25, 200]);
assert.deepStrictEqual(D('wipe', { dir: 'l' }, 0.25).log.find((q) => q[0] === 'rect'), ['rect', 75, 0, 25, 200]);
assert.deepStrictEqual(D('wipe', { dir: 'd' }, 0.25).log.find((q) => q[0] === 'rect'), ['rect', 0, 0, 100, 50]);
assert.deepStrictEqual(D('wipe', { dir: 'u' }, 0.25).log.find((q) => q[0] === 'rect'), ['rect', 0, 150, 100, 50]);
{ const l = D('slideL', { dir: 'r' }, 0.5).log.filter((q) => q[0] === 'drawImage'); assert.deepStrictEqual(l[0].slice(0, 3), ['drawImage', 'A', 50]); near(l[0][3], 0, 1e-9, 'A stays level'); assert.deepStrictEqual(l[1].slice(0, 2), ['drawImage', 'B']); near(l[1][2], -50, 1e-9, 'B comes from the left'); }
{ const l = D('slideU', { dir: 'd' }, 0.5).log.filter((q) => q[0] === 'drawImage'); near(l[0][3], 100, 1e-9, 'A moves down'); near(l[1][3], -100, 1e-9, 'B comes from above'); }
{ const a = D('circle', { dir: 'in' }, 0.25).log, arc = a.find((q) => q[0] === 'arc'); near(arc[3], 0.75 * Math.hypot(100, 200) / 2, 1e-9, 'closing iris radius'); assert.strictEqual(a.filter((q) => q[0] === 'drawImage')[0][1], 'B', 'closing iris shows B behind'); }
{ const a = D('circle', { dir: 'out' }, 0.25).log, arc = a.find((q) => q[0] === 'arc'); near(arc[3], 0.25 * Math.hypot(100, 200) / 2, 1e-9, 'opening iris radius'); }
{ const cw = D('spin', { dir: 'cw' }, 0.5).log.find((q) => q[0] === 'rotate'), cc = D('spin', { dir: 'ccw' }, 0.5).log.find((q) => q[0] === 'rotate'); near(cw[1], Math.PI / 2, 1e-9, 'cw'); near(cc[1], -Math.PI / 2, 1e-9, 'ccw'); }
/* zigzag, direction r, is the old left-to-right path; l is its mirror; d and u run along the height */
{ const pts = (d, e) => D('zigzag', { dir: d }, e).log.filter((q) => q[0] === 'moveTo' || q[0] === 'lineTo').map((q) => [q[1], q[2]]);
  const r = pts('r', 0.5), l = pts('l', 0.5); assert.strictEqual(r.length, l.length); r.forEach((q, i) => { near(l[i][0], 100 - q[0], 1e-9, 'mirror x'); near(l[i][1], q[1], 1e-9, 'same y'); });
  const d = pts('d', 0.5), u = pts('u', 0.5); d.forEach((q, i) => near(u[i][1], 200 - q[1], 1e-9, 'mirror y')); d.forEach((q, i) => near(u[i][0], q[0], 1e-9, 'same x'));
  assert.deepStrictEqual(pts('r', 0.5)[0], [0, 0], 'path starts at the corner, as the original'); }
ok('direction maths for slide, wipe, zigzag, spin, circle');

/* ---------- plan: carries tr; overlay transitions ---------- */
{
  const p = M.newProject('t', '9:16'); p.assets.a = { id: 'a', kind: 'video', dur: 10 }; p.assets.b = { id: 'b', kind: 'video', dur: 10 };
  const m1 = M.baseClip({ type: 'video', assetId: 'a', dur: 5 }), m2 = M.baseClip({ type: 'video', assetId: 'b', dur: 5 }); M.addClip(p, m1); M.addClip(p, m2); m2.tr = { type: 'wipe', dur: 1, ease: 'out', dir: 'l' };
  let it = M.plan(p, 5).find((i) => i.a); assert(it && it.tr === m2.tr && !it.ov, 'main item carries tr'); near(it.p, 0.5, 1e-9, 'main p');
  assert.strictEqual(M.trPrev(p, m2), m1); assert.strictEqual(M.trPrev(p, m1), null);
  const o1 = M.baseClip({ type: 'video', assetId: 'a', start: 1, dur: 3 }), o2 = M.baseClip({ type: 'video', assetId: 'b', start: 4, dur: 3 }), o3 = M.baseClip({ type: 'video', assetId: 'b', start: 8, dur: 1 });
  M.addClip(p, o1, { overlay: true }); M.addClip(p, o2, { overlay: true }); M.addClip(p, o3, { overlay: true });
  const ot = M.findClip(p, o1.id).tr; assert.strictEqual(M.findClip(p, o2.id).tr, ot, 'touching overlay clips share a track (else this test needs another layout)');
  assert.strictEqual(M.trPrev(p, o2), o1, 'touching overlay clip can have a transition'); assert.strictEqual(M.trPrev(p, o3), null, 'a gap before: none'); assert.strictEqual(M.trPrev(p, o1), null);
  o2.tr = { type: 'fade', dur: 1 };
  const at = (t) => M.plan(p, t).filter((i) => i.ov || (i.c && (i.c === o1 || i.c === o2)));
  assert.strictEqual(at(2.0).filter((i) => i.ov).length, 0, 'outside the window: no transition'); assert.strictEqual(at(2.0).filter((i) => i.c === o1).length, 1, 'o1 plays alone');
  const w = at(4.0); assert.strictEqual(w.filter((i) => i.ov).length, 1, 'inside the window: one transition item'); assert.strictEqual(w.filter((i) => i.c).length, 0, 'the two clips are not also drawn alone'); near(w[0].p, 0.5, 1e-9, 'overlay p at the cut'); assert(w[0].a === o1 && w[0].b === o2);
  assert.strictEqual(at(5.0).filter((i) => i.c === o2).length, 1, 'o2 plays alone after');
  o2.tr = null; assert.strictEqual(M.plan(p, 4.0).filter((i) => i.ov).length, 0, 'no tr, no transition');
  o2.tr = { type: 'fade', dur: 1 }; o2.disabled = true; assert.strictEqual(M.plan(p, 4.0).filter((i) => i.ov).length, 0, 'disabled clip: none'); o2.disabled = false;
  ok('plan and trPrev: main and overlay transitions');
}

/* ---------- retype, copy, sound, favourites ---------- */
{
  const c = { id: 'c1', tr: { type: 'wipe', dur: 0.8, ease: 'in', dir: 'l', snd: { id: 'x', n: 'Whoosh', src: 'rec' } } };
  const n2 = T.retype(c, 'circle'); assert.deepStrictEqual(n2, { type: 'circle', dur: 0.8, ease: 'in', snd: { id: 'x', n: 'Whoosh', src: 'rec' } }, 'keeps duration, easing, sound; direction is dropped');
  const k = T.retype({ tr: null }, 'fade'); assert.deepStrictEqual(k, { type: 'fade', dur: 0.6 });
  assert.deepStrictEqual(T.copyOf({ type: 'wipe', dur: 1, ease: 'out', dir: 'u', snd: { id: 'q' } }), { type: 'wipe', dur: 1, ease: 'out', dir: 'u' }, 'sound is not copied to other cuts');
  assert.deepStrictEqual(T.copyOf({ type: 'fade', dur: 1 }), { type: 'fade', dur: 1 });
  const p = M.newProject('t', '9:16'); p.assets.a = { id: 'a', kind: 'video', dur: 10 }; p.assets.s = { id: 's', kind: 'audio', dur: 1 };
  const v = M.baseClip({ type: 'video', assetId: 'a', dur: 5 }), w = M.baseClip({ type: 'video', assetId: 'a', dur: 5 }); M.addClip(p, v); M.addClip(p, w); w.tr = { type: 'fade', dur: 1, snd: { id: 'x', n: 'W', src: 'rec' } };
  const s1 = M.baseClip({ type: 'audio', assetId: 's', start: 4.5, dur: 1 }); s1.trFor = w.id; const s2 = M.baseClip({ type: 'audio', assetId: 's', start: 1, dur: 1 }); M.addClip(p, s1); M.addClip(p, s2);
  assert.deepStrictEqual(T.linked(p, w).map((x) => x.id), [s1.id]); T.dropSound(p, w);
  assert.strictEqual(T.linked(p, w).length, 0, 'linked sound removed'); assert(M.findClip(p, s2.id), 'unrelated audio stays'); assert.strictEqual(w.tr.snd, undefined);
  near(T.soundAt(w, { sync: 0 }), w.start - 0.5, 1e-9, 'sound with no peak starts with the transition'); near(T.soundAt(w, { sync: 0.2 }), w.start - 0.2, 1e-9, 'peak lands on the cut'); assert.strictEqual(T.soundAt({ start: 0.1, tr: { dur: 1 } }, { sync: 0 }), 0, 'never before 0');
  ok('retype, copy, linked sound');
}
{
  const store = {}; globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  assert.deepStrictEqual(T.favs(), []); assert.strictEqual(T.toggleFav('wipe'), true); assert.strictEqual(T.toggleFav('gl.Accordion'), true); assert.deepStrictEqual(T.favs(), ['wipe', 'gl.Accordion']);
  assert.strictEqual(JSON.parse(store['genesis.fav.tr']).length, 2, 'same key and format as the library stars'); assert.strictEqual(T.toggleFav('wipe'), false); assert.deepStrictEqual(T.favs(), ['gl.Accordion']);
  store['genesis.fav.tr'] = '{bad'; assert.deepStrictEqual(T.favs(), [], 'bad storage reads as empty'); delete globalThis.localStorage;
  ok('favourites share the library key');
}
console.log('s36-trans: ' + n + ' groups passed');
