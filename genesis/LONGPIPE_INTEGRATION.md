# Longpipe qualification lab

The Studio Diagnostics panel links to `longpipe-lab.html`, an isolated evaluation page for the official Longpipe browser SDK.

## Why this is isolated

Genesis currently expects a segmentation provider to return an alpha mask for its own compositor. Longpipe's supported `EffectsPipeline` API instead accepts a `MediaStream` and returns a fully composited `MediaStream`. Treating that output as if it were a raw camera frame plus an alpha matte would be incorrect and would break scene composition, recording, overlays, or live output.

The lab therefore evaluates the SDK's real end-to-end camera pipeline without replacing the existing Genesis engine. Production integration requires a deliberate output/compositor design and end-to-end tests for recording, overlays, camera switching, stop/restart, and live publishing.

## Lab behaviour

- Uses `longpipe@0.0.16` and the public `EffectsPipeline` API.
- Requests camera access only after the user presses Start.
- Requests video only; it does not request microphone access.
- Uses the SDK's default versioned model CDN. First-run model downloads require network access.
- Reports pipeline FPS, model runs per second, model median time, pipeline latency, backend, and active preset.
- Destroys the pipeline and stops camera tracks on Stop and page exit.
- Keeps all video processing in the browser; this page does not upload camera frames to Genesis servers.

## Device qualification protocol

On the target Android phone, test Auto first, then Fast/Balanced/Quality separately. For each, observe:
1. Stillness for 20 seconds.
2. Slow head and shoulder movement.
3. Faster head turns and hands crossing the face.
4. Hair edges against a detailed background.
5. Low-light conditions.
6. At least 3 minutes of continuous use to observe thermal or memory degradation.

Record the phone model, Android/Chrome versions, selected preset, backend, pipeline FPS, model runs/sec, median model time, and visible edge failures. Repeat after a page reload to distinguish cold-start from warm-start behaviour.

## Promotion gate

Do not switch Genesis production camera processing to Longpipe until:
- The lab passes on the target physical Android device.
- Longpipe output can be routed through Genesis recording, overlays, scene controls, and live publishing without losing required features.
- Camera permission, camera switching, teardown, repeated start/stop, background switching, and GPU-loss recovery pass browser tests.
- Existing Genesis path remains available as a rollback route.
- No performance or quality claim is made from the demo FPS badge alone.

This is a qualification harness, not a claim that production Studio has already migrated.
