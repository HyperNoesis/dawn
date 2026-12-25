// Editing by voice: what a spoken sentence turns into.
const assert = require('assert'), path = require('path');
const L = require(path.join(__dirname, '../../js/ed/s55-agent-logic.js'));
global.EdAgentLogic = L; require(path.join(__dirname, '../../js/ed/agent-plus.js'));
const kind = (q, waiting) => L.voiceCommand(q, waiting).kind;
for (const q of ['Apply.', 'Yes, apply it', 'do it', 'Oya do am', 'go ahead please']) assert.strictEqual(kind(q, true), 'apply', q);
assert.strictEqual(kind('apply it', false), 'none');
for (const q of ['No', 'not now', "don't"]) assert.strictEqual(kind(q, true), 'skip', q);
assert.strictEqual(kind('Undo that.', false), 'undo');
assert.strictEqual(kind('Can you make it warmer please?', false), 'plan');
assert.strictEqual(kind('make it vertical', true), 'plan');
assert.strictEqual(kind('how are you', false), 'none');
assert.strictEqual(kind('what is a good hook', false), 'none');
console.log('PASS voice editing commands');
