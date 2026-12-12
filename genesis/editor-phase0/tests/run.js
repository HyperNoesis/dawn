// Runs every *.test.js under editor/tests/unit (plain Node, no dependencies).
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('./unit/', import.meta.url));
let failed = 0;
for (const f of readdirSync(dir).filter((n) => n.endsWith('.test.js')).sort()) {
  console.log('# ' + f);
  const r = spawnSync(process.execPath, [dir + f], { encoding: 'utf8' });
  process.stdout.write((r.stdout || '') + (r.stderr || ''));
  if (r.status !== 0) { failed++; console.log('FAILED: ' + f); }
}
console.log(failed ? failed + ' editor test file(s) failed' : 'all editor tests passed');
process.exit(failed ? 1 : 0);
