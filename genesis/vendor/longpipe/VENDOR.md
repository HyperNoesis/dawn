# Vendored Longpipe runtime

- Upstream: https://github.com/sb2702/longpipe (MIT, code and weights)
- Pinned commit: `284d3c64d31f3307f58fba910b86bbc6d2e1c4b0` (package version 0.0.24)
- Weights release: v0.0.5 (`https://cdn.longpipe.dev/models/v/0.0.5/`)
- Licences: `LICENSE` (code), `WEIGHTS_LICENSE` (weights). Keep both with this folder.
  Training data provenance: https://longpipe.dev/docs/licensing (read before commercial release).

## What is here
- `src/model/**`, `src/utils/**`, `src/weights_url.ts`, `src/shaders.d.ts`: copied unmodified from upstream `src/`.
- `reference/renderer.upstream.ts`: upstream `src/pipeline/worker/renderer.ts`, UNMODIFIED, for reading only. Not built. Task 4 re-implements its per-frame logic (stepFlow, Stabilize, orientRes) for Genesis.
- `entry.ts`: Genesis export surface. Adds what upstream's public `longpipe/model` entry omits: `OpticalFlowNet`, `RenderOp`, orientation helpers, weight loaders.
- `dist/longpipe-runtime.js`: built output, committed so the static site needs no bundler. ESM, no external imports.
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
- Pipeline/worker code is NOT vendored (only the reference renderer). The model layer has no pipeline dependency.
