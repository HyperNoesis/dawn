# v1.03 — UltraMatte-first, camera-off preflight

## Product behaviour

- Genesis UltraMatte (PP-MattingV2 + EdgeTAM + boundary refinement) is the only live segmentation route in this test mode.
- The complete model route is downloaded, checksum-verified, and initialised before the app calls `getUserMedia`.
- Studio entry never requests camera or microphone access. The camera starts only after an explicit Start/Record action.
- A failed or incomplete UltraMatte preflight blocks camera startup and reports the reason. It does not silently substitute MODNet, MediaPipe, or another lower live engine.
- The live engine picker is locked to UltraMatte for this experiment.
- The performance governor cannot switch to a lower engine. It may reduce inference cadence while retaining the same UltraMatte provider.

## Validation boundaries

- This is an all-device stress experiment, not a claim that every phone can sustain real-time UltraMatte.
- The existing UltraMatte qualification evidence is synthetic-fixture evidence plus limited component checks; it is not proof of real-person hair quality or sustained performance on Android.
- Record device-specific startup time, model download completion, active provider, inference P50/P95, preview FPS, camera FPS, memory, thermal behaviour, and recovery.
- Do not describe a phone as passing until the real camera has been tested and the diagnostics confirm that UltraMatte remains active.
