// Builds vendor/longpipe/dist/longpipe-runtime.js from the vendored TS source.
// Usage (from genesis/):  npm i --no-save esbuild && node scripts/build-longpipe.mjs
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// Set ESBUILD_DIR to a node_modules folder holding esbuild if it is not installed locally.
const req = createRequire(process.env.ESBUILD_DIR ? process.env.ESBUILD_DIR + '/' : import.meta.url)
const { build } = req('esbuild')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'longpipe')
const tildeAlias = {
  name: 'tilde-alias',
  setup(b) { b.onResolve({ filter: /^~\// }, a => ({ path: resolve(root, 'src', a.path.slice(2)) })) },
}
const result = await build({
  entryPoints: [resolve(root, 'entry.ts')],
  outfile: resolve(root, 'dist', 'longpipe-runtime.js'),
  bundle: true, format: 'esm', target: 'es2020', minify: true, legalComments: 'none',
  banner: { js: '/* Longpipe runtime vendored by Genesis. MIT, (c) 2026 Sam Bhattacharyya. See vendor/longpipe/LICENSE and VENDOR.md. */' },
  loader: { '.wgsl': 'text', '.glsl': 'text' },
  plugins: [tildeAlias],
  metafile: true, logLevel: 'info',
})
const out = Object.values(result.metafile.outputs)[0]
console.log('bytes:', out.bytes)
