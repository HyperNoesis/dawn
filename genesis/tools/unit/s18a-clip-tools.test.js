// S18a: Delete left, Delete right, Select later, Select earlier exist in the clip tool row and use the model's split.
const fs = require('fs'), path = require('path'), assert = require('assert');
const ui = fs.readFileSync(path.join(__dirname, '../../js/ed/ui.js'), 'utf8');
for (const label of ['Delete left', 'Delete right', 'Select later', 'Select earlier']) assert(ui.includes("'" + label + "'"), 'missing tool: ' + label);
// model behaviour the tools rely on: split then drop one side leaves exactly the other side
const M = require(path.join(__dirname, '../../js/ed/model.js'));
const mk = () => { const p = M.newProject('t', 'r16x9'); const c = M.baseClip({ type: 'video', assetId: 'a', start: 0, dur: 10, in: 0, speed: 1 }); M.addClip(p, c); return { p, c }; };
let { p, c } = mk(); let right = M.splitAt(p, c.id, 4); M.removeClip(p, c.id); M.tidy(p);
assert(Math.abs(M.duration(p) - 6) < 1e-6, 'delete left keeps the right 6 s, got ' + M.duration(p));
({ p, c } = mk()); right = M.splitAt(p, c.id, 4); M.removeClip(p, right); M.tidy(p);
assert(Math.abs(M.duration(p) - 4) < 1e-6, 'delete right keeps the left 4 s, got ' + M.duration(p));
console.log('PASS s18a: four clip tools present; split-and-drop leaves the right side');
