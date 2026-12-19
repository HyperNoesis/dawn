const L = require('../../js/ed/s53-track-logic.js'), assert = require('assert');
const S = []; for (let i = 0; i < 40; i++) { const t = i * 0.1, f = []; f.push({ x: 0.2 + 0.005 * i, y: 0.4, w: 0.1, h: 0.13 }); if (i >= 10 && i < 30) f.push({ x: 0.8 - 0.004 * i, y: 0.5, w: 0.12 + 0.001 * i, h: 0.15 }); if (i >= 20 && i < 24) f.length = f.length; S.push({ t, faces: f }); }
// someone drops out of detection for 0.2 s and is still the same person
S[15].faces = S[15].faces.slice(0, 1);
let tr = L.linkFaces(S); assert.strictEqual(tr.length, 2, 'two people'); assert(tr[1].pts.length >= 19, 'short gap bridged: ' + tr[1].pts.length);
// a 1 s gap makes a new track
const G = S.map((s) => ({ t: s.t, faces: s.t > 1.5 && s.t < 2.6 ? [] : [{ x: 0.5, y: 0.5, w: 0.1, h: 0.12 }] })); assert.strictEqual(L.linkFaces(G).length, 2, 'long gap splits');
// two faces swapping sides do not swap identities when they never come within reach
const X = []; for (let i = 0; i < 20; i++) X.push({ t: i * 0.1, faces: [{ x: 0.1 + 0.002 * i, y: 0.3, w: 0.1, h: 0.1 }, { x: 0.9 - 0.002 * i, y: 0.7, w: 0.1, h: 0.1 }] }); const xt = L.linkFaces(X); assert.strictEqual(xt.length, 2); assert(xt.every((t) => t.pts.length === 20));
// a lone detection is noise
assert.strictEqual(L.linkFaces([{ t: 0, faces: [{ x: 0.5, y: 0.5, w: 0.1, h: 0.1 }] }]).length, 0);
// patch: starts a little early, covers the face with padding, a straight move needs only two keys, a turn needs more
const straight = L.patch({ pts: Array.from({ length: 30 }, (_, i) => ({ t: 1 + i * 0.1, x: 0.2 + i * 0.01, y: 0.5, w: 0.1, h: 0.13 })) }, { step: 0.1 });
assert(straight.start < 1 && straight.dur > 2.9 && straight.kf.x.length === 2 && Math.abs(straight.w - 0.15) < 1e-6 && Math.abs(straight.ar - 1.3) < 1e-6, JSON.stringify([straight.start, straight.dur, straight.kf.x.length]));
assert(Math.abs(straight.kf.x[0].v - (-0.3)) < 0.01, 'first x is an offset from the centre');
const bend = L.patch({ pts: Array.from({ length: 30 }, (_, i) => ({ t: i * 0.1, x: 0.2 + 0.3 * Math.abs(Math.sin(i / 5)), y: 0.5, w: 0.1, h: 0.1 })) }); assert(bend.kf.x.length > 4 && bend.kf.x.length < 30);
console.log('s53-track-logic ok');
