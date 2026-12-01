# v1.05 MODNet only

## UltraMatte report
- Owner result: UltraMatte (v1.01 to v1.04) was tried and did not work for live use. It is no longer the studio engine.
- History in the repo shows repeated slow-phone mitigations (thread count, input size, keeping slow mattes alive).
- No new measurements or root-cause analysis were done for this report.

## Change
- The studio loads and runs MODNet only (models/modnet.onnx). No fallback to UltraMatte, MediaPipe or any other engine.
- If MODNet fails to load, the camera stays off and the error is shown.
- Model and engine pickers are locked. The performance ladder only changes refresh cadence.
- MODNet input long edge: 256 px on phones, 512 px on desktop.
- UltraMatte code stays in the repo (the after-recording edit page still offers it).
- Not tested on a real phone.
