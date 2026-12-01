# v1.06 Fresh masks and the white scene line

## Why
Offline checks with the real `models/modnet.onnx` on real photos (256, 384, 512 and 768 px input) showed the model, `mask-clean.js`, the crop tracker (`roi-track.js`) and the GPU edge stage (`gl-matte.js`) all give clean cutouts, even at 256 px. The torn, offset cutouts seen on the phone fit a different cause: with the MODNet lock (v1.05) the input stayed at 512 px on every device and a slow phone only refreshed the mask less often (up to 1 in 8 frames, mask kept alive up to 15 s). A late mask no longer matches the moving person.

## Changes
- MODNet stays the only engine. Its input size now adapts: 512 > 384 > 320 > 256 px. It steps down when masks take more than about 190 ms and climbs back one rung at a time when the device keeps up (rule: `PerfProfile.modnetEdgeStep`, applied in `modnet-provider.js`, locked provider only). The last good size is remembered per device for 30 days. `localStorage vs_auto_edge = 0` turns it off.
- Four scene photos (podcast-studio, brick-podcast-room, color-backdrop-studio, gear-room) had a white band baked into their top rows. The renderer now skips those rows (`ENV_TRIM_TOP` in `render-core.js`). The image files are unchanged; replacing them with trimmed copies would be cleaner.
- Service-worker shell cache v175.

## Corrects earlier notes
- CHANGELOG-v1_05 says 256 px on phones; the code actually used 512 on every device. This release makes the behaviour adaptive instead.

## Tests
- New: `tools/unit/modnet-edge-step.test.js`, `tools/unit/modnet-provider-autoedge.test.js`. All unit tests pass.
- VERIFIED offline: MODNet, mask-clean, roi-track and gl-matte on real photos. UNVERIFIED: real phone (Redmi 14C). Check Diagnostics for "input long edge" and "matting net last".

## Known, not changed
- `package.json` still says version 0.45.0.
- `drawEnvironment` stretches 4:3 scene photos to the output size instead of cover-fitting.
