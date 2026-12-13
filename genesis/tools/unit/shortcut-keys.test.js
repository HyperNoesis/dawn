// K-01: never list a key that does nothing. Since step 1.21 the editor's keys are one table (Ed121.DEFAULT_KEYS) run by s121-ui.js.
const fs = require('fs'), path = require('path'), assert = require('assert'), r = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
const L = require('../../js/ed/s121-logic.js'), ui = r('js/ed/s121-ui.js');
assert(r('js/ed/ui.js').includes('root.Ed121UI.onKey(e)'), 'the editor does not send keys to the shortcut table');
for (const [id, keys] of Object.entries(L.DEFAULT_KEYS)) { assert(keys.length, id + ' has no key'); assert(ui.includes(`add('${id}'`), 'no command for shortcut ' + id); }
for (const k of ['space', 's', 'm', 'f', 'j', 'k', 'l', '+', '-', 'delete', 'arrowleft', 'mod+z', 'mod+e', 'mod+c', 'mod+v']) assert(L.commandFor(L.keymap({}), k), 'nothing bound to ' + k);
for (const f of ['js/ed/polish.js']) assert(/J(,| \/)? ?K|\['J', .*\['K', .*\['L'/.test(r(f)), f + ' does not list J K L');
console.log('PASS shortcut keys match the sheet');
