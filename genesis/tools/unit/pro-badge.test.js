// C-06, C-07, K-13: one Pro badge, a toolbar count, a paywall that never blocks and never counts down.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..');
const P = require(path.join(root, 'js/pro.js'));
const proj = { tracks: [{ clips: [{ pro: true }, {}] }, { clips: [{ pro: true }] }] };
assert.strictEqual(P.count(proj), 2); assert.strictEqual(P.count({ tracks: [] }), 0); assert.strictEqual(P.count(null), 0);
assert.strictEqual(P.COPY.proAtExport(['Glitch', 'Aurora']), '2 Pro items: Glitch, Aurora. Replace with free or upgrade.');   // copy bank, section 11
assert(/1 Pro item: X\./.test(P.COPY.proAtExport(['X'])));
const src = fs.readFileSync(path.join(root, 'js/pro.js'), 'utf8');
assert(!/countdown|setInterval|expires|hurry|limited time/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'a paywall has no countdown');
assert(/Restore purchase/.test(src) && /Close/.test(src) && /aria-modal/.test(src), 'paywall has restore and close');
// one badge: the old per-surface styles are gone, every surface uses .pro-badge
assert(!/procorner/.test(fs.readFileSync(path.join(root, 'js/ed/ui.js'), 'utf8')), 'clip uses the shared badge');
assert(/pro-badge/.test(fs.readFileSync(path.join(root, 'js/library-page.js'), 'utf8')), 'library cards use the shared badge');
assert(/GenesisPro/.test(fs.readFileSync(path.join(root, 'js/ed/panels.js'), 'utf8')), 'export rows use the shared badge');
assert(/id="proCount"/.test(fs.readFileSync(path.join(root, 'editor-pro.html'), 'utf8')), 'toolbar count exists');
console.log('PASS pro badge, count and paywall');
