// Gate 1 (Design Vision v3, section 16): token lint. Exit 1 on any violation. Run: node tools/audit/lint.js [--list]
// Scope: workbench and hub stylesheets plus the inline <style> of their pages. Legacy surfaces (landing, door art, internal labs) are listed in OUT_OF_SCOPE with a reason.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..');
const CSS = ['css/tokens.css', 'css/editor-pro.css', 'css/editor-v3.css', 'css/editor-layout.css', 'css/studio-v3.css', 'css/studio-workspace.css', 'css/atelier-workspace.css',
  'css/atelier-screens.css', 'css/components.css', 'css/hub-v3.css', 'css/camera-v3.css', 'css/system-v3.css', 'css/legal-v3.css', 'css/targets-v3.css', 'css/library-v3.css', 'css/settings-v3.css', 'css/tabbar.css', 'css/broadcast.css'];
<<<<<<< HEAD
const HTML = ['home.html', 'privacy.html', 'terms.html', 'reset-password.html', 'audio.html', 'editor-pro.html', 'studio.html', 'library.html', 'projects.html', 'subscription.html', 'profile.html', 'settings.html', 'environments.html', 'auth.html', 'take.html', 'mix.html', 'call.html', 'cam.html', 'remote.html', 'direct.html', 'record.html', 'kit.html'];
const OUT_OF_SCOPE = { 'css/door.css': 'auth scene art (decorative, not a control)', 'css/landing-atelier.css': 'public landing hero (3D art allowed by screen 2)', 'css/genesis-system.css': 'legacy, not loaded by rebuilt screens', 'css/ui.css': 'legacy', 'css/gx.css': 'legacy', 'css/home-v2.css': 'Home keeps its layout (rule H)' };
// Q-01: pages that are not linted must say why. A page in neither list fails the gate, so no page can be left out by accident.
const PAGE_OUT_OF_SCOPE = {
  'landing.html': 'public landing: hero art and 3D allowed by screen 2; moves to tokens in D19', 'index.html': 'copy of landing.html (same page)',
  'admin.html': 'screen 34, moves to tokens in D19', 'editor-classic.html': 'legacy editor, retired after parity (L-03)',
  'benchmark.html': 'internal lab (screen 35)', 'blindtest.html': 'internal lab (screen 35)', 'components.html': 'internal lab (screen 35)', 'design.html': 'internal lab (screen 35)',
  'desklabel.html': 'internal lab (screen 35)', 'longpipe-lab.html': 'internal lab (screen 35)', 'ppmatting-lab.html': 'internal lab (screen 35)', 'tests.html': 'internal test page (screen 35)'
};
const RAD = /^(var\([^)]*\)|0|6px|10px|16px|50%|999px|100%|inherit|unset|initial)(\s+(var\([^)]*\)|0|6px|10px|16px|50%))*$/;
const FLOAT = /(^|[\s.>#,])(toast|sheet|menu|popover|popup|modal|dialog|tray|drawer|tooltip|tip|banner|dock|scrim|picker-pop|float[\w-]*)([\s.:>,#\[]|$)|\.(knob|handle|thumb)\b|::-(webkit|moz)-slider-thumb/i;   // things that float may carry a shadow
=======
const HTML = ['editor-pro.html', 'studio.html', 'library.html', 'projects.html', 'subscription.html', 'profile.html', 'settings.html', 'environments.html', 'auth.html', 'take.html', 'mix.html', 'call.html', 'cam.html', 'remote.html', 'direct.html', 'record.html', 'kit.html'];
const OUT_OF_SCOPE = { 'css/door.css': 'auth scene art (decorative, not a control)', 'css/landing-atelier.css': 'public landing hero (3D art allowed by screen 2)', 'css/genesis-system.css': 'legacy, not loaded by rebuilt screens', 'css/ui.css': 'legacy', 'css/gx.css': 'legacy', 'css/home-v2.css': 'Home keeps its layout (rule H)' };
const RAD = /^(var\([^)]*\)|0|6px|10px|16px|50%|999px|100%|inherit|unset|initial)(\s+(var\([^)]*\)|0|6px|10px|16px|50%))*$/;
const FLOAT = /(toast|sheet|menu|pop|modal|dialog|tray|drawer|tip|float|banner|dock|scrim|overlay|picker|bar|handle|thumb|knob|dot)/i;   // things that float may carry a shadow
>>>>>>> origin/genesis/v3-design-complete
const list = process.argv.includes('--list'); let bad = 0;
const report = (f, rule, detail) => { bad++; if (list || bad <= 40) console.log(`  ${f}: ${rule}: ${detail}`); };
function lintCss(f, src, tokenFile) {
  const noComments = src.replace(/\/\*[\s\S]*?\*\//g, '');
  if (!tokenFile) for (const m of noComments.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g)) report(f, 'hex outside tokens.css', m[0]);
  for (const m of noComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim(), body = m[2];
    for (const g of body.matchAll(/(?:background(?:-image)?)\s*:[^;]*(linear|radial|conic)-gradient/g)) {
      if (/scrim|fade|skeleton|shimmer/i.test(sel)) continue;   // a scrim that fades text legibility over media is not a fill
      report(f, 'gradient', sel.slice(0, 60));
    }
    for (const r of body.matchAll(/border-radius\s*:\s*([^;]+)/g)) if (!RAD.test(r[1].trim().replace(/\s*!important/, ''))) report(f, 'radius', sel.slice(0, 50) + ' { ' + r[1].trim() + ' }');
    for (const r of body.matchAll(/(?:^|;|\s)font-size\s*:\s*(\d+(?:\.\d+)?)px/g)) if (+r[1] < 12 && !/ruler|\.tk\b|tick/i.test(sel)) report(f, 'font-size<12', sel.slice(0, 50) + ' ' + r[1] + 'px');
    for (const r of body.matchAll(/(?:^|;|\s)box-shadow\s*:\s*([^;]+)/g)) if (!/^none$|^inset|^0 0 0 \d+px/.test(r[1].trim()) && !FLOAT.test(sel)) report(f, 'shadow on non-floating', sel.slice(0, 50));
  }
}
<<<<<<< HEAD
for (const f of fs.readdirSync(root).filter((n) => n.endsWith('.html'))) if (!HTML.includes(f) && !PAGE_OUT_OF_SCOPE[f]) report(f, 'page is not linted and has no written reason', 'add it to HTML or PAGE_OUT_OF_SCOPE');
for (const f of CSS) lintCss(f, fs.readFileSync(path.join(root, f), 'utf8'), f === 'css/tokens.css');
for (const f of HTML) { const s = fs.readFileSync(path.join(root, f), 'utf8'); for (const m of s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) lintCss(f + ' <style>', m[1], false); }
console.log(bad ? `LINT FAIL: ${bad} violation(s)` : `PASS gate 1 lint: ${CSS.length} stylesheets and ${HTML.length} pages clean (stylesheets out of scope: ${Object.keys(OUT_OF_SCOPE).join(', ')}; pages out of scope with a reason: ${Object.keys(PAGE_OUT_OF_SCOPE).length})`);
=======
for (const f of CSS) lintCss(f, fs.readFileSync(path.join(root, f), 'utf8'), f === 'css/tokens.css');
for (const f of HTML) { const s = fs.readFileSync(path.join(root, f), 'utf8'); for (const m of s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) lintCss(f + ' <style>', m[1], false); }
console.log(bad ? `LINT FAIL: ${bad} violation(s)` : `PASS gate 1 lint: ${CSS.length} stylesheets and ${HTML.length} pages clean (out of scope: ${Object.keys(OUT_OF_SCOPE).join(', ')})`);
>>>>>>> origin/genesis/v3-design-complete
process.exit(bad ? 1 : 0);
