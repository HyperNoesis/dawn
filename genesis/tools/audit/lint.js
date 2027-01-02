// Gate 1 (Design Vision v3, section 16): token lint. Exit 1 on any NEW violation. Run: node tools/audit/lint.js [--list] [--update-baseline]
// Reads: stylesheets, <style> blocks, inline style="" attributes, colours written in JavaScript, pills outside status tags, emoji in chrome.
// Existing debt lives in tools/audit/lint-baseline.json (counted per file, rule, detail). The gate fails on anything not in the baseline, so debt can only shrink.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..');
const CSS = ['css/tokens.css', 'css/states.css', 'css/editor-pro.css', 'css/editor-v3.css', 'css/editor-layout.css', 'css/studio-v3.css', 'css/studio-workspace.css', 'css/atelier-workspace.css',
  'css/atelier-screens.css', 'css/components.css', 'css/hub-v3.css', 'css/camera-v3.css', 'css/system-v3.css', 'css/legal-v3.css', 'css/targets-v3.css', 'css/library-v3.css', 'css/settings-v3.css', 'css/tabbar.css', 'css/broadcast.css', 'css/internal-v3.css', 'css/admin-v3.css', 'css/flat-v3.css', 'css/live.css'];
const HTML = ['me.html', 'editor-pro.html', 'studio.html', 'library.html', 'projects.html', 'subscription.html', 'profile.html', 'appearance.html', 'video.html', 'settings.html', 'environments.html', 'auth.html', 'take.html', 'mix.html', 'call.html', 'live.html', 'cam.html', 'remote.html', 'direct.html', 'kit.html',
  'home.html', 'privacy.html', 'terms.html', 'reset-password.html', 'admin.html', 'components.html', 'tests.html', 'design.html', 'desklabel.html', 'audio.html', 'benchmark.html', 'blindtest.html', 'longpipe-lab.html', 'ppmatting-lab.html', 'image.html', 'cutout-blind-test.html'];
const JS = ['js/ed/ui.js', 'js/ed/panels.js', 'js/ed/previews.js', 'js/ed/extras.js', 'js/ed/polish.js', 'js/ed/transcript.js', 'js/studio-v3.js', 'js/studio-shell.js', 'js/system-ui.js', 'js/library-page.js', 'js/genesis-design.js', 'js/app.js', 'js/pro.js', 'js/tooltips.js', 'js/haptics.js', 'js/kit.js', 'js/broadcast.js', 'js/call.js', 'js/live/room.js', 'js/remote.js', 'js/projects-page.js'];
// Q-01: pages deliberately NOT linted, each with a written reason.
const OUT_OF_SCOPE = { 'downloads.html': 'shares the fixed palette of the download cards in js/downloads.js; not yet on tokens.css', 'team.html': 'standalone team page, plain system styling', 'review.html': 'standalone guest review page, plain system styling',
  'landing.html': 'public landing: hero art and 3D gradients are allowed by screen 2', 'index.html': 'same file as landing.html', 'editor-classic.html': 'being retired (L-03); redirect after one release with no hits',
  'css/door.css': 'auth scene art (decorative, not a control)', 'css/landing-atelier.css': 'public landing hero (3D art allowed by screen 2)', 'css/genesis-system.css': 'legacy, unlinking is C-02', 'css/ui.css': 'legacy', 'css/gx.css': 'legacy', 'css/home-v2.css': 'Home keeps its layout (rule H)' };
const RAD = /^(var\([^)]*\)|0|6px|10px|16px|50%|999px|100%|inherit|unset|initial)(\s+(var\([^)]*\)|0|6px|10px|16px|50%))*$/;
// Q-03: only these named components may carry a shadow, because only they float over other content.
const FLOAT = /(^|[\s.#>_-])(toast|sheet|menu|popover|modal|dialog|tray|drawer|tooltip|gs-tip|banner|dock|scrim|overlay|picker|mcard|gk-toast|gk-sheet|gk-dialog|gs-sheet|gs-toast)(?![a-z])/i;
// Q-04: a pill (999px) is for status tags only.
const PILL_OK = /(tag|badge|status|pill|count|dot|meter|toggle|switch|track|thumb|knob|progress|avatar|chip-status|rec|live|note)/i;
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;
const JS_HEX_OK = ['js/ed/model.js'];     // user colour presets (text colours, chroma-key colours) are content, not chrome
const found = [];
const report = (f, rule, detail) => found.push({ f, rule, detail, key: f + '|' + rule + '|' + detail });
function lintDecls(f, sel, body, floating) {
  for (const g of body.matchAll(/(?:background(?:-image)?)\s*:[^;]*(linear|radial|conic)-gradient/g)) { if (/scrim|fade|skeleton|shimmer/i.test(sel)) continue; report(f, 'gradient', sel.slice(0, 60)); }
  for (const r of body.matchAll(/border-radius\s*:\s*([^;]+)/g)) { const v = r[1].trim().replace(/\s*!important/, ''); if (!RAD.test(v)) report(f, 'radius', sel.slice(0, 50) + ' { ' + v + ' }'); else if (/(^|\s)999px/.test(v) && !PILL_OK.test(sel)) report(f, 'pill outside status tag', sel.slice(0, 50)); }
  for (const r of body.matchAll(/(?:^|;|\s)font-size\s*:\s*(\d+(?:\.\d+)?)px/g)) if (+r[1] < 12 && !/ruler|\.tk\b|tick/i.test(sel)) report(f, 'font-size<12', sel.slice(0, 50) + ' ' + r[1] + 'px');
  for (const r of body.matchAll(/(?:^|;|\s)box-shadow\s*:\s*([^;]+)/g)) if (!/^none$|^inset|^0 0 0 \d+px/.test(r[1].trim()) && !(floating !== undefined ? floating : FLOAT.test(sel))) report(f, 'shadow on non-floating', sel.slice(0, 50));
}
function lintCss(f, src, tokenFile) {
  const noComments = src.replace(/\/\*[\s\S]*?\*\//g, '');
  if (!tokenFile) for (const m of noComments.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g)) report(f, 'hex outside tokens.css', m[0]);
  for (const m of noComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) lintDecls(f, m[1].trim(), m[2]);
}
// Q-02: inline style="" attributes. Elements that are user colour pickers or brand marks opt out with data-lint-ok.
function lintInline(f, html) {
  for (const m of html.matchAll(/<([a-z0-9]+)\b([^>]*?)\sstyle="([^"]*)"([^>]*)>/gi)) {
    if (/data-lint-ok/.test(m[2] + m[4])) continue;
    const body = m[3].replace(/&quot;/g, '"'), tag = m[1] + (/class="([^"]*)"/.exec(m[2] + m[4]) ? '.' + /class="([^"]*)"/.exec(m[2] + m[4])[1].split(/\s+/)[0] : '');
    for (const h of body.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g)) report(f, 'inline hex', tag + ' ' + h[0]);
    lintDecls(f, 'inline ' + tag, body, false);
  }
}
// Q-02: colours written by JavaScript. Hex strings in chrome code must come from tokens.
function lintJs(f, src) {
  if (JS_HEX_OK.includes(f)) return;
  src.split('\n').forEach((line) => { if (/^\s*(\/\/|\*|\/\*)/.test(line) || /data-lint-ok|lint-ok/.test(line)) return; for (const h of line.matchAll(/['"`]#[0-9a-fA-F]{6}['"`]|['"`]#[0-9a-fA-F]{3}['"`]|[:\s(]#[0-9a-fA-F]{6}\b(?=[;'"` )])/g)) report(f, 'js hex', h[0].trim().replace(/['"`]/g, '')); });
}
// Q-04: no emoji in chrome. Sticker pickers and user text opt out with lint-ok on the line.
function lintEmoji(f, src) {
  src.split('\n').forEach((line, i) => { if (/lint-ok|STICKERS|<!--/.test(line) && !/<!--.*[^-]>/.test(line)) { if (/lint-ok|STICKERS/.test(line)) return; } if (EMOJI.test(line)) { const m = line.match(EMOJI); report(f, 'emoji in chrome', m[0] + ' near ' + line.trim().slice(0, 40).replace(/[^\x20-\x7E]/g, '')); } });
}
function collect() {
  found.length = 0;
  for (const f of CSS) { const p = path.join(root, f); if (fs.existsSync(p)) lintCss(f, fs.readFileSync(p, 'utf8'), f === 'css/tokens.css'); }
  for (const f of HTML) { const p = path.join(root, f); if (!fs.existsSync(p)) continue; const s = fs.readFileSync(p, 'utf8'); for (const m of s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) lintCss(f + ' <style>', m[1], false); lintInline(f, s.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '').replace(/<script[^>]*>[\s\S]*?<\/script>/g, '')); lintEmoji(f, s.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '').replace(/<script[^>]*>[\s\S]*?<\/script>/g, '')); }
  for (const f of JS) { const p = path.join(root, f); if (!fs.existsSync(p)) continue; const s = fs.readFileSync(p, 'utf8'); lintJs(f, s); lintEmoji(f, s); }
  return found.slice();
}
function counts(list) { const c = {}; list.forEach((v) => { c[v.key] = (c[v.key] || 0) + 1; }); return c; }
function compare(list, base) { const c = counts(list), fresh = []; for (const k in c) if (c[k] > (base[k] || 0)) fresh.push(k + (c[k] - (base[k] || 0) > 1 ? ' (x' + (c[k] - (base[k] || 0)) + ')' : '')); const fixed = Object.keys(base).filter((k) => (c[k] || 0) < base[k]); return { fresh, fixed }; }
module.exports = { lintCss, lintInline, lintJs, lintEmoji, found, collect, compare, counts, CSS, HTML, JS, OUT_OF_SCOPE };
if (require.main === module) {
  const BASE = path.join(__dirname, 'lint-baseline.json'), list = process.argv.includes('--list');
  const all = collect();
  if (process.argv.includes('--update-baseline')) { fs.writeFileSync(BASE, JSON.stringify(counts(all), Object.keys(counts(all)).sort(), 1) + '\n'); console.log('baseline written: ' + all.length + ' known violation(s) in ' + Object.keys(counts(all)).length + ' kind(s)'); process.exit(0); }
  const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : {}, { fresh, fixed } = compare(all, base);
  fresh.slice(0, list ? 9999 : 40).forEach((k) => console.log('  NEW ' + k.split('|').join(': ')));
  if (fixed.length) console.log('  ' + fixed.length + ' baseline entr' + (fixed.length === 1 ? 'y is' : 'ies are') + ' fixed. Run --update-baseline to shrink the debt list.');
  const debt = all.length - fresh.length;
  console.log(fresh.length ? `LINT FAIL: ${fresh.length} new violation(s)` : `PASS gate 1 lint: ${CSS.length} stylesheets, ${HTML.length} pages, ${JS.length} scripts; 0 new violations; ${debt} known debt item(s) in lint-baseline.json (out of scope: ${Object.keys(OUT_OF_SCOPE).join(', ')})`);
  process.exit(fresh.length ? 1 : 0);
}
