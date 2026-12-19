const Z = require('../../js/ed/s49-zip.js'); const assert = require('assert'); const { execFileSync } = require('child_process'); const fs = require('fs'), os = require('os'), path = require('path');
assert.strictEqual(Z.crc32(Buffer.from('123456789')), 0xCBF43926, 'crc32 check value');
const w = Z.writer(); const files = { 'a/one.txt': Buffer.from('hello'), 'two.bin': Buffer.from(Array.from({ length: 5000 }, (_, i) => i * 7 & 255)), 'ünï.txt': Buffer.from('x') };
Object.entries(files).forEach(([k, v]) => w.add(k, new Uint8Array(v)));
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'z')), 't.zip'); fs.writeFileSync(f, Buffer.concat(w.finish().map((u) => Buffer.from(u))));
try { execFileSync('unzip', ['-tq', f], { stdio: 'pipe' }); const out = execFileSync('unzip', ['-p', f, 'two.bin']); assert(out.equals(files['two.bin']), 'content survives'); } catch (e) { if (e.code === 'ENOENT') console.log('unzip missing, skipped external check'); else throw e; }
assert.strictEqual(w.count(), 3); console.log('s49-zip ok');
