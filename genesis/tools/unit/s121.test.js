// Step 1.21 logic: seeded randomness, filler and retake picking, shortcuts, safe areas, saver, model sizes.
const assert = require('assert'), L = require('../../js/ed/s121-logic.js');
const words = (s, gaps = {}) => { let t = 0; return s.split(' ').map((text, i) => { t += gaps[i] || 0; const w = { i, text, start: t, end: t + 0.2 }; t += 0.25; return w; }); };
const picked = (w, set) => w.filter((x) => set.has(x.i)).map((x) => x.text).join(' ');

/* B21 */
const a = L.rng(1.5, 'c1'), b = L.rng(1.5, 'c1'), c = L.rng(1.5 + 1 / 30, 'c1');
const s = [a(), a(), a()]; assert.deepStrictEqual(s, [b(), b(), b()]); assert.notStrictEqual(c(), s[0]); assert(s.every((v) => v >= 0 && v < 1));
assert.strictEqual(L.rng(30 / 30, 'x')(), L.rng(1, 'x')());

/* B10 */
let w = words('um so today uh we begin'); assert.strictEqual(picked(w, L.findFillers(w)), 'um uh');
w = words('do you know him'); assert.strictEqual(L.findFillers(w).size, 0, 'a real question is left alone');
w = words('it is, you know, simple'); assert.strictEqual(picked(w, L.findFillers(w)), 'you know,');
w = words('welcome to the show welcome to the show everyone'); assert.strictEqual(picked(w, L.findRetakes(w)), 'welcome to the show');
w = words('today we will today we will talk about light'); assert.strictEqual(picked(w, L.findRetakes(w)), 'today we will');
w = words('the the camera is very very good'); assert.strictEqual(picked(w, L.findRetakes(w)), 'the');
w = words('one two three four five six seven eight nine ten eleven twelve one two three'); assert.strictEqual(L.findRetakes(w).size, 0, 'a far repeat without a pause is not a retake');
w = words('we can start now ok one two three four five six seven eight we can start now', { 13: 1.2 }); assert(L.findRetakes(w).has(0), 'after a pause a later restart counts');

/* B12 */
const ev = (key, o = {}) => Object.assign({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }, o);
assert.strictEqual(L.comboOf(ev(' ')), 'space'); assert.strictEqual(L.comboOf(ev('Z', { metaKey: true, shiftKey: true })), 'mod+shift+z');
assert.strictEqual(L.comboOf(ev('?', { shiftKey: true })), '?'); assert.strictEqual(L.comboOf(ev('Escape')), ''); assert.strictEqual(L.comboOf(ev('Tab')), '');
const r = L.assign({}, 'split', 'm'); assert.strictEqual(r.taken, 'marker'); const m = L.keymap(r.overrides);
assert.strictEqual(L.commandFor(m, 'm'), 'split'); assert.strictEqual(L.commandFor(m, 's'), null); assert.deepStrictEqual(m.marker, []);
assert.strictEqual(L.commandFor(L.keymap(L.assign({}, 'tool:text', 't').overrides), 't'), 'tool:text', 'any command can be bound');
assert.deepStrictEqual(L.keymap(L.assign({}, 'undo', '').overrides).undo, []);
assert.strictEqual(L.label('mod+shift+z'), 'Ctrl + Shift + Z'); assert.strictEqual(L.label('+'), '+');
assert.strictEqual(L.filterCommands([{ label: 'Export video', keywords: 'save mp4' }, { label: 'Undo' }], 'mp4 exp').length, 1);

/* B16 */
const tt = L.platform('tiktok');
assert.deepStrictEqual(L.covered({ cx: 360, cy: 600, w: 400, h: 100 }, tt, 720, 1280), []);
assert.deepStrictEqual(L.covered({ cx: 360, cy: 1200, w: 400, h: 100 }, tt, 720, 1280), ['Caption and menu']);
assert(L.covered({ cx: 690, cy: 700, w: 100, h: 60 }, tt, 720, 1280).includes('Buttons'));
L.PLATFORMS.forEach((p) => p.zones.forEach(([x, y, zw, zh]) => assert(x >= 0 && y >= 0 && x + zw <= 1.001 && y + zh <= 1.001, p.id)));

/* B32 */
assert.strictEqual(L.saverActive('auto', { level: 0.15, charging: false }), true); assert.strictEqual(L.saverActive('auto', { level: 0.15, charging: true }), false);
assert.strictEqual(L.saverActive('off', { slow: true }), false); assert.strictEqual(L.saverActive('on', {}), true);
assert.strictEqual(L.isSlow(Array(50).fill(80)), true); assert.strictEqual(L.isSlow(Array(50).fill(33)), false); assert.strictEqual(L.isSlow([200]), false);

/* B30 */
Object.values(L.MODELS).forEach((x) => assert(x.name && x.mb > 0));
console.log('PASS s121: seeded render, fillers and retakes, shortcuts, safe areas, saver, model sizes');
