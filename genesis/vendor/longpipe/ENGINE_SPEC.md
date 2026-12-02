# Genesis x Longpipe: engine spec (Task 1 output)

Status: audit complete. Nothing in this file has been run on a device. Items marked UNVERIFIED must be checked in the task shown.

## 1. What exists on main (PR #22, commit 7463d24)

- `js/providers/longpipe-provider.js` (263 lines): TierModel + WebGPU/WebGL2 backend from `longpipe@0.0.23/dist/model.js` on jsDelivr, weights from `cdn.longpipe.dev/models/v/0.0.5/model_<tier>.bin`.
- Longpipe is explicit-only in the engine picker. Default is still MODNet, and Phone Lite (MediaPipe) is auto-selected on phones with 4 GB or less.
- `app.js` treats Longpipe like the MODNet "locked" engine: stride ladder, banners, mask-motion on top.

## 2. Why it is slow on the phone (architecture, not model, not device)

| # | GPT's provider | Longpipe's real renderer (`src/pipeline/worker/renderer.ts`) |
|---|---|---|
| 1 | Every inference: `await backend.readback(alpha)`, per-pixel JS loop, `putImageData`, `drawImage` | Alpha never leaves the GPU. Upscale and composite on the GPU. |
| 2 | `createImageBitmap(canvas)` per frame plus 2D letterbox draw | Video frame goes straight into the Input op (external texture or direct upload). |
| 3 | Portrait camera frame letterboxed into a landscape tier canvas (about half the pixels wasted) | `orientRes()` runs the tier at the transposed resolution for portrait output. |
| 4 | No temporal path. Full inference whenever a mask is needed, stride up to 6 under load. | Skip tiers (xs skip 2, small and medium skip 1) fill skipped frames with a flow warp, then a flow-gated Stabilize op. |
| 5 | Mobile default tier `medium` | The demo you ran used `xs` (384x240, model on 1 of 3 frames). |
| 6 | Genesis mask-motion stabilises again on top | Stabilisation is inside the engine. |
| 7 | CPU waits on readback | At most 1 frame in flight, paced by `onSubmittedWorkDone` (WebGPU) or fences (WebGL). Whole frame in one command buffer (`runBatched`). |

## 3. Target architecture

Genesis-owned Longpipe runtime, built from vendored MIT source (Task 2), exposing one provider with the existing Genesis contract:
`initialize()`, `segment(video)` returning `{ segmentationMask }`, `dispose()`.

Per frame inside `segment()`:
1. `Input.setSource(video)` (no bitmap copy), oriented per section 5.
2. Flow tiers: run `stepFlow` logic exactly as the reference renderer (inference frame, or flow + warp on skip frames, then Stabilize).
3. Upscale alpha on the GPU.
4. Draw alpha to the backend canvas through a new tiny presenter that outputs premultiplied (a,a,a,a). We add it for both backends because the stock presenters composite over an opaque colour.
5. `transferToImageBitmap()` (or equivalent) so Genesis gets an alpha-channel mask without any `readPixels`.

No CPU readback in the frame loop. No model swapping. Errors are shown, not hidden.

## 4. Backends

Android 10 Chrome has no WebGPU. Longpipe's WebGL2 backend is the primary path on that phone (the demo ran on it), not a fallback. Keep both backends. Remove only cross-model fallbacks.

## 5. Orientation

Tiers are fully convolutional. For a portrait camera, build the network Input, flow base size and warp sizes with width and height swapped (`orientRes`). Rebuild the chain when the phone rotates (debounced 2 frames), as `followOrientation` does.

## 6. Weights

- Base: `https://cdn.longpipe.dev/models/v/0.0.5/`
- Reference code loads `.f16.bin` when dtype is f16 and `.bin` otherwise.
- VERIFIED (Task 3, from the pack headers): every production tier pack (xs, small, medium, large, xl) contains `base`, `wrapper`, `flow` and `face` blobs. No separate flow file is needed. `demo/flow.ts`'s `model_<tier>_flow` files are a dev-only layout. GPT's provider never read `weights.flow`.
- VERIFIED (Task 3): `model_<tier>.f16.bin` (f16) and `model_<tier>.bin` (f32) exist for all five tiers. f16 sizes: xs 2.15 MB, small 2.12 MB, medium 7.04 MB, large 7.04 MB, xl 15.24 MB (f32 is about 2x). Genesis self-hosts the f16 packs only, in `genesis/models/longpipe/`, registered in `models/registry.json` as `longpipe-<tier>` with SHA-256 (see `models/longpipe/INSPECT.json`). f16 packs load on both backends (f32 backends convert on upload).

## 7. Known gaps and risks

- The published `longpipe/model` entry does not export `OpticalFlowNet`, `Stabilize` setup, or the renderer. Hence vendoring (Task 2).
- RESOLVED (Task 2): upstream is 0.0.24; Genesis vendors commit 284d3c6 instead of loading an npm build.
- Custom alpha presenter needs one WGSL and one GLSL shader (Task 4).
- Not verified on any real device. The phone is the acceptance test (Tasks 9 and 10).
- Longpipe is a very new project (0.0.x). Pin the vendored commit and record its SHA.

## 8. Licence

Longpipe code and weights are MIT. Keep the licence file with the vendored source. Training data provenance is documented at longpipe.dev/docs/licensing and should be read before commercial release.

## 9. Task order after this one

2 vendor runtime, 3 self-host weights, 4 GPU engine, 5 orientation, 6 tier control, 7 single engine, 8 app wiring, 9 tests, 10 ship.
