// Builds the vendored Longpipe sources into vendor/longpipe/dist/:
//   longpipe-runtime.js   model layer + extras (entry.ts)
//   longpipe-audio.js     upstream audio denoiser (entry-audio.ts)
//   longpipe-pipeline.js  upstream's full EffectsPipeline with its inlined worker (src/index.ts)
// Usage (from genesis/):  npm i --no-save esbuild && node scripts/build-longpipe.mjs
// Or: ESBUILD_DIR=/path/to/node_modules node scripts/build-longpipe.mjs
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const req = createRequire(process.env.ESBUILD_DIR ? process.env.ESBUILD_DIR + '/' : import.meta.url)
const esbuild = req('esbuild')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'longpipe')
const loader = { '.wgsl': 'text', '.glsl': 'text' }

const tildeAlias = {
  name: 'tilde-alias',
  setup(b) { b.onResolve({ filter: /^~\// }, a => ({ path: resolve(root, 'src', a.path.slice(2)) })) },
}
// Same job as upstream tsup.config.ts: bundle the worker / audio worklet entry into a string export so the
// pipeline can spawn them from a same-origin Blob URL.
const inline = (name, filter, entry) => ({
  name,
  setup(b) {
    b.onLoad({ filter }, async () => {
      const r = await esbuild.build({
        entryPoints: [resolve(root, entry)], bundle: true, format: 'esm', write: false,
        target: 'es2020', minify: true, loader, plugins: [tildeAlias],
      })
      const exportName = name === 'inline-worker' ? 'WORKER_SOURCE' : 'WORKLET_SOURCE'
      return { contents: `export const ${exportName} = ${JSON.stringify(r.outputFiles[0].text)};`, loader: 'ts' }
    })
  },
})
const banner = { js: '/* Longpipe vendored by Genesis. MIT, (c) 2026 Sam Bhattacharyya. See vendor/longpipe/LICENSE and VENDOR.md. */' }

for (const [entry, out, plugins] of [
  ['entry.ts', 'longpipe-runtime.js', [tildeAlias]],
  ['entry-audio.ts', 'longpipe-audio.js', [tildeAlias, inline('inline-worklet', /audio\/worklet_inline\.ts$/, 'src/audio/worklet/processor.ts')]],
  ['src/index.ts', 'longpipe-pipeline.js', [tildeAlias,
    inline('inline-worker', /pipeline\/worker_inline\.ts$/, 'src/pipeline/worker/index.ts'),
    inline('inline-worklet', /audio\/worklet_inline\.ts$/, 'src/audio/worklet/processor.ts')]],
]) {
  const r = await esbuild.build({
    entryPoints: [resolve(root, entry)], outfile: resolve(root, 'dist', out),
    bundle: true, format: 'esm', target: 'es2020', minify: true, legalComments: 'none',
    banner, loader, plugins, metafile: true, logLevel: 'warning',
  })
  console.log(out, Object.values(r.metafile.outputs)[0].bytes, 'bytes')
}
