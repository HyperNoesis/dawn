# Step 2.16 — Tracking

Status: [~] F532 implementation added; browser/device verification outstanding.

## F532 — Reframe subject choice and smoothing
- **User action:** Select a video and choose **Auto-reframe**. Choose Auto, Left, Center, Right or **Choose on preview** to seed the subject. Adjust the smoothing slider, then choose Reframe clip.
- **Project data:** The tracker samples source timestamps using `EdModel.srcAt`, then converts focus positions into canvas offsets. The result is written as normal X/Y keyframes on the selected clip using the undo-aware editor edit path. Existing volume keyframes are preserved.
- **Preview:** The standard engine interpolates the X/Y keyframes during playback and scrubbing. The user can open Animation/Keyframes and edit the generated positions.
- **Export:** The export engine renders the same project keyframes, so preview/export use the same positions. Export pixel equivalence has not been tested in this environment.

## Implementation
- `js/ed/store.js`: `saliencyTrack` samples frames along the clip's source-time mapping. It seeds a local edge/motion saliency tracker around the selected subject location and limits large point jumps between samples.
- `js/ed/s43-reframe-track.js`: smoothing, source-to-canvas offset calculation and X/Y keyframe generation.
- `js/ed/ui.js`: Auto-reframe settings dialog, manual preview point-pick and application of the tracked path.
- `tests/editor_s532_e2e.py`: browser test for subject choice, smoothing, generated keys and undo.
- `tools/unit/s43-reframe-track.test.js`: pure tests for smoothing, offsets, clip keyframe coverage and preservation of volume keys.

## Limits
- Subject tracking is an on-device edge/motion saliency heuristic biased around the selected starting point. It is not face recognition, semantic object detection or identity tracking.
- Low-detail, occluded or rapidly changing scenes may produce drift; generated keyframes remain editable.
- Headless browser, rendered-export and physical Android checks are not run here; keep F532 `[~]` until those pass.
