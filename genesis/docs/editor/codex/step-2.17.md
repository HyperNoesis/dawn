# Step 2.17 — AI creation and assistants

Status: [~] F543 implemented as a local detector; F548 remains a separate script-writing/teleprompter integration task.

## F543 — Scene-change detection
- **User action:** Select a video clip and choose **Scene changes** from its clip actions.
- **Analysis:** The editor samples up to 300 low-resolution frames from the source video, calculates normalized 64-bin RGB histograms and mean luminance, and compares adjacent samples. A threshold removes weak differences; a minimum-gap rule suppresses closely spaced candidates.
- **Project data:** Candidate points are added to `project.markers` using the existing undo-aware `edit()` operation. One undo removes the detected batch.
- **Preview:** Markers appear on the timeline for review. No clip content is changed and no automatic cuts are performed.
- **Export:** Markers are editor guidance and are not part of rendered pixels. A user can manually split the clip at a selected marker.

## Implementation
- `js/ed/store.js`: `sceneSamples(url, samples)` decodes sampled video frames into small histograms. Sampling follows source-time mapping via `EdModel.srcAt`, including speed/reverse/remap.
- `js/ed/s44-scene-changes.js`: `histogramChange` and `detectChanges` implement the pure comparison, thresholding and minimum-gap logic.
- `js/ed/ui.js`: adds **Scene changes** to video clip actions and writes unique markers.
- `tools/unit/s44-scene-changes.test.js`: tests same-scene suppression, hard cuts, threshold behaviour, default options and minimum-gap suppression.
- `tests/editor_s543_e2e.py`: creates a multi-colour test video, runs the editor action and checks markers plus undo. Authored but not run in this environment.

## Limits
- The detector uses low-resolution colour distribution and luminance only. It does not understand objects, people, narrative events or whether a similar-colour camera cut occurred.
- Fades, flashes, motion blur and cuts between similar palettes can produce missed or noisy candidates. Markers are suggestions; the editor never cuts automatically.
- Browser/device performance and real-footage quality still need verification. Keep F543 `[~]`.
