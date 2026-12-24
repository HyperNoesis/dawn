import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve(process.cwd(), 'public', 'downloads');
fs.mkdirSync(outDir, { recursive: true });
const outZip = path.join(outDir, 'genesis-the-district-standalone.zip');
const oldTar = path.join(outDir, 'genesis-the-district-standalone.tar.gz');

if (fs.existsSync(outZip)) fs.unlinkSync(outZip);
if (fs.existsSync(oldTar)) fs.unlinkSync(oldTar);

const pyScript = `
import os, zipfile

out_path = ${JSON.stringify(outZip)}
root = os.getcwd()
skip_dirs = {'node_modules', 'dist', '.git', 'data'}
skip_prefixes = ('public/downloads/',)
skip_files = {'.env'}

with zipfile.ZipFile(out_path, 'w', zipfile.ZIP_DEFLATED) as zf:
    for dirpath, dirnames, filenames in os.walk(root):
        rel_dir = os.path.relpath(dirpath, root).replace(os.sep, '/')
        dirnames[:] = [
            d for d in dirnames
            if d not in skip_dirs and not (rel_dir + '/' + d).lstrip('./').startswith('public/downloads')
        ]
        for fname in filenames:
            if fname in skip_files or fname.endswith('.log'):
                continue
            full = os.path.join(dirpath, fname)
            rel = os.path.relpath(full, root).replace(os.sep, '/')
            if any(rel.startswith(p) for p in skip_prefixes):
                continue
            zf.write(full, rel)
print(f"ZIP_OK {os.path.getsize(out_path)}")
`;

try {
  const output = execSync('python3 -', { input: pyScript, encoding: 'utf8' });
  console.log(output.trim());
  const stat = fs.statSync(outZip);
  console.log(`Created ${outZip} (${Math.round(stat.size / 1024)} KB)`);
} catch (err) {
  console.error('Failed to package ZIP archive:', err);
  process.exit(1);
}
