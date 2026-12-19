const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('editor-pro.html');
const css = read('css/editor-detail-system.css');
const previous = html.indexOf('css/editor-signature.css');
const current = html.indexOf('css/editor-detail-system.css');
assert(previous >= 0, 'signature stylesheet is loaded');
assert(current > previous, 'detail system is loaded after signature styles');
const coverage = [
  '#home .htop', '#home .pcard', '#studio .sheet .sh-head',
  '#studio .sheet .row.sl', '#studio .sheet .chip',
  '#studio .sheet .ktabs', '#studio .sheet .grid.media',
  '#studio .sheet .fontgrid', '#studio .sheet .sfxrow',
  '#studio .sheet .crv', '.modal', '.mcard.exsheet',
  '.exsheet .est', '.ew-more-menu', '.top-menu',
  '@media (max-width:640px)', '@media (prefers-reduced-motion:reduce)'
];
for (const selector of coverage) assert(css.includes(selector), 'missing editor UI coverage: ' + selector);
assert(!css.includes('gradient('), 'decorative gradients are not permitted by Genesis design rules');
let depth = 0, comment = false;
for (let i = 0; i < css.length; i++) {
  if (!comment && css.slice(i, i + 2) === '/*') { comment = true; i++; continue; }
  if (comment && css.slice(i, i + 2) === '*/') { comment = false; i++; continue; }
  if (!comment) {
    if (css[i] === '{') depth++;
    if (css[i] === '}') depth--;
    assert(depth >= 0, 'CSS block closes before it opens');
  }
}
assert.strictEqual(depth, 0, 'CSS blocks are balanced');
assert.strictEqual(comment, false, 'CSS comments are closed');
console.log('PASS editor detail-system stylesheet coverage and structure');
