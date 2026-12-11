// K-01: the shortcut sheet and the Editor's key handler agree. Never list a key that does nothing.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..');
const ui = fs.readFileSync(path.join(root, 'js/ed/ui.js'), 'utf8');
const sys = fs.readFileSync(path.join(root, 'js/system-ui.js'), 'utf8');
const body = ui.slice(ui.indexOf('function onKey(e)'), ui.indexOf('function addMarker'));
const keys = eval(sys.match(/const KEYS = (\[\[[\s\S]*?\]\]);/)[1]);   // [[label, description], ...]
const NEEDS = {            // sheet label -> a pattern that must appear in onKey
  'Space': /k === ' '/, 'S': /k === 's'/, 'Delete': /k === 'delete'/, 'M': /k === 'm'/,
  'Ctrl or Cmd+Z': /mod && k === 'z'/, 'Ctrl or Cmd+Shift+Z': /e\.shiftKey \? redo\(\)/,
  'J': /k === 'j'/, 'K': /k === 'k'/, 'L': /k === 'l'/, 'Left and Right arrow': /arrowleft/, 'F': /k === 'f'/,
  'Ctrl or Cmd+E': /mod && k === 'e'/, '+ and -': /k === '\+'[\s\S]*k === '-'/,
};
for (const [label] of keys) assert(NEEDS[label], 'sheet lists "' + label + '" but this test has no handler pattern for it');
for (const [label] of keys) assert(NEEDS[label].test(body), 'key "' + label + '" is on the shortcut sheet but onKey does not handle it');
console.log('PASS k01: ' + keys.length + ' sheet keys all handled by the Editor');
