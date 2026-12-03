# Vendored Longpipe runtime

- Upstream: https://github.com/sb2702/longpipe (MIT, code and weights)
- Pinned commit: `284d3c64d31f3307f58fba910b86bbc6d2e1c4b0` (package version 0.0.24)
- Weights release: v0.0.5 (`https://cdn.longpipe.dev/models/v/0.0.5/`)
- Licences: `LICENSE` (code), `WEIGHTS_LICENSE` (weights). Keep both with this folder.
  Training data provenance: https://longpipe.dev/docs/licensing (read before commercial release).

## What is here
- `src/model/**`, `src/utils/**`, `src/pipeline/**`, `src/audio/**`, `src/index.ts`, `src/weights_url.ts`, `src/shaders.d.ts`: copied unmodified from upstream `src/` (including the renderer, worker and EffectsPipeline).
- `entry.ts`: Genesis export surface. Adds what upstream's public `longpipe/model` entry omits: `OpticalFlowNet`, `RenderOp`, orientation helpers, weight loaders.
- `dist/longpipe-runtime.js`: model layer + extras, built output (ESM, no external imports).
- `dist/longpipe-pipeline.js`: upstream's full `EffectsPipeline` with its worker and audio worklet inlined (same as the npm `longpipe` entry), built from `src/index.ts`.
- Both are committed so the static site needs no bundler.
- `WEIGHTS_FORMAT.md`: upstream weights layout (read in Task 3).

## Rebuild
From `genesis/`: `npm i --no-save esbuild && node scripts/build-longpipe.mjs`
(or `ESBUILD_DIR=/path/to/node_modules node scripts/build-longpipe.mjs`).

## Upgrading
Re-copy the folders above from a new upstream commit, update the SHA here and in `entry.ts`
(`LONGPIPE_VENDOR`), rebuild, and re-run the phone test. Do not edit files under `src/`;
put Genesis changes in `entry.ts` or Genesis-owned modules.

## Deviations from the Task 1 spec
- Upstream is 0.0.24, not 0.0.23. Pinned to the commit above instead of an npm version.
- Pipeline/worker/audio ARE vendored now (Task 4 decision: reuse upstream's real renderer instead of re-implementing it).

## Genesis patch: matte output (patches/0001-matte-output.patch)
Upstream's EffectsPipeline cannot output the alpha matte (and with background 'none' the model does not run). Genesis
needs the matte for its own scenes/effects, so `src/` carries one small patch (~34 lines, 8 files): a `CompositeMatte`
presenter in the WebGL2 and WebGPU backends (passthrough shader with `.rgb`→`.rrr`), `{mode:'matte'}` in RenderOp,
`{kind:'matte'}` backgrounds, and the input string `'matte'`. Alpha stays on the GPU. Re-apply after upgrading:
`git apply genesis/vendor/longpipe/patches/0001-matte-output.patch`, then rebuild.
This replaces the earlier "do not edit src/" rule for these files only.

## Status
- Longpipe is the single matting engine in the Genesis app (`js/providers/longpipe-provider.js`). The tier defaults to 'auto'.
- Gate t71: IoU 0.981 vs ground truth on the xs tier (software GL, CI). Phone fps for stock vs matte path is NOT yet measured:
  run `/longpipe-lab.html` on the phone (Start, Run sweep, Copy report).
- No browser-side SHA-256 check of the weights yet (known limitation).
