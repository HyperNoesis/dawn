const assert = require('assert'); global.window = global; const M = require('../../js/ed/model.js'); require('../../js/ed/glfx.js');
const p = M.newProject(); const a = M.fxClip(1, 'wave'), b = M.stackFx(p, M.addClip(p, a), 'glitch'), c = M.stackFx(p, a, 'vhs');
const ord = () => M.fxStackAt(p, 2).map((x) => x.fx);
assert.deepStrictEqual(ord(), ['wave', 'glitch', 'vhs']);
assert(M.moveFxInStack(p, M.fxStackAt(p, 2)[0], 1)); assert.deepStrictEqual(ord(), ['glitch', 'wave', 'vhs']);
assert(M.moveFxInStack(p, M.fxStackAt(p, 2)[2], -1)); assert.deepStrictEqual(ord(), ['glitch', 'vhs', 'wave']);
assert(!M.moveFxInStack(p, M.fxStackAt(p, 2)[0], -1), 'cannot move above the first'); assert(!M.moveFxInStack(p, M.fxStackAt(p, 2)[2], 1), 'cannot move below the last');
/* a lane that holds another effect elsewhere in time: lanes trade places instead, nothing is lost */
const d = M.fxClip(10, 'blur'); d.dur = 2; M.fxStackAt(p, 2)[0]; const lane = p.tracks.find((t) => t.clips.includes(M.fxStackAt(p, 2)[0])); lane.clips.push(d);
const n0 = p.tracks.reduce((s, t) => s + t.clips.length, 0); assert(M.moveFxInStack(p, M.fxStackAt(p, 2)[0], 1)); assert.strictEqual(p.tracks.reduce((s, t) => s + t.clips.length, 0), n0);
['gx.gauss', 'gx.sweep', 'gx.anamflare', 'gx.dust', 'gx.super8'].forEach((id) => assert(M.FX.some((f) => f.id === id) && M.FX_PARAMS[id], id));
console.log('s35 fx: ok');
