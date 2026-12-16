# Step 2.15 — Stickers, drawing and graphics

Status: in progress; F497 and F504 implemented with unit checks, browser behavior UNVERIFIED.

## Existing items

### F496 — Animated sticker library
- **User action:** Open Stickers and tap a thumbnail in the Animated section.
- **Project data:** The selected local WebP is imported as a media asset and added as an overlay clip; its initial transform is set to a small on-canvas placement.
- **Preview/export:** The existing animated-image decoder and editor engine select frames from the playhead time, so the imported animated image follows the ordinary preview/export render path.
- **Files already present:** `js/ed/anim-stickers.js`, `js/ed/anim.js`, `js/ed/engine.js`, `assets/library/animated/index.json`. This feature is not being rebuilt.

### F497 — Sticker search
- **User action:** In Stickers, type into **Search animated stickers**. The query filters the names in the existing Animated library; clearing the query restores all entries. Tap a result to use the existing import action.
- **Project data:** Searching changes only panel presentation. Choosing a result uses F496's existing asset import and overlay-clip path.
- **Preview/export:** Search itself does not alter pixels. A chosen animated sticker is previewed/exported by the existing animated-clip renderer.
- **Files planned:** new `js/ed/s38-sticker-search.js`; registration in `editor-pro.html` and `sw.js`; `tools/unit/s38-sticker-search.test.js` and `tests/editor_s38_e2e.py`.

## Remaining items — implementation contracts

### F500 — Drawing and doodle tool
- **User action:** Open Stickers > Draw, choose colour and stroke width, draw on the preview with touch or pointer, then finish the stroke.
- **Project data:** Store strokes as normalized canvas-coordinate point arrays with colour and width on an editable overlay clip; create/update them through `edit()` so undo restores the previous drawing.
- **Preview/export:** The engine paints the same vector strokes at the current canvas size in both preview and export. Drawing controls stay outside the exported frame.
- **Planned files:** a new `js/ed/s39-doodle.js`, with small hooks in `panels.js`, `model.js`, `engine.js`, `editor-pro.html` and `sw.js`; unit and editor e2e tests.

### F501 — Lottie import
- **User action:** Choose Import Lottie in Stickers and select a local `.json` animation file.
- **Project data:** Validate and retain the animation data as an imported asset; the timeline clip stores its asset reference, duration and transform.
- **Preview/export:** The same on-device frame evaluator must render the current animation time in preview and export. No CDN, paid API or remote renderer is allowed.
- **Planned files:** a new `js/ed/s40-lottie.js`, plus bounded hooks in `panels.js`, `model.js`, `engine.js`, `editor-pro.html` and `sw.js`. Supported Lottie features must be stated explicitly; do not advertise unsupported JSON as working.

### F504 — QR code sticker
- **User action:** Choose QR Code in Stickers, enter text or a URL, and add the generated code to the canvas.
- **Project data:** Store the payload and generated matrix (or a locally generated image asset) on an editable overlay clip; changes are undoable.
- **Preview/export:** Draw the same high-contrast QR matrix in the engine for preview and export.
- **Existing foundation / planned files:** reuse the local `js/qr.js` encoder (`VS.QR.encode`, byte mode, versions 1–10); integrate it with a new `js/ed/s41-qr-sticker.js`, `panels.js`, `editor-pro.html` and `sw.js`.

### F505 — Progress bar and timer graphics
- **User action:** Choose Progress bar or Timer in Stickers, set its appearance and timing, then add it to the timeline.
- **Project data:** Store graphic kind, style, range and timing on an overlay clip; values derive deterministically from project time, not wall-clock time.
- **Preview/export:** The same time-derived value is drawn by the engine in preview and export.
- **Planned files:** a new `js/ed/s42-progress-timer.js` and limited hooks in `panels.js`, `model.js`, `engine.js`, `editor-pro.html` and `sw.js`.

### F506 — Social handle and subscribe cards
- **User action:** Choose a Social handle or Subscribe card in Stickers, enter the displayed handle/channel text, and add it to the timeline.
- **Project data:** Store editable card type, text and style on an overlay clip, with creation and edits routed through `edit()`.
- **Preview/export:** The same card renderer is used for both preview and export; no Genesis watermark or unrequested end card is added.
- **Planned files:** a new `js/ed/s43-social-cards.js` and limited hooks in `panels.js`, `model.js`, `engine.js`, `editor-pro.html` and `sw.js`.

## Current implementation status

- F497: `js/ed/s38-sticker-search.js` filters the Animated section by normalized name tokens. Unit test passed; editor e2e is authored but unrun.
- F504: `js/ed/s39-qr-sticker.js` reuses `VS.QR.encode`, draws a four-module quiet zone, imports a PNG as an overlay clip, and stores the QR payload on the clip. Unit test passed; editor e2e is authored but unrun.
- `editor-pro.html` loads `js/qr.js` before the QR module. `sw.js` includes both new modules and is bumped to shell cache v309.
- F500, F501, F505 and F506 have contracts above but no implementation yet. F496 remains existing upstream code and has not been separately revalidated here.

## Test-first record

- `tools/unit/s38-sticker-search.test.js` is written first and currently fails because `js/ed/s38-sticker-search.js` does not yet exist. This is the expected pre-build failure.
- `tests/editor_s38_e2e.py` checks actual filtering in the 390×844 editor. It is authored but not run here; a full checkout/browser test server is unavailable.
- The existing animated library contains a local JSON index of 36 names. The proposed search only covers that Animated library, not a semantic search over the emoji palette.

## Hard limits

- New files must remain vanilla JS and local/on-device. Every project-data edit uses the existing undo-aware `edit()` path.
- Do not mark any feature [x]. Phone and export behavior remain unverified until the browser/device checks are actually run.


## F500 implementation update — vector doodle

- Added `js/ed/s40-doodle.js`. The drawing overlay is an input-only canvas positioned over `#cvWrap`; it is never composited into the preview canvas or captured as source media.
- Strokes are normalized 0–1 point arrays with validated colour and relative brush width. Saving creates a normal `sticker` clip containing `doodle.strokes`; the entire operation goes through `EdUI.edit()` and is undoable.
- `EdEngine.prototype._sticker` is extended to render vector strokes in project coordinates. The engine render is shared by playback preview and export frame generation.
- UI: choose colour/width, tap **Draw on preview**, draw with touch or mouse, then **Add drawing** or **Cancel**. The live drawing surface is removed before the project edit is committed.
- Test: `tools/unit/s40-doodle.test.js` checks coordinate normalization, width, round-dot taps, and bad inputs. `tests/editor_s40_e2e.py` checks touch/mouse drawing, saved project data, visible preview pixels and undo; it is authored but not run in the current environment.
- Limit: no pressure sensitivity, eraser or independently editable stroke objects after saving; the saved stroke collection is one undoable sticker clip.


## F505/F506 implementation update — timeline graphics

- Added js/ed/s41-graphics-widgets.js after the doodle module. Progress bars fill from 0 to 100% over their clip duration; countdown labels show remaining MM:SS; social handle and subscribe cards are vector overlays.
- All values are stored in a normal sticker clip as graphic project data and are editable through the Update selected graphic action. Creation and updates run through EdUI.edit(); preview and export use the same EdEngine._sticker render path.
- Timeline time is authoritative: scrubbing backward/forward recomputes the same progress and timer value. No performance.now() or wall-clock timer is used in the render function.
- Tests: unit checks progress fraction, countdown formatting, input sanitation and drawing commands. Browser e2e checks project data, visible output and phone-sized layout; browser execution remains pending.
- Limits: first implementation uses simple vector geometry and system fonts. Social graphics do not yet have platform-specific branding, image avatars or animated CTA effects.


## F501 implementation update — local Lottie JSON

- Added the 5.13.0 `lottie_light_canvas.min.js` browser build under `vendor/lottie/`, together with its MIT license and local README. The editor does not call a CDN.
- New `js/ed/s42-lottie.js` validates JSON before import, disables expressions, and renders frames by local clip time through the Lottie canvas renderer.
- Sticker-panel import stores the JSON file as a project media asset (`kind: lottie`) in the existing local media store. Project reopening recreates the renderer from that blob; closing or replacing a project releases the previous Lottie instances.
- Lottie appears as a normal sticker timeline clip. The editor's ordinary renderer is used for preview and frame-by-frame export; no separate wall-clock animation loop is used.
- Limits: JSON <=2 MB, duration <=60 s, <=150 layers, canvas <=8 MP, no external image/font paths, audio/footage layers or 3D camera layers. Expressions are disabled.
- `tools/unit/s42-lottie.test.js` covers validation and project-time frame seeking. `tests/editor_s42_e2e.py` covers local import, visible frame, project reopen and no browser errors; browser test is not run in this environment.


## F496 existing animated library — audit

- Existing UI source: `js/ed/anim-stickers.js`; local index: `assets/library/animated/index.json`; 36 individual WebP animations; attribution file: `assets/library/animated/LICENSE.txt` (Noto Animated Emoji, Google, CC BY 4.0).
- Selection imports the chosen WebP as a normal overlay image clip. The existing `EdAnim` loader decodes animated frames through `ImageDecoder`, and the engine selects the frame using the playhead time.
- Service worker uses cache-first runtime storage for `assets/library/animated/`; first fetch still needs a network connection. Animated frames require browser `ImageDecoder` support.
- Added `tests/editor_s496_e2e.py` to check the indexed library, selection/import, overlay lane and multi-frame decode. Not run in this environment; therefore F496 remains `[~]`.
