// D11: builds assets/manifest.json, one entry per shipped asset, in the section 10 shape.
// Premium is undecided (section 19), so every pro and metered flag is false. Deciding later is one edit here.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.window = globalThis; require(path.join(root, 'js/ed/model.js')); const M = globalThis.EdModel;
const { LOOKS } = require('./make-luts.js');
const e = (o) => Object.assign({ author: 'Genesis', pro: false, ai: false, metered: false }, o, ['effect', 'transition', 'sound'].includes(o.type) ? { builtin: true } : {});   // builtin: drawn or synthesised by code, nothing to download, so sizeKB 0 is the true size
const out = [];
const tags = { zigzag: ['wave'], wave: ['wave'], glitch: ['glitch', 'retro'], rgb: ['glitch', 'retro'], vhs: ['retro'], shake: ['motion'], pulse: ['beat'], glow: ['light'], ghost: ['motion'], mirror: ['geometry'], pixel: ['retro'], blur: ['soft'], flash: ['light'], bars: ['cinema'] };
for (const f of M.FX) out.push(e({ id: 'fx.' + f.id, type: 'effect', name: f.n, license: 'own', tags: tags[f.id] || [], preview: 'live:EdPreviews.fx(' + f.id + ')', sizeKB: 0 }));
for (const t of M.TRANSITIONS) out.push(e({ id: 'tr.' + t.id, type: 'transition', name: t.n, license: 'own', tags: ['transition'], preview: 'live:EdPreviews.transition(' + t.id + ')', sizeKB: 0 }));
for (const l of LOOKS) { const f = path.join(root, 'assets/luts', l.id + '.cube'); out.push(e({ id: 'look.' + l.id, type: 'look', name: l.name, license: 'own', tags: ['colour', 'lut'], file: 'assets/luts/' + l.id + '.cube', preview: 'live:Lut.apply(' + l.id + ')', sizeKB: Math.ceil(fs.statSync(f).size / 1024) })); }
const fonts = [['SpaceGrotesk-Variable.woff2', 'Space Grotesk', 'OFL-SpaceGrotesk.txt', 'Florian Karsten'], ['InstrumentSerif-Regular.woff2', 'Instrument Serif', 'OFL-InstrumentSerif.txt', 'Instrument'], ['InstrumentSerif-Italic.woff2', 'Instrument Serif Italic', 'OFL-InstrumentSerif.txt', 'Instrument'], ['Lora-Variable.woff2', 'Lora', 'OFL-Lora.txt', 'Cyreal']];
for (const [file, name, lic, author] of fonts) out.push(e({ id: 'font.' + file.replace(/\.woff2$/, '').toLowerCase(), type: 'font', name, author, license: 'OFL-1.1', licenseFile: 'assets/fonts/' + lic, tags: ['font'], file: 'assets/fonts/' + file, preview: 'live:font-face', sizeKB: Math.ceil(fs.statSync(path.join(root, 'assets/fonts', file)).size / 1024) }));
const sfx = [...fs.readFileSync(path.join(root, 'js/ed/sfx.js'), 'utf8').matchAll(/^\s*\['([A-Za-z ]+)', [\d.]+, /gm)].map((m) => m[1]);
for (const n of sfx) out.push(e({ id: 'sfx.' + n.toLowerCase().replace(/\s+/g, '-'), type: 'sound', name: n, license: 'own', tags: ['sound', 'synthesised'], preview: 'live:play', sizeKB: 0 }));
const envDir = path.join(root, 'assets/environments');
for (const f of fs.readdirSync(envDir).sort()) {
  if (!/\.(jpg|png)$/.test(f)) continue; const depth = /-depth\.png$/.test(f);
  out.push(e({ id: 'room.' + f.replace(/\.(jpg|png)$/, ''), type: depth ? 'depth-map' : 'room', name: f.replace(/\.(jpg|png)$/, '').replace(/-/g, ' '), license: depth ? 'Apache-2.0 (Depth Anything V2 Small)' : 'unreviewed', licenseNote: depth ? 'See LICENSES.md, Depth maps.' : 'Source and licence of this photo are not recorded in the repository. Review before a paid release.', tags: [depth ? 'depth' : 'room'], file: 'assets/environments/' + f, preview: 'file', sizeKB: Math.ceil(fs.statSync(path.join(envDir, f)).size / 1024) }));
}
fs.writeFileSync(path.join(root, 'assets/manifest.json'), JSON.stringify({ version: 1, generated_by: 'tools/build-manifest.js', premium: 'undecided: every pro and metered flag is false', assets: out }, null, 1) + '\n');
const un = out.filter((a) => a.license === 'unreviewed').length;
console.log('manifest: ' + out.length + ' assets, ' + un + ' with an unreviewed licence');
