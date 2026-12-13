// Step 1.9: masks, keying and cutout (F193 linear mask, F194 mirror band, F198 mask position/size/rotation, F200 invert, F205 eyedropper).
// Pure checks always run. Pixel checks draw through the real engine (_draw -> _layer, the path preview AND export use) and need the
// `canvas` npm package; without it they are skipped, like store-migration.test.js.
const assert = require('assert'), path = require('path');
globalThis.window = globalThis;
const M = require(path.join(__dirname, '../../js/ed/model.js')), G = require(path.join(__dirname, '../../js/ed/maskgeom.js'));
let n = 0; const ok = (name) => { n++; console.log('PASS ' + name); };

/* ---------- pure: defaults, old projects, routing ---------- */
{
  const old = { mask: { shape: 'rect', feather: 20, size: 0.8, inv: true } }; // saved before this step: no mx / my / rot
  const m = G.maskOf(old); assert.deepStrictEqual([m.mx, m.my, m.rot], [0, 0, 0]); assert.strictEqual(m.size, 0.8); assert.strictEqual(m.inv, true);
  assert.strictEqual(G.maskOf({}).shape, 'none'); assert.strictEqual(G.maskOf({ mask: { shape: 'star', mx: NaN, rot: 'x' } }).mx, 0, 'junk numbers read as 0');
  assert(!G.needsExt(G.maskOf(old)), 'old classic masks stay on the original code path');
  assert(!G.needsExt(G.maskOf({})), 'no mask');
  assert(G.needsExt(G.maskOf({ mask: { shape: 'linear' } })) && G.needsExt(G.maskOf({ mask: { shape: 'mirror' } })), 'new shapes use the new renderer');
  assert(G.needsExt(G.maskOf({ mask: { shape: 'circle', mx: 0.1 } })) && G.needsExt(G.maskOf({ mask: { shape: 'circle', rot: 15 } })), 'moved or rotated classic masks use the new renderer');
  ok('maskOf defaults and routing');
}
/* ---------- pure: outlines ---------- */
{
  const rec = () => { const log = []; return new Proxy({ log }, { get: (t, k) => (k === 'log' ? t.log : (...a) => { t.log.push([k].concat(a)); }), set: () => true }); };
  let r = rec(); G.path(r, 'linear', 50, 50, 1000); assert.deepStrictEqual(r.log[1], ['rect', -1000, -1000, 2000, 1000]);
  r = rec(); G.path(r, 'mirror', 50, 10, 1000); assert.deepStrictEqual(r.log[1], ['rect', -1000, -10, 2000, 20]);
  r = rec(); G.path(r, 'circle', 40, 25, 0); assert.deepStrictEqual(r.log[1], ['arc', 0, 0, 25, 0, Math.PI * 2], 'circle radius is the smaller half-size, as in engine.js');
  r = rec(); G.path(r, 'diamond', 30, 20, 0); assert.strictEqual(r.log.filter((q) => q[0] === 'lineTo').length, 3);
  ok('outlines');
}
/* ---------- pure: shapes registered, engine wrap ---------- */
{
  global.EdModel = M; global.EdText = { ready: async () => {} }; require(path.join(__dirname, '../../js/ed/engine.js')); const E = global.EdEngine, orig = E.prototype._layer;
  assert(G.wrapEngine(E, M), 'wrapped once'); assert(!G.wrapEngine(E, M), 'a second load does nothing'); assert.notStrictEqual(E.prototype._layer, orig);
  assert(M.MASKS.some((q) => q[0] === 'linear') && M.MASKS.some((q) => q[0] === 'mirror'), 'new shapes appear in the panel list');
  assert.strictEqual(M.MASKS.filter((q) => q[0] === 'linear').length, 1);
  assert.strictEqual(M.maskOf({ mask: { shape: 'linear' } }).mx, 0, 'EdModel.maskOf now carries mx / my / rot');
  const p = M.newProject('t', '9:16'); const c = M.baseClip({ type: 'image', assetId: 'x', dur: 3 }); M.addClip(p, c); c.mask = { shape: 'mirror', size: 0.3, feather: 10, inv: true, mx: 0.2, my: -0.1, rot: 45 };
  const q = JSON.parse(M.snap(p)); M.restore(p, JSON.stringify(q)); assert.deepStrictEqual(M.findClip(p, c.id).c.mask, c.mask, 'undo/redo snapshots keep mx, my and rot');
  ok('engine wrap, shape list, snapshots');
}
/* ---------- pure: eyedropper mapping ---------- */
{
  const box = { cx: 100, cy: 50, w: 200, h: 100, r: 0 }, near = (a, b, m) => assert(Math.abs(a - b) < 1e-6, m + ' got ' + a + ' want ' + b);
  let u = G.canvasToSource(box, {}, null, 100, 50); near(u.u, 0.5, 'centre u'); near(u.v, 0.5, 'centre v');
  u = G.canvasToSource(box, {}, null, 0, 0); near(u.u, 0, 'corner u'); near(u.v, 0, 'corner v');
  assert.strictEqual(G.canvasToSource(box, {}, null, -1, 50), null, 'outside the clip');
  u = G.canvasToSource(box, { fx: true }, null, 50, 50); near(u.u, 0.75, 'flip x mirrors u'); near(u.v, 0.5, 'flip x keeps v');
  u = G.canvasToSource(box, { fy: true }, null, 100, 25); near(u.v, 0.75, 'flip y mirrors v');
  u = G.canvasToSource(box, {}, { l: 0.2, t: 0.1, r: 0.2, b: 0.1 }, 0, 0); near(u.u, 0.2, 'crop moves the left edge'); near(u.v, 0.1, 'crop moves the top edge');
  u = G.canvasToSource(box, {}, { l: 0.2, t: 0.1, r: 0.2, b: 0.1 }, 200, 100); near(u.u, 0.8, 'crop right'); near(u.v, 0.9, 'crop bottom');
  const sq = { cx: 50, cy: 50, w: 100, h: 100, r: 90 }; u = G.canvasToSource(sq, {}, null, 50, 25); near(u.u, 0.25, 'turned 90 degrees: a point above the centre is left of centre in the source'); near(u.v, 0.5, 'and level with it');
  assert.strictEqual(G.canvasToSource(null, {}, null, 1, 1), null); assert.strictEqual(G.canvasToSource({ cx: 0, cy: 0, w: 0, h: 5, r: 0 }, {}, null, 0, 0), null, 'empty box');
  assert.strictEqual(G.hexOf({ r: 255, g: 0, b: 16 }), '#ff0010'); assert.strictEqual(G.hexOf({ r: 300, g: -5, b: 127.6 }), '#ff0080', 'clamped and rounded');
  assert.strictEqual(G.averageColor(new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255])), '#800080');
  assert.strictEqual(G.averageColor(new Uint8ClampedArray([255, 0, 0, 255, 9, 9, 9, 0])), '#ff0000', 'see-through pixels are ignored');
  assert.strictEqual(G.averageColor(new Uint8ClampedArray([1, 2, 3, 0])), null, 'nothing solid');
  ok('eyedropper mapping and colour maths');
}

/* ---------- pixels, through the real engine ---------- */
let CV = null; try { CV = require('canvas'); } catch (e) { try { CV = require(process.env.PX_CANVAS || '/nonexistent'); } catch (e2) { CV = null; } }
if (!CV) { console.log('s19-masks: ' + n + ' pure checks passed; pixel checks SKIPPED (canvas not installed: npm i canvas)'); process.exit(0); }
global.document = { createElement: (t) => { assert.strictEqual(t, 'canvas'); return CV.createCanvas(2, 2); } };
const E = global.EdEngine;
function scene(clipOpts, paint) {
  const cv = CV.createCanvas(100, 100), eng = new E(cv); eng.long = 100;
  const p = M.newProject('t', '1:1'); p.bg = { type: 'color', color: '#000000' }; p.assets.i = { id: 'i', kind: 'image', dur: 0 };
  const src = CV.createCanvas(100, 100), sx = src.getContext('2d'); paint ? paint(sx) : (sx.fillStyle = '#ff0000', sx.fillRect(0, 0, 100, 100));
  src.complete = true; src.naturalWidth = 100; src.naturalHeight = 100; eng.addAsset('i', { url: '', kind: 'image', img: src, dur: 0, w: 100, h: 100 });
  const c = M.baseClip({ type: 'image', assetId: 'i', dur: 3 }); Object.assign(c, clipOpts || {}); if (clipOpts && clipOpts.tf) c.tf = Object.assign(M.baseClip({}).tf, clipOpts.tf); M.addClip(p, c); eng.setProject(p);
  return { eng, p, c, src, draw() { eng._draw(M.plan(p, 1), 1); return this; }, at(x, y) { return Array.from(eng.x.getImageData(x, y, 1, 1).data).slice(0, 3); } };
}
const RED = [255, 0, 0], BLACK = [0, 0, 0], same = (a, b, m) => assert.deepStrictEqual(a, b, m);
const masked = (mask, clipOpts) => { const s = scene(clipOpts); s.c.mask = mask; return s.draw(); };

/* F193 linear */
let s = masked({ shape: 'linear' }); same(s.at(50, 25), RED, 'linear keeps the top'); same(s.at(50, 75), BLACK, 'linear drops the bottom');
s = masked({ shape: 'linear', inv: true }); same(s.at(50, 25), BLACK, 'inverted linear drops the top'); same(s.at(50, 75), RED, 'inverted linear keeps the bottom');
s = masked({ shape: 'linear', rot: 90 }); same(s.at(75, 50), RED, 'rotated 90 degrees keeps the right'); same(s.at(25, 50), BLACK, 'and drops the left');
s = masked({ shape: 'linear', my: 0.25 }); same(s.at(50, 60), RED, 'moved edge: above it kept'); same(s.at(50, 90), BLACK, 'moved edge: below it dropped');
ok('F193 linear mask, with invert, rotation and position');
/* F194 mirror band */
s = masked({ shape: 'mirror', size: 0.2 }); same(s.at(50, 50), RED, 'band middle kept'); same(s.at(50, 30), BLACK, 'above the band dropped'); same(s.at(50, 70), BLACK, 'below the band dropped');
s = masked({ shape: 'mirror', size: 0.2, rot: 90 }); same(s.at(50, 25), RED, 'turned 90 degrees the band runs top to bottom'); same(s.at(25, 50), BLACK, 'and the sides go');
s = masked({ shape: 'mirror', size: 0.2, rot: 90, mx: 0.3 }); same(s.at(80, 50), RED, 'moved band'); same(s.at(50, 50), BLACK, 'old centre dropped');
s = masked({ shape: 'mirror', size: 0.2, inv: true }); same(s.at(50, 50), BLACK, 'inverted band cuts the middle out'); same(s.at(50, 30), RED, 'and keeps the rest');
ok('F194 mirror band, with width, rotation, position and invert');
/* F198 position, size, rotation of the classic shapes; F200 invert */
s = masked({ shape: 'circle', size: 0.5 }); same(s.at(50, 50), RED, 'classic circle, centred (original code path)'); same(s.at(5, 5), BLACK, 'corner dropped');
s = masked({ shape: 'circle', size: 0.5, mx: 0.2 }); same(s.at(70, 50), RED, 'circle moved right'); same(s.at(30, 50), BLACK, 'old spot empty');
s = masked({ shape: 'circle', size: 0.5, mx: 0.2, inv: true }); same(s.at(70, 50), BLACK, 'F200 invert: the circle is now the hole'); same(s.at(5, 5), RED, 'and the corner stays');
s = masked({ shape: 'circle', size: 0.5, mx: 0.2 }, { tf: { fx: true } }); same(s.at(30, 50), RED, 'a flipped clip carries its mask with it'); same(s.at(70, 50), BLACK);
s = masked({ shape: 'circle', size: 0.5, my: 0.25 }, { tf: { r: 90 } }); same(s.at(25, 50), RED, 'a turned clip carries its mask with it'); same(s.at(75, 50), BLACK);
s = masked({ shape: 'diamond', size: 0.6, rot: 45 }); same(s.at(50, 50), RED, 'rotated diamond centre'); same(s.at(50, 12), BLACK, 'rotated diamond is a square now: top is outside'); same(s.at(30, 30), RED, 'rotated diamond: its corner points were turned to the sides');
{ const a = masked({ shape: 'rect', size: 0.6, inv: true }), b = masked({ shape: 'rect', size: 0.6, inv: true, mx: 0.0001 }); same(a.at(50, 50), BLACK, 'classic inverted rect'); same(a.at(5, 5), RED); same(b.at(50, 50), a.at(50, 50), 'tiny move gives the same picture (both renderers agree)'); same(b.at(5, 5), a.at(5, 5)); }
ok('F198 mask position, size and rotation; F200 invert (also on moved masks)');
s = masked({ shape: 'linear' }); assert(s.eng.boxes[s.c.id] && s.eng.boxes[s.c.id].w === 100, 'a masked clip keeps its selection box');
s = scene(); s.c.mask = { shape: 'mirror', size: 0.3 }; s.c.dur = 5; s.draw(); same(s.at(50, 50), RED);
ok('masked clips keep their box');

/* F205 eyedropper: tap points taken from the real render must give the colour the render shows */
{
  const paint = (x) => { x.fillStyle = '#ff0000'; x.fillRect(0, 0, 50, 50); x.fillStyle = '#00c800'; x.fillRect(50, 0, 50, 50); x.fillStyle = '#0000ff'; x.fillRect(0, 50, 50, 50); x.fillStyle = '#ffff00'; x.fillRect(50, 50, 50, 50); };
  const s2 = scene({ crop: { l: 0.1, t: 0, r: 0, b: 0 }, tf: { s: 0.8, r: 30, fx: true } }, paint).draw(), b = s2.eng.boxes[s2.c.id], cr = M.cropOf(s2.c), mk = (w, h) => CV.createCanvas(w, h);
  assert(b && b.w > 0, 'box present'); const hex = (a) => G.hexOf({ r: a[0], g: a[1], b: a[2] });
  [[0.3, 0.25], [0.75, 0.25], [0.3, 0.75], [0.75, 0.75]].forEach(([u, v]) => {
    // forward-map a source point to the canvas by hand (crop, flip, turn, move), independently of canvasToSource
    const nx = (u - cr.l) / (1 - cr.l - cr.r), ny = (v - cr.t) / (1 - cr.t - cr.b); let lx = (nx - 0.5) * b.w; const ly = (ny - 0.5) * b.h; lx = -lx;
    const a = b.r * Math.PI / 180, px = b.cx + lx * Math.cos(a) - ly * Math.sin(a), py = b.cy + lx * Math.sin(a) + ly * Math.cos(a);
    const shown = hex(s2.at(Math.round(px), Math.round(py))), uv = G.canvasToSource(b, s2.c.tf, cr, px, py);
    assert(Math.abs(uv.u - u) < 1e-6 && Math.abs(uv.v - v) < 1e-6, 'round trip u,v ' + JSON.stringify(uv));
    assert.strictEqual(G.sampleColor(s2.src, 100, 100, uv, mk, 2), shown, 'eyedropper colour equals the rendered colour at (' + u + ',' + v + ')');
  });
  assert.strictEqual(G.canvasToSource(b, s2.c.tf, cr, 2, 2), null, 'a tap on empty canvas is not on the clip');
  ok('F205 eyedropper agrees with the real render (crop + flip + rotation + scale)');
}
console.log('s19-masks: all ' + n + ' check groups passed');
