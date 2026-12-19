# Licence addendum v0.94 (engineering summary, NOT legal advice). Append to LICENSES.md when merging.
| Component | Licence | Decision |
|---|---|---|
| PP-MattingV2 / PP-Matting HRNet (yakhyo/ppmatting, PaddleSeg weights) | Apache-2.0 | Beta live engine + export. Ship models/ppmatting-LICENSE-Apache-2.0.txt and ppmatting-NOTICE.txt. Check upstream dataset terms. |
| BiRefNet-lite | MIT (owner statement, issue #316); training-data terms separate | Existing optional desktop/WebGPU engine |
| BEN2 Base | MIT-labelled, Base only | Benchmark only, not shipped |
| BRIA RMBG 2.0 | CC BY-NC 4.0 weights | Do NOT ship without paid licence |
| RVM | GPL-3.0 | Retained only while counsel reviews bundling |
| MatAnyone 2 / MatAnyone-E | NTU S-Lab, non-commercial | Research only, never ship |
| VideoMaMa++ | code/weights under review | Not available; watch |
| SAM2 / EdgeTAM | Apache-2.0 | Mask guide only, not alpha |
| MediaPipe, MODNet | Apache-2.0 | Fallbacks |
| MediaPipe Pose (@mediapipe/pose 0.5.1675469404, lite model) | Apache-2.0 | Body effects (F467), vendored in vendor/mediapipe/pose |
User trust: all matting runs on-device; no frames are uploaded.
