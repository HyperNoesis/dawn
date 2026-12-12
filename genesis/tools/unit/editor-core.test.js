// Bridges the new editor core tests (genesis/editor/tests) into the existing `npm run test:unit` runner.
const { spawnSync } = require('child_process'), path = require('path');
const r = spawnSync(process.execPath, [path.join(__dirname, '..', '..', 'editor', 'tests', 'run.js')], { encoding: 'utf8' });
process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
process.exit(r.status === 0 ? 0 : 1);
