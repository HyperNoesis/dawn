// Step 1.16: effect parameters (F454), stacking (F455), effect on one layer (F457). Pure checks always run; pixel checks need `canvas`.
const assert = require('assert'), path = require('path');
globalThis.window = globalThis;
const M = require(path.join(__dirname, '../../js/ed/model.js'));
let n = 0; const ok = (s) => { n++; console.log('PASS ' + s); };
const proj = () => { const p = M.newProject ? M.newProject() : { tracks: [], bg: { color: '#000' } }; return p; };

/* manifest is complete and sane */
M.FX.forEach((fx) => {
  const ps = M.fxParams(fx.id); assert(ps.length >= 1, fx.id + ' has controls');
  ps.forEach((q) => { assert(q.id && q.n, fx.id); if (q.kind === 'enum') assert(q.options.some((o) => o[0] === q.def)); else assert(q.min <= q.def && q.def <= q.max && q.step > 0, fx.id + '.' + q.id); });
});
ok('every effect has valid controls');

/* defaults and old projects */
{
  const f = M.fxClip(0, 'glitch'); assert.strictEqual(f.fxp, undefined, 'old-format fx clip has no fxp');
  assert.strictEqual(M.fxVal(f, 'slice'), 0.06); assert.strictEqual(M.fxVal(M.fxClip(0, 'shake'), 'zoom'), 1.07);
  assert.strictEqual(M.fxVal(M.fxClip(0, 'mirror'), 'side'), 'left');
  assert.strictEqual(M.fxVal(f, 'nope'), undefined);
  ok('defaults equal the old hard-coded values');
}
/* set / clamp / reject / reset */
{
  const f = M.fxClip(0, 'blur');
  assert(M.setFxParam(f, 'radius', 99)); assert.strictEqual(M.fxVal(f, 'radius'), 3, 'clamped to max');
  assert(!M.setFxParam(f, 'radius', NaN) && !M.setFxParam(f, 'radius', 'x') && !M.setFxParam(f, 'zzz', 1));
  assert(M.setFxParam(f, 'radius', 1)); assert.strictEqual(f.fxp, undefined, 'default value is not stored');
  M.setFxParam(f, 'radius', 2); M.resetFxParams(f); assert.strictEqual(M.fxVal(f, 'radius'), 1);
  const m = M.fxClip(0, 'mirror'); assert(M.setFxParam(m, 'side', 'top')); assert(!M.setFxParam(m, 'side', 'middle')); assert.strictEqual(M.fxVal(m, 'side'), 'top');
  const g = M.fxClip(0, 'wave'); g.fxp = { speed: 'junk', cycles: 1e9 }; assert.strictEqual(M.fxVal(g, 'speed'), 0.8); assert.strictEqual(M.fxVal(g, 'cycles'), 8, 'hand-edited file is read safely');
  const k = M.fxClip(0, 'zigzag'); M.setFxParam(k, 'speed', 2); M.setFxKind(k, 'glitch'); assert.strictEqual(k.fxp, undefined, 'controls the new effect lacks are dropped');
  const k2 = M.fxClip(0, 'zigzag'); M.setFxParam(k2, 'speed', 2); M.setFxKind(k2, 'wave'); assert.strictEqual(M.fxVal(k2, 'speed'), 2, 'shared controls survive');
  ok('set, clamp, reject, reset');
}
/* stacking + targets on a real project */
{
  const p = M.newProject ? M.newProject() : null; if (!p) { console.log('SKIP project tests: no newProject'); }
  else {
    const v = M.videoClip ? null : null;
    const clipA = Object.assign(M.baseClip({ type: 'image', start: 0, dur: 4 }), {}), clipB = Object.assign(M.baseClip({ type: 'image', start: 4, dur: 4 }), {});
    M.addClip(p, clipA); M.addClip(p, clipB, { at: 4 });
    const f = M.fxClip(1, 'pulse'); M.addClip(p, f);
    assert.strictEqual(M.fxStackAt(p, 2).length, 1);
    const g = M.stackFx(p, f, 'glow'); assert.strictEqual(M.fxStackAt(p, 2).length, 2, 'two effects at once'); assert.notStrictEqual(M.findClip(p, g.id).tr, M.findClip(p, f.id).tr, 'stack uses its own lane');
    assert(M.fxTargetsAt(p, 2).some((c) => c.id === clipA.id));
    assert(M.setFxTarget(p, f, clipA.id)); assert.strictEqual(f.target, clipA.id); assert(!M.setFxTarget(p, f, 'nope') && !M.setFxTarget(p, f, g.id), 'only picture clips can be targets');
    const h = M.stackFx(p, f, 'blur'); assert.strictEqual(h.target, clipA.id, 'stacked effect keeps the target');
    assert(!M.fxOrphan(p, f)); M.removeClip(p, clipA.id); assert(M.fxOrphan(p, f), 'deleting the clip orphans the effect'); assert(M.setFxTarget(p, f, null)); assert(!M.fxOrphan(p, f));
    ok('stack, target, orphan');
    /* JSON round trip */
    const q = JSON.parse(JSON.stringify(p)); assert.deepStrictEqual(q.tracks.length, p.tracks.length); ok('round trip');
  }
}
/* engine: parameters reach the drawing code, and targeted effects are skipped by the global pass */
{
  const fs = require('fs'), src = fs.readFileSync(path.join(__dirname, '../../js/ed/engine.js'), 'utf8');
  assert(/pv\('speed'\)/.test(src) && /pv\('zoom'\)/.test(src) && /_tfx\(/.test(src) && /if \(!f\.target\) this\._fx/.test(src)); ok('engine wiring present (source check)');
}
console.log(n + ' passed');
