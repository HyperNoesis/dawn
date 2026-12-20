// D12: the node-runnable gates stay green inside the normal unit run (lint, contrast), plus the Remote whitelist and Library folder wiring.
const { spawnSync } = require('child_process'), path = require('path'), fs = require('fs'), assert = require('assert');
const root = path.join(__dirname, '../..');
for (const g of ['lint.js', 'contrast.js']) { const r = spawnSync('node', [path.join(root, 'tools/audit', g)], { encoding: 'utf8' }); assert.strictEqual(r.status, 0, g + ' failed:\n' + r.stdout); }
globalThis.window = globalThis; require(path.join(root, 'js/prompter-core.js')); const core = globalThis.VS.PrompterCore;
assert.strictEqual(core.parseRemoteCmd({ type: 'remote', cmd: 'record' }), 'record'); assert.strictEqual(core.parseRemoteCmd({ type: 'remote', cmd: 'stop' }), 'stop');
assert.strictEqual(core.parseRemoteCmd({ type: 'remote', cmd: 'delete-everything' }), null);
const rem = fs.readFileSync(path.join(root, 'js/prompter-remote.js'), 'utf8'); assert(rem.includes('remoteRecord'), 'receiver acts on record and stop');
const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
assert(/remoteRecord = \(on\) => \{ const b = els\.recordBtn; if \(!b \|\| b\.disabled\) return false/.test(app), 'Remote cannot start the camera: it needs the Record button to be enabled');
// modelDownload was removed from Studio on purpose (Longpipe fetches its own weights; no MODNet sheet before Start)
for (const k of ['GenesisSystem.permission', 'GenesisSystem.storageSheet']) assert(app.includes(k.replace('GenesisSystem', 'window.GenesisSystem')) || app.includes(k), k + ' is called from Studio');
const lib = fs.readFileSync(path.join(root, 'js/library-page.js'), 'utf8'); assert(lib.includes('moveSheet') && lib.includes('genesis.library.view'), 'Library has Move to and a list view');
console.log('PASS D12 gates: lint, contrast, Remote whitelist, Studio sheets, Library Move to');
