// K-01: every shortcut sheet lists only keys that really do something on that page. Editor: js/ed/polish.js SHORTCUTS vs onKey in js/ed/ui.js. Studio: system-ui KEYS vs js/app.js.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const ui = rd('js/ed/ui.js'), polish = rd('js/ed/polish.js'), sys = rd('js/system-ui.js'), app = rd('js/app.js');
const onKey = ui.slice(ui.indexOf('function onKey(e)'), ui.indexOf('function addMarker'));
const EDITOR = require(path.join(root, 'js/ed/polish.js')).SHORTCUTS;
const need = {
  'Space': [onKey, /k === ' '/], 'S': [onKey, /k === 's'/], 'Delete or Backspace': [onKey, /k === 'delete'[\s\S]*backspace|backspace[\s\S]*delete/i], 'M': [onKey, /k === 'm'/], 'F': [onKey, /k === 'f'/],
  'J': [onKey, /k === 'j'/], 'K': [onKey, /k === 'k'/], 'L': [onKey, /k === 'l'/], 'Left / Right': [onKey, /arrowleft/], '+ and -': [onKey, /k === '\+'[\s\S]*k === '-'/],
  'Ctrl or Cmd + Z': [onKey, /mod && k === 'z'/], 'Ctrl or Cmd + Shift + Z (or Y)': [onKey, /e\.shiftKey \? redo\(\)[\s\S]*k === 'y'/], 'Ctrl or Cmd + C / V': [onKey, /k === 'c'[\s\S]*k === 'v'/],
  'Ctrl or Cmd + E': [onKey, /mod && k === 'e'/], 'Esc': [polish, /'Escape'/], '?': [polish, /e\.key === '\?'/],
};
for (const [label] of EDITOR) { assert(need[label], 'Editor sheet lists "' + label + '" but this test has no handler pattern for it'); assert(need[label][1].test(need[label][0]), 'Editor key "' + label + '" is on the sheet but nothing handles it'); }
const STUDIO = eval(sys.match(/const KEYS = (\[\[[\s\S]*?\]\]);/)[1]);
const sneed = { 'Space': /e\.key === ' '[\s\S]{0,80}recordBtn\.click/, 'Left and Right arrow': /'ArrowLeft'[\s\S]{0,400}advanceSlide/, '1 to 4': /\['1', '2', '3', '4'\]/, 'Page Up and Page Down': /'PageUp'[\s\S]{0,400}directorStep/, 'Esc': null };
for (const [label] of STUDIO) { assert(label in sneed, 'Studio sheet lists "' + label + '" with no pattern here'); if (sneed[label]) assert(sneed[label].test(app), 'Studio key "' + label + '" is on the sheet but app.js does not handle it'); }
assert(/shortcuts-studio-only|getElementById\('recordBtn'\)/.test(sys) && !/!window\.EdPolish && !typing/.test(sys), 'the ? sheet in system-ui opens only on Studio, and never beside the Editor sheet');
console.log('PASS k01: Editor sheet (' + EDITOR.length + ' keys) and Studio sheet (' + STUDIO.length + ' keys) list only keys that work');
