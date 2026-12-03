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

## Task 4b decision (design B adopted provisionally)
- Patch 001 (matte output) is in `patches/`. `js/providers/longpipe-provider.js` now runs the real EffectsPipeline with background `matte` and converts grey->alpha with one WebGL2 pass (no readPixels).
- Verified locally (SwiftShader, not a speed measure): `tools/e2e/t71_*` and `t72_longpipe_provider.js` (ready on webgl2/f16/xs, alpha is a real matte, each segment() returns a newer frame).
- NOT measured: phone fps of B vs the stock pipeline (decision rule: adopt only if within ~10% of Lab A at the same tier). John must run Lab A in both modes (blur vs matte) and send the JSON. If B is slower, switch to the Task-1 Genesis-owned engine.
- Pairing: segment() waits for the next output frame, so a mask is never older than the call; true camera-frame timestamp pairing is not implemented (pipeline adds ~1-2 frames).
- `patches/app-js-longpipe-wiring.patch`: app.js edits (tier guess via LongpipeLogic, diagnostics fields, stride held at 1) NOT yet applied on this branch; apply with `git apply` from the repo root. Until then app.js still runs its stride ladder over Longpipe.
