# v1.07 Phone Lite (MediaPipe) for weak phones

## Why
Owner's phone report 2026-12-01 (Android 10, Mali-G52, 4 GB, 3G): MODNet 2.4 to 4.3 s per mask (WebGPU and WASM alike), preview about 5 fps, first cutout after 11 s. Camera itself delivers only about 10 fps in that room.

## Change
- New `phoneLiteOn()` in js/app.js. When true, `preloadModnet()` loads the self-hosted MediaPipe selfie segmenter (`vendor/mediapipe/selfie`) instead of MODNet and the camera starts on it.
- Automatic: phones reporting <= 4 GB of memory. `localStorage vs_phone_lite=1` forces it on anywhere, `=0` restores the v1.05 MODNet-only behaviour.
- Not silent: the engine picker note and bench note say Phone Lite is active and why. MODNet stays the engine on desktops and stronger phones.
- sw.js shell cache v176.

## NOT verified
- Not run on a real phone. Expected: much higher fps than MODNet, with softer edges and weaker hair detail than MODNet.
- Behaviour of the existing MediaPipe branches (ladder, governor, mask repair) with the v1.05 loop is untested here; please check Diagnostics after one run.

## Added in the same release
- Self-pick: while MODNet runs, its measured mask time is saved (`vs_modnet_ms`). Next start, a measurement over 300 ms chooses Phone Lite and one at or under 300 ms keeps MODNet, on any device. Without a fresh measurement the 4 GB phone rule applies.
- Phone Lite devices default to FAST quality (smaller camera frame) unless a default quality was set in Settings.
- Checked by reading the code: the step-down ladder and quality governor skip MediaPipe (no `longEdge`), so they cannot swap the engine away from Phone Lite.
- Still not run on a real phone.

## Wording fixes (so Phone Lite never says MODNet)
- Start-up overlay, "not ready" and "could not start" errors, empty-mask banner and top-bar engine label now say "Phone Lite" when Phone Lite is the engine. MODNet wording is unchanged for MODNet.
- Cutout errors on Phone Lite now show a "Phone Lite could not produce a cutout" banner (before, they were silent).
- sw.js shell cache v177.
- Fixed (v1.07.1, cache v178): if Phone Lite finds no person and its backup MediaPipe engines also fail, it no longer falls through to the raw camera. It keeps the cutout engine running and shows "Phone Lite is not finding a clear subject yet". Same privacy rule as MODNet.

## v1.08 Native MODNet on the phone GPU (Android app only)
- New: `android/.../GenesisMattingPlugin.java` (Capacitor plugin, LiteRT 1.4.0 Interpreter API) + `models/modnet_256.tflite` (the repo's MODNet converted with onnx2tf at a fixed 1x3x256x256 input; 26 MB float32; output matched the ONNX model to 8e-6 on a test tensor, CPU, Python).
- At load the plugin times BOTH the GPU and CPU interpreter on the phone and keeps the faster one; Diagnostics "PHONE ENGINE" line shows `gpuMs`, `cpuMs`, the chosen delegate and the per-frame native and bridge milliseconds.
- `js/providers/native-matting-provider.js` feeds it 256x256 frames and gets a 256x256 mask back. Used first inside the Android app; if it cannot start, the app uses Phone Lite / MODNet as before and says so. `vs_native_matting=0` turns it off.
- Browser builds are unchanged.
- NOT verified: never run on a phone (this sandbox cannot build or run Android). The GPU delegate may refuse some operators on Mali phones; that is what the load-time timing is for. The 256x256 stretched input is a first version.
