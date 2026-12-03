# v1.08 Longpipe Pro features (branch longpipe/pro-features)
- New opt-in "Longpipe Pro camera" in Settings: face touch-up, auto-reframe, fixed camera output size (720p / 1080p). Runs upstream's stock pipeline on the raw camera before matting (js/providers/longpipe-pro.js). Off by default; adds a second GPU pass, so desktop or strong phones. Failures show a banner and the normal camera is used; nothing is hidden.
- New "Noise removal engine" choice in the Audio tab: RNNoise (default) or Longpipe's denoiser (DFN / RNNoise tiers picked by a device probe), built as vendor/longpipe/dist/longpipe-audio.js.
- CI script scripts/fetch-longpipe-extras.js mirrors the audio files (dfn.wasm, dfn_weights.pack, dfn_weights_int8.pack, rnnoise.wasm) and the touch-up files (model_landmark_mesh.f16.bin, face_topology.json, weight_mask.png) into models/longpipe/ with SHA-256 in EXTRAS.json. If a file is missing the feature shows an explicit error.
- Tests: unit longpipe-pro; e2e t73 (reframe + 720p output, real Chromium). Touch-up and the Longpipe denoiser are NOT covered by tests yet (they need the mirrored files).
- Stale root reports and handoffs moved to docs/archive/ (no longer shipped to the site).
- Not measured: phone speed of any of this.
