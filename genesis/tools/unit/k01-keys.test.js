// K-01: every shortcut sheet lists only keys that really do something on that page. Editor: js/ed/polish.js SHORTCUTS vs onKey in js/ed/ui.js. Studio: system-ui KEYS vs js/app.js.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const ui = rd('js/ed/ui.js'), polish = rd('js/ed/polish.js'), sys = rd('js/system-ui.js'), app = rd('js/app.js');
const EDITOR = require(path.join(root, 'js/ed/polish.js')).SHORTCUTS;
const L = require(path.join(root, 'js/ed/s121-logic.js')), map = L.keymap({});
assert(ui.includes('root.Ed121UI.onKey(e)'), 'the editor does not send keys to the shortcut table');
const bound = (...c) => c.every((x) => !!L.commandFor(map, x));
const need = {
  'Space': bound('space'), 'S': bound('s'), 'Delete or Backspace': bound('delete', 'backspace'), 'M': bound('m'), 'F': bound('f'),
  'J': bound('j'), 'K': bound('k'), 'L': bound('l'), 'Left / Right': bound('arrowleft', 'arrowright'), '+ and -': bound('+', '-'),
  'Ctrl or Cmd + Z': bound('mod+z'), 'Ctrl or Cmd + Shift + Z (or Y)': bound('mod+shift+z', 'mod+y'), 'Ctrl or Cmd + C / V': bound('mod+c', 'mod+v'),
  'Ctrl or Cmd + E': bound('mod+e'), 'Ctrl or Cmd + K': bound('mod+k'), 'Esc': /'Escape'/.test(polish), '?': bound('?'),
  'Shift + S': bound('shift+s'), 'Shift + Delete': bound('shift+delete'), 'I and O': bound('i', 'o'), 'Up / Down': bound('arrowup', 'arrowdown'), 'N': bound('n'), 'Shift + D': bound('shift+d'),
  'Ctrl or ⌘ + X': bound('mod+x'), 'Ctrl or ⌘ + G': bound('mod+g'), 'Ctrl or ⌘ + L': bound('mod+l'),
};
for (const [label] of EDITOR) { assert(label in need, 'Editor sheet lists "' + label + '" but this test has no handler pattern for it'); assert(need[label], 'Editor key "' + label + '" is on the sheet but nothing handles it'); }
const STUDIO = eval(sys.match(/const KEYS = (\[\[[\s\S]*?\]\]);/)[1]);
const sneed = { 'Space': /e\.key === ' '[\s\S]{0,80}recordBtn\.click/, 'Left and Right arrow': /'ArrowLeft'[\s\S]{0,400}advanceSlide/, '1 to 4': /\['1', '2', '3', '4'\]/, 'Page Up and Page Down': /'PageUp'[\s\S]{0,400}directorStep/, 'Esc': null };
for (const [label] of STUDIO) { assert(label in sneed, 'Studio sheet lists "' + label + '" with no pattern here'); if (sneed[label]) assert(sneed[label].test(app), 'Studio key "' + label + '" is on the sheet but app.js does not handle it'); }
assert(/shortcuts-studio-only|getElementById\('recordBtn'\)/.test(sys) && !/!window\.EdPolish && !typing/.test(sys), 'the ? sheet in system-ui opens only on Studio, and never beside the Editor sheet');
console.log('PASS k01: Editor sheet (' + EDITOR.length + ' keys) and Studio sheet (' + STUDIO.length + ' keys) list only keys that work');
