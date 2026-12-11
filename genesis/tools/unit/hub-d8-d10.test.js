// Design Vision v3, D8 to D10: hub tokens, lint gate 1 for the hub / camera / system files, Library and Projects wiring, system copy.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// 1. Hub contrast (5.5). Light and dark values are read from css/tokens.css.
const tok = read('css/tokens.css');
const block = (sel) => { const i = tok.indexOf(sel); assert(i >= 0, sel); return tok.slice(i, tok.indexOf('\n}', i)); };
const vars = (b) => Object.fromEntries([...b.matchAll(/--([\w-]+):(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
const lum = (h) => { const c = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const [name, sel, bgs] of [['light', ':root[data-theme="light"]{', ['a-shell', 'a-canvas']], ['dark', ':root{\n  color-scheme:dark;', ['a-shell', 'a-raised']]]) {
  const v = vars(block(sel));
  for (const bg of bgs) {
    for (const fg of ['a-text', 'a-text-2', 'a-accent-text', 'a-record', 'a-success', 'a-warning', 'a-error', 'a-pro-tx', 'a-fn-ai']) {
      if (!v[fg]) continue;
      assert(ratio(v[fg], v[bg]) >= 4.5, `${name}: ${fg} on ${bg} is ${ratio(v[fg], v[bg]).toFixed(2)}`);
    }
  }
  assert(ratio(v['a-on-accent'], v['a-accent']) >= 4.5, name + ': on-accent');
  assert(ratio(v['a-border-input'], v['a-shell']) >= 3, name + ': input border');
  assert(ratio('#FFFFFF', v['a-pro']) >= 4.5, name + ': white on Pro');
}
assert(/--a-r-chip:6px; --a-r-control:6px; --a-r-panel:10px; --a-r-sheet:16px/.test(tok), 'hub radii are 6/6/10/16');

// 2. Lint gate 1 on the D8 to D10 files (no gradients, radii on scale, 12 px floor, no stray hex).
const files = ['library.html', 'projects.html', 'subscription.html', 'profile.html', 'direct.html', 'record.html', 'cam.html', 'remote.html', 'take.html',
  'css/hub-v3.css', 'css/camera-v3.css', 'css/system-v3.css', 'css/atelier-screens.css', 'js/library-page.js', 'js/system-ui.js', 'js/first-run.js'];
const okRad = /^(var\([^)]*\)|0|6px|10px|16px|50%|999px|100%|inherit)(\s+(var\([^)]*\)|0|6px|10px|16px))*$/;
const hexOk = new Set(['css/hub-v3.css', 'css/system-v3.css']);                 // token-level files
for (const f of files) {
  const s = read(f);
  assert(!/(linear|radial|conic)-gradient/.test(s), f + ': gradient');
  for (const m of s.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/g)) assert(+m[1] >= 12, f + ': font-size ' + m[1]);
  for (const m of s.matchAll(/border-radius\s*:\s*([^;}"']+)/g)) assert(okRad.test(m[1].trim()), f + ': radius ' + m[1].trim());
  if (!hexOk.has(f)) for (const m of s.matchAll(/#[0-9a-fA-F]{6}\b/g)) assert(['#0C0C0D', '#F6F5F2', '#00b140'].includes(m[0]), f + ': stray hex ' + m[0]);
}

// 3. Library, Projects, links.
const lib = read('library.html'), page = read('js/library-page.js'), proj = read('projects.html');
for (const f of ['all', 'take', 'project', 'export', 'room', 'audio', 'pro']) assert(lib.includes('data-f="' + f + '"'), 'chip ' + f);
for (const w of ['Could not read your library. Your files are safe.', 'Record or import a video.']) assert((lib + page).includes(w), w);
for (const w of ['dup', 'backup', 'del', 'rename', 'restore', 'FMAP', 'selecting']) assert(page.includes(w), 'library parity: ' + w);
assert(/location\.replace\('library\.html'/.test(proj) && /filter=/.test(proj), 'projects redirects with filter');
for (const f of ['home.html', 'profile.html', 'studio.html', 'settings.html', 'call.html']) assert(!/href="projects\.html"/.test(read(f)), f + ' still links to Projects');

// 4. System copy (section 11) and rules.
const sys = read('js/system-ui.js');
const want = ['Offline. Editing keeps working; sharing needs a connection.', "Camera is blocked. Allow it in your browser's site settings, then tap Start camera. You can also import a video.",
  "Microphone is blocked. Allow it in your browser's site settings. Recording without sound is possible.", 'Storage is full. Your recording so far is saved. Clean up to continue.',
  'Update ready. Reload to apply.', 'Recovered your last recording. Open it.', 'Not available: start the camera first.'];
for (const w of want) assert(sys.includes(w), 'copy: ' + w);
assert(read('js/net-status.js').includes(want[0]), 'offline row copy');
assert(!/controllerchange[\s\S]{0,200}location\.reload\(\)/.test(read('js/nav.js').split('D10 (screen 30)')[1] || ''), 'nav.js must not reload by itself');
for (const [f, re] of [['js/cam.js', /try ' \+ tries \+ ' of 6/], ['js/remote.js', /try ' \+ tries \+ ' of 6/]]) assert(re.test(read(f)), f + ': reconnect copy');
assert(read('js/cam.js').includes('Connection lost. Your camera is still on. Rejoin'), 'call dropped copy');
console.log('PASS hubs D8 to D10: tokens, lint, Library, Projects redirect, camera pages, system copy');
