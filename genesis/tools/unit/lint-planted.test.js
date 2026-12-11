// D14 acceptance: the lint fails on a planted violation of each kind, and passes on the tree (against its baseline).
const path = require('path'), assert = require('assert');
const L = require(path.join(__dirname, '../audit/lint.js'));
const hits = (fn) => { L.found.length = 0; fn(); return L.found.map((x) => x.rule); };
const has = (rules, r) => assert(rules.includes(r), 'expected rule "' + r + '", got [' + rules.join(', ') + ']');
const none = (rules, r) => assert(!rules.includes(r), 'rule "' + r + '" should not fire, got [' + rules.join(', ') + ']');
// stylesheet rules
has(hits(() => L.lintCss('x.css', '.a{color:#123456}', false)), 'hex outside tokens.css');
has(hits(() => L.lintCss('x.css', '.card{background:linear-gradient(red,blue)}', false)), 'gradient');
has(hits(() => L.lintCss('x.css', '.card{border-radius:7px}', false)), 'radius');
has(hits(() => L.lintCss('x.css', '.card{font-size:11.5px}', false)), 'font-size<12');
// Q-03: a shadow on something that merely has "bar" or "dot" in its class is no longer exempt; a real sheet still is
has(hits(() => L.lintCss('x.css', '.timeline-bar{box-shadow:0 2px 4px #000}', true)), 'shadow on non-floating');
has(hits(() => L.lintCss('x.css', '.status-dot{box-shadow:0 1px 3px red}', true)), 'shadow on non-floating');
none(hits(() => L.lintCss('x.css', '.sheet{box-shadow:0 2px 4px red}', true)), 'shadow on non-floating');
none(hits(() => L.lintCss('x.css', '.gs-toast{box-shadow:0 2px 4px red}', true)), 'shadow on non-floating');
// Q-04: pills on status tags only
has(hits(() => L.lintCss('x.css', '.btn{border-radius:999px}', true)), 'pill outside status tag');
none(hits(() => L.lintCss('x.css', '.pro-badge{border-radius:999px}', true)), 'pill outside status tag');
// Q-02: inline style attributes, and colours written by JavaScript
has(hits(() => L.lintInline('x.html', '<div class="a" style="border-radius:12px">')), 'radius');
has(hits(() => L.lintInline('x.html', '<div style="font-size:11.5px">')), 'font-size<12');
has(hits(() => L.lintInline('x.html', '<div style="color:#5e6ad2">')), 'inline hex');
has(hits(() => L.lintInline('x.html', '<div style="background:linear-gradient(red,blue)">')), 'gradient');
none(hits(() => L.lintInline('x.html', '<input type="color" style="color:#5e6ad2" data-lint-ok>')), 'inline hex');
has(hits(() => L.lintJs('js/x.js', "el.style.color = '#ff00aa';")), 'js hex');
none(hits(() => L.lintJs('js/x.js', "el.style.color = 'var(--tx)';")), 'js hex');
none(hits(() => L.lintJs('js/x.js', "const swatch = '#ff00aa'; // lint-ok user colour")), 'js hex');
// Q-04: emoji in chrome
has(hits(() => L.lintEmoji('x.html', '<button>Save ✅</button>')), 'emoji in chrome');
has(hits(() => L.lintEmoji('x.js', "toast('Done 🎉')")), 'emoji in chrome');
none(hits(() => L.lintEmoji('x.js', "const STICKERS = '😀'")), 'emoji in chrome');
none(hits(() => L.lintEmoji('x.html', '<span>✓ ▲ ✦</span>')), 'emoji in chrome');   // text glyphs are C-05, not emoji
// the tree passes against its baseline, and Q-01: every hub and workbench page is in the list
const fs = require('fs'), base = JSON.parse(fs.readFileSync(path.join(__dirname, '../audit/lint-baseline.json'), 'utf8'));
const { fresh } = L.compare(L.collect(), base); assert.deepStrictEqual(fresh, [], 'new violations: ' + fresh.slice(0, 5).join('; '));
const pages = fs.readdirSync(path.join(__dirname, '../..')).filter((f) => f.endsWith('.html'));
for (const p of pages) assert(L.HTML.includes(p) || L.OUT_OF_SCOPE[p], p + ' is neither linted nor listed out of scope with a reason');
console.log('PASS lint: planted violation of each kind caught; tree clean against baseline; all ' + pages.length + ' pages linted or excused');
