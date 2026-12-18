'use strict';
const assert = require('assert'); const C = require('../../js/ed/m36-core.js');
const W = 96, H = 64;
/* picture builder: fn(x,y)->[r,g,b] */
const pic = (fn) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = fn(x, y), i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } return d; };
const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { const p = a[k] > 0, q = b[k] > 0; if (p && q) i++; if (p || q) u++; } return i / Math.max(1, u); };
const truth = (fn) => { const t = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t[y * W + x] = fn(x, y) ? 255 : 0; return t; };

/* F212 tap anything: a red disc on a green-grey background */
const disc = (x, y) => Math.hypot(x - 48, y - 32) < 18;
const img1 = pic((x, y) => disc(x, y) ? [200 + (x % 3), 40, 40] : [60, 110 + (y % 4), 70]);
const w1 = C.wandSegment(img1, W, H, 48, 32, 0.25); assert.ok(iou(w1, truth(disc)) > 0.93, 'wand finds the disc: ' + iou(w1, truth(disc)));
const wbg = C.wandSegment(img1, W, H, 5, 5, 0.25); assert.ok(C.coverage(wbg) > 0.6 && !wbg[32 * W + 48], 'tapping the background selects the background, not the disc');
/* a hole inside gets filled */
const ring = (x, y) => Math.hypot(x - 48, y - 32) < 20 && !(Math.hypot(x - 48, y - 32) < 6);
const img2 = pic((x, y) => ring(x, y) ? [220, 60, 60] : (Math.hypot(x - 48, y - 32) < 6 ? [30, 30, 220] : [70, 120, 70]));
const w2 = C.wandSegment(img2, W, H, 48, 20, 0.2); assert.ok(w2[32 * W + 48] === 255, 'hole inside the object is filled');
/* it does not leak through a strong edge into a similar colour */
const img3 = pic((x) => x < 48 ? [120, 120, 120] : [132, 132, 132]);
assert.ok(C.coverage(C.wandSegment(img3, W, H, 10, 30, 0.05)) < 0.6, 'tiny tolerance stays on its side');

/* F213 paint to cut out: person-like blue rectangle with two textures */
const rect = (x, y) => x > 25 && x < 70 && y > 10 && y < 55;
const img4 = pic((x, y) => rect(x, y) ? [40 + (x * 7 % 30), 60, 190 - (y % 5) * 4] : [200 - (y % 6) * 3, 190, 60 + (x % 5)]);
const fg = [[40, 25], [45, 35], [55, 45], [35, 30]], bg = [[8, 8], [88, 10], [10, 55], [90, 58]];
const s4 = C.seededSegment(img4, W, H, fg, bg); assert.ok(iou(s4, truth(rect)) > 0.9, 'painted cutout: ' + iou(s4, truth(rect)));
assert.ok(s4[32 * W + 4] === 0, 'outside stays out');
assert.strictEqual(C.seededSegment(img4, W, H, [], bg).reduce((a, b) => a + b, 0), 0, 'no inside strokes gives an empty mask');
/* a second pass with a corrective outside stroke removes a leaked area */
const s5 = C.seededSegment(img4, W, H, fg, bg.concat([[30, 15], [31, 14]])); assert.ok(s5[14 * W + 31] === 0, 'outside stroke is respected');

/* F214 sky: blue gradient on top, dark green ground, house in the middle */
const horizon = 30, house = (x, y) => x > 30 && x < 60 && y > 18 && y < 45;
const img6 = pic((x, y) => house(x, y) ? [150, 90, 70 + (x % 7) * 3] : y < horizon ? [90 + y, 150 + y, 230 - y] : [50 + (x % 9) * 3, 100 + (y % 5) * 5, 50]);
const sk = C.skyMask(img6, W, H, 0.5); const skyTruth = truth((x, y) => y < horizon && !house(x, y));
assert.ok(iou(sk.map((v) => (v > 128 ? 255 : 0)), skyTruth) > 0.85, 'sky found: ' + iou(sk.map((v) => (v > 128 ? 255 : 0)), skyTruth));
assert.ok(sk[50 * W + 10] < 40 && sk[30 * W + 45] < 40, 'ground and house are not sky');
/* overcast: bright grey sky counts too, a blue wall at the bottom does not (not connected to the top) */
const img7 = pic((x, y) => y < 25 ? [215, 218, 222] : y > 50 ? [60, 90, 200] : [90, 70, 50]);
const sk7 = C.skyMask(img7, W, H, 0.5); assert.ok(sk7[5 * W + 40] > 200 && sk7[58 * W + 40] < 40, 'cloud sky yes, blue wall below no');
/* nothing sky-like gives nothing */
const img8 = pic((x, y) => [80 + (x * 13 % 90), 40 + (y * 11 % 90), 30 + ((x + y) * 7 % 90)]); assert.ok(C.coverage(C.skyMask(img8, W, H, 0.5)) < 0.02, 'noise has no sky');

/* F202 tracking: a textured square moving 2 px right and 1 px down per frame, and growing slowly */
const tex = (x, y) => 40 + ((x * 31 + y * 17) % 97) * 2 + (Math.sin(x / 3) * 20 | 0);
const frames = []; for (let f = 0; f < 12; f++) { const g = new Uint8Array(W * H).fill(30), ox = 30 + f * 2, oy = 20 + f; for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) g[(oy + y) * W + ox + x] = tex(x, y); frames.push(g); }
const tr = C.trackBox(frames, W, H, { x: 30, y: 20, w: 20, h: 20 });
assert.strictEqual(tr.length, 12); assert.ok(Math.abs(tr[11].dx - 22) <= 2 && Math.abs(tr[11].dy - 11) <= 2, 'tracked end position ' + JSON.stringify(tr[11]));
assert.ok(tr.every((t, i) => i === 0 || t.conf > 0.5), 'confidence stays high on an easy track');
/* lost target: blank frames drop confidence */
const lost = frames.slice(0, 4).concat([new Uint8Array(W * H).fill(30), new Uint8Array(W * H).fill(30)]); const tl = C.trackBox(lost, W, H, { x: 30, y: 20, w: 20, h: 20 });
assert.ok(tl[5].conf < tr[3].conf, 'confidence falls when the object vanishes');

/* storage */
const m = truth(disc); const pk = C.packBitmap(m, W, H); assert.ok(pk.rle.length < 700, 'RLE is compact: ' + pk.rle.length); assert.deepStrictEqual(Array.from(C.unpackBitmap(pk)), Array.from(m));
/* interpolation of a tracked path */
const path = [{ t: 0, dx: 0, dy: 0, s: 1 }, { t: 1, dx: 10, dy: -4, s: 2 }];
const mid = C.trackAt(path, 0.5); assert.ok(mid.dx === 5 && mid.dy === -2 && mid.s === 1.5); assert.strictEqual(C.trackAt(path, -1).dx, 0); assert.strictEqual(C.trackAt(path, 9).dx, 10); assert.deepStrictEqual(C.trackAt(null, 1), { dx: 0, dy: 0, s: 1 });
console.log('m36-core unit tests passed');
