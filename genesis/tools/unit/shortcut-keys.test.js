// K-01: never list a key that does nothing.
const fs = require('fs'), path = require('path'), assert = require('assert'), r = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
const ui = r('js/ed/ui.js'), on = ui.slice(ui.indexOf('function onKey'), ui.indexOf('function onKey') + 4000);
for (const k of [' ', 's', 'm', 'f', 'j', 'k', 'l', '+', '-', 'delete', 'arrowleft']) assert(on.includes(`k === '${k}'`), 'Editor has no handler for ' + JSON.stringify(k));
for (const k of ['z', 'e', 'c', 'v']) assert(on.includes(`mod && k === '${k}'`), 'no Ctrl+' + k);
for (const f of ['js/system-ui.js', 'js/ed/polish.js']) assert(/J(,| \/)? ?K|\['J', .*\['K', .*\['L'/.test(r(f)), f + ' does not list J K L');
console.log('PASS shortcut keys match the sheet');
