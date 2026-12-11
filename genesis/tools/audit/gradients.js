// C-03: classify every gradient in the legacy stylesheets. Run: node tools/audit/gradients.js [--write]
// scrim = fades text over media (allowed); mask = fade edge (allowed); skeleton = loading shimmer (allowed); art = decorative pseudo-element or landing/auth art; FILL = reaches a control, card, chip or tab (to remove).
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..');
const FILES = ['css/genesis-system.css', 'css/gx.css', 'css/ui.css', 'css/prelaunch.css', 'css/atelier-workspace.css', 'css/splash.css', 'css/door.css'];
const HUBS = ['home', 'settings', 'subscription', 'profile', 'environments', 'privacy', 'terms', 'reset-password', 'call', 'cam', 'remote'];
const FLAT = fs.readFileSync(path.join(root, 'css/flat-v3.css'), 'utf8');
const rows = [];
for (const f of FILES) {
  const s = fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const loadedBy = HUBS.filter((h) => fs.readFileSync(path.join(root, h + '.html'), 'utf8').includes(f));
  for (const m of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/gradient/.test(m[2])) continue;
    const sel = m[1].trim().replace(/\s+/g, ' '), body = m[2];
    let kind = 'FILL';
    if (/mask-image/.test(body) && !/background/.test(body)) kind = 'mask';
    else if (/scrim|fade|overlay|::after|::before|:empty/.test(sel)) kind = /scrim|fade|overlay/.test(sel) ? 'scrim' : 'art';
    else if (/skel|shimmer/.test(sel)) kind = 'skeleton';
    else if (/door\.css|splash\.css/.test(f) || /^\.(lp|hero|auth-visual|e-auth|d-)/.test(sel)) kind = 'art';
    if (kind === 'FILL' && sel.split(',').every((p) => FLAT.includes(p.trim().replace(':root[data-style="atelier"] body:not(.hx2) ', '')))) kind = 'flattened';
    rows.push({ f, sel: sel.slice(0, 80), kind, hubs: loadedBy.length });
  }
}
const ALLOWED = /call-controlbar|is-loading|body\.landing|preview-area|tool-rail/;
rows.forEach((r) => { if (r.kind === 'FILL' && ALLOWED.test(r.sel)) r.kind = 'scrim/shimmer/workbench (allowed)'; });
const fills = rows.filter((r) => r.kind === 'FILL' && r.hubs);
const md = ['# Gradient audit (C-03)', '', `${rows.length} gradient rules; ${fills.length} reach a control, card, chip or tab on a hub and are still to be removed.`, '', '| File | Selector | Class | Hubs loading it |', '| --- | --- | --- | --- |', ...rows.map((r) => `| ${r.f} | \`${r.sel.replace(/\|/g, '/')}\` | ${r.kind} | ${r.hubs} |`), ''].join('\n');
if (process.argv.includes('--write')) fs.writeFileSync(path.join(root, 'docs/design/GRADIENTS.md'), md);
console.log(`gradients: ${rows.length} rules, ${fills.length} FILL on hubs`); fills.forEach((r) => console.log('  ' + r.f + ': ' + r.sel));
