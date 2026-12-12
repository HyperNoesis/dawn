/* Runs the Phase 0 to 1.8 engine tests kept in genesis/editor-phase0/. */
require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, '../../editor-phase0/tests/run.js')], { stdio: 'inherit' });
