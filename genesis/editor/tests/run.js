// Runs every *.test.js under genesis/editor/tests/unit. Exit code 1 if any fails.
import { readdirSync } from 'fs';
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'unit');
let failed = 0;
for (const f of readdirSync(dir).filter((n) => n.endsWith('.test.js')).sort()) {
  const r = spawnSync(process.execPath, [path.join(dir, f)], { encoding: 'utf8' });
  process.stdout.write((r.stdout || '') + (r.stderr || ''));
  if (r.status !== 0) { failed++; console.log('FAILED: ' + f); }
}
console.log(failed ? failed + ' editor test file(s) failed' : 'editor core tests passed');
process.exit(failed ? 1 : 0);
