// Design Vision v3, D11: manifest covers every asset, licence per asset, authored LUTs are valid, thumbnails are live not gradients.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
globalThis.window = globalThis; require(path.join(root, 'js/ed/model.js')); const M = globalThis.EdModel;
const Lut = require(path.join(root, 'js/lut.js')), { LOOKS, grade } = require(path.join(root, 'tools/make-luts.js'));
const man = JSON.parse(read('assets/manifest.json')), by = new Map(man.assets.map((a) => [a.id, a]));
assert.strictEqual(by.size, man.assets.length, 'manifest ids are unique');

// 1. Every asset has the section 10 fields, a licence, and premium flags off (section 19).
for (const a of man.assets) {
  for (const k of ['id', 'type', 'name', 'license', 'author', 'tags', 'pro', 'ai', 'metered', 'preview', 'sizeKB']) assert(k in a, a.id + ' lacks ' + k);
  assert(a.license && a.license.length, a.id + ' licence');
  assert(a.pro === false && a.metered === false, a.id + ': premium is undecided, flags stay false');
  if (a.file) assert(fs.existsSync(path.join(root, a.file)), a.id + ' file missing: ' + a.file);
  if (a.licenseFile) assert(fs.existsSync(path.join(root, a.licenseFile)), a.id + ' licence file missing');
}
// 2. Everything the app ships appears in the manifest.
for (const f of M.FX) assert(by.has('fx.' + f.id), 'effect ' + f.id);
for (const t of M.TRANSITIONS) assert(by.has('tr.' + t.id), 'transition ' + t.id);
for (const l of LOOKS) assert(by.has('look.' + l.id), 'look ' + l.id);
for (const f of fs.readdirSync(path.join(root, 'assets/fonts')).filter((n) => n.endsWith('.woff2'))) assert(by.has('font.' + f.replace('.woff2', '').toLowerCase()), 'font ' + f);
for (const f of fs.readdirSync(path.join(root, 'assets/environments')).filter((n) => /\.(jpg|png)$/.test(n))) assert(by.has('room.' + f.replace(/\.(jpg|png)$/, '')), 'room ' + f);
const sfxNames = [...read('js/ed/sfx.js').matchAll(/^\s*\['([A-Za-z ]+)', [\d.]+, /gm)].map((m) => m[1]); assert(sfxNames.length >= 10);
for (const n of sfxNames) assert(by.has('sfx.' + n.toLowerCase().replace(/\s+/g, '-')), 'sound ' + n);
// 3. Fonts: OFL only, licence text shipped.
for (const a of man.assets.filter((x) => x.type === 'font')) assert(a.license === 'OFL-1.1' && a.licenseFile, a.id);
// 4. LUTs: valid .cube, identity for Natural, in range, and the file matches the maths.
for (const l of LOOKS) {
  const lut = Lut.parse(read('assets/luts/' + l.id + '.cube')); assert.strictEqual(lut.size, 17);
  for (const v of lut.data) assert(v >= 0 && v <= 1, l.id + ' out of range');
  for (const [r, g, b] of [[0, 0, 0], [1, 1, 1], [0.5, 0.5, 0.5], [0.8, 0.4, 0.2], [0.1, 0.6, 0.9]]) {
    const got = Lut.lookup(lut, r, g, b), want = grade(l, r, g, b);
    for (let c = 0; c < 3; c++) assert(Math.abs(got[c] - want[c]) < 0.02, l.id + ' lookup ' + [r, g, b] + ' channel ' + c + ': ' + got[c] + ' vs ' + want[c]);
  }
}
const id = Lut.parse(read('assets/luts/none.cube')), px = Uint8ClampedArray.from([10, 200, 90, 255, 255, 0, 128, 255]), before = Array.from(px);
Lut.apply(id, px, 1); for (let i = 0; i < px.length; i++) assert(Math.abs(px[i] - before[i]) <= 1, 'Natural is identity');
const mono = Lut.parse(read('assets/luts/mono.cube')), g = Uint8ClampedArray.from([200, 40, 40, 255]); Lut.apply(mono, g, 1); assert(Math.abs(g[0] - g[1]) < 3 && Math.abs(g[1] - g[2]) < 3, 'mono has no colour');
assert.throws(() => Lut.parse('LUT_3D_SIZE 2\n0 0 0\n'), /Bad .cube/);
// 5. Thumbnails are live: no gradient tile rules, panels use EdPreviews, page loads it after the engine.
const css = read('css/editor-pro.css');
assert(!/\.(fx|tr)-[a-zA-Z]+[^{]*\{[^}]*gradient/.test(css), 'no gradient effect or transition thumbnails');
const panels = read('js/ed/panels.js'); assert(panels.includes("EdPreviews.tile('fx'") && panels.includes("EdPreviews.tile('tr'"), 'panels use live previews');
const html = read('editor-pro.html'); assert(html.indexOf('js/ed/engine.js') < html.indexOf('js/ed/previews.js') && html.indexOf('js/ed/previews.js') < html.indexOf('js/ed/panels.js'), 'script order');
const pv = read('js/ed/previews.js'); assert(pv.includes('_fx(') && pv.includes('_trans('), 'previews call the real engine');
console.log('PASS D11 library: ' + man.assets.length + ' assets in the manifest, ' + LOOKS.length + ' LUTs, live previews');
