// Runs the Genesis Editor core tests (genesis/editor/tests) as part of the normal unit run.
const { spawnSync } = require('child_process'), path = require('path');
const r = spawnSync(process.execPath, [path.join(__dirname, '../../editor/tests/run.js')], { encoding: 'utf8' });
process.stdout.write((r.stdout || '') + (r.stderr || ''));
process.exit(r.status === 0 ? 0 : 1);
