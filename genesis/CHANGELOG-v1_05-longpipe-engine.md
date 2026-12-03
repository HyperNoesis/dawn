# v1.05 Longpipe engine (branch longpipe/engine-rebuild)
- Longpipe is the default matting engine (was MODNet; Advanced Adaptive is now opt-in).
- New provider runs upstream's own renderer (WebGPU, or WebGL2 on phones without WebGPU) with a minimal matte-output patch; alpha stays on the GPU until Genesis' compositor.
- Weights are self-hosted, SHA-256 verified before the camera starts (VS.LongpipeWeights). No external requests at runtime.
- Tier default: xs on weak phones (Android <= 10 or <= 4 GB), small on other phones, medium on desktop; override via the tier select.
- Errors are shown; no hidden model swap. Other engines remain as explicit choices (removal deferred until the phone test passes).
- Tests: unit longpipe-provider; e2e t70, t71, t72. SW shell cache v180.
- Not measured: phone speed. Run /longpipe-lab.html on the phone (sweep, blur vs matte) and send the report.
