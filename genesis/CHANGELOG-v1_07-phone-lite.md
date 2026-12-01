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
