# Genesis Editor: progress log

Branch: `editor` on HyperNoesis/dawn. Plan: `GENESIS_EDITOR_MASTER_PLAN.md` (same folder). Code: `genesis/editor/`.
Run everything with `node genesis/tools/unit/run-all.js` (editor tests run as `editor-core.test.js`).

## 2026-12-12: Phase 0, steps 0.1 to 0.3

### Step 0.1 Make the ground safe: partly done
Done
- The three failing tests were stale, not product bugs, except one decision (below). All 47 `tools/e2e/unit_*.js` and every `tools/unit/*.test.js` now pass.
  - `unit_audio_chain`: `audio-chain.js` now wraps the shared engine (`js/audio/chain.js`, `duck.js`). The test did not load them. Fixed the test.
  - `unit_recorder_mime`: `storage.js` now calls `document.getElementById` at load. The test stub lacked it. Fixed the test.
  - `unit_security_sinks`: **needs your decision.** Live Call used to stop camera and microphone on every socket close. It now keeps them on while an auto-rejoin is pending, and after the retries run out it keeps the camera on and shows a Rejoin button ("Connection lost. Your camera is still on."). I changed the test to describe that rule. I did not change `call.js`. If you want the camera to stop after the retries are used up, that is a one-line change in `scheduleRejoin()` in `js/call.js`.
- 5 migration fixtures frozen in `genesis/editor/tests/fixtures/` (see below).

Not done (needs real devices)
- Scorecard baseline for Genesis and CapCut on the same phone (Part 3).
- The 5 fixtures are **built with the real editor model, not exported from real projects**. Please export 5 real projects from your phone (`.genp`) and we will add them as fixtures 06 to 10.

### Step 0.2 Project schema v4: done
- `core/time/ticks.js`: 240000 ticks per second. Whole ticks per frame for 24, 25, 30, 50, 60 and the NTSC rates. One hour at 29.97 fps drifts by 0 ticks.
- `core/migrate/v4.js`: `toV4()` (v2 or v3 to v4), `toLegacy()` (v4 back to the shape the current editor reads), `validate()`.
- Lossless: anything v4 has no home for yet is carried in a `legacy` bag and restored. Round trip is exact to 1 tick (about 4 microseconds).
- Test `tests/unit/migrate-v4.test.js`: all 5 fixtures round-trip, the old editor's `plan()` returns the same layers at 41 sample times, input is never mutated, v4 to legacy to v4 is identical.
- Where v4 differs from Part 5 section 4: keyframe `ease` is a preset name (`'back'`, `'bz:...'`) or a 4-number array, so old keyframes keep playing the same. A v2 `fx` clip becomes an `adjustment` item holding one effect. Canvas stores `ratio` too.

### Step 0.3 Command bus and history: core done, UI not yet routed
- `core/commands/patch.js`: records edits as patches plus inverse patches. No snapshots.
- `core/commands/bus.js`: `dispatch`, `undo`, `redo`, `history()` (for the visible list), coalescing (a drag is one undo step), subscribers, crash journal (`recover()` replays checkpoint + journal).
- `core/commands/timeline.js`: `clip.split`, `clip.trim`, `clip.delete` (with ripple), `clip.move`, `item.set`, `marker.add`, `marker.remove`, `project.rename`.
- `core/anim/`: easing and `valueAt()`, the one evaluator. Checked against the old editor's `propAt()`.
- Tests: 300-step fuzz of the patch recorder, plus random 150-edit sessions on 3 fixtures that undo all the way back and redo all the way forward. Two deliberate bugs were planted and both were caught.

Still open for 0.3 (so the step stays unticked)
- The current UI still uses its own snapshot undo. Routing every UI edit through the bus happens with the new shells (Phase 1).
- Journal is memory-only; the IndexedDB journal arrives when the bus is wired to the page.
- Not yet in the bus: split/trim of a clip with a speed curve, ripple trim, roll, slip, slide, link and group. They are listed in `timeline.js`.
- Types: plan says JSDoc checked by `tsc --noEmit`; not set up yet.

### Next
1. Export 5 real projects and a phone baseline (you).
2. Step 0.4: media pipeline spike (needs a real low-end phone to measure).
3. Then 0.5 compositor.

## 2026-12-12 (later): steps 0.4 to 0.6, the parts that can be proven in Node

None of these steps is ticked. Each still needs the real-device checks named below. Everything here is pure and tested (`node genesis/editor/tests/run.js`).

### Step 0.4 Media pipeline: logic done, browser parts not built
Done: `engine/media/vfr.js` (VFR detection, exact frame lookup, conform to constant rate: **F055 logic**), `seekplan.js` (previous-keyframe decode plans, continue-vs-restart), `framecache.js` (byte-budget ring cache that closes every evicted frame), `backend.js` (WebCodecs vs `<video>` choice with an honest reason, e.g. HEVC).
Not done: the real demuxer (mp4box.js or Mediabunny, licence spike), the `VideoDecoder` worker, proxy generation, OPFS ingest. "Frame-exact seeking on the test phone" is **unproven** until that spike runs on your lowest-end phone.

### Step 0.5 GPU compositor: contract done, GPU backends not built
Done: `engine/render/layers.js` (pure project+time to ordered layer list, with speed, reverse, keyframes, fades), `plugins.js` (manifest validation, params, clamping, animation, generated panel schema, registry), first plugin `plugins/effects/rgb-split` (GLSL + WGSL), `cpu.js` (reference CPU compositor and golden-frame diff, the oracle the GPU backends must match).
Not done: WebGL2 and WebGPU backends, porting the other 13 effects, 14 transitions and 13 filters, HarfBuzz text. "Golden frames match" cannot be claimed until a GPU backend exists to compare.

### Step 0.6 Export on the new engine: planning and streaming sink done, encoder not wired
Done: `engine/export/segments.js` (2 s segment plan, resume point, block-wise audio plan, preflight with blockers and estimates), `sink.js` (streamed segments, manifest written only after bytes are safe, OPFS writer).
Tested: killing at 50% then resuming gives output identical to an uninterrupted run (B14).
Not done: the worker that composes, encodes and muxes; the 10-minute sync test; the old-export flag. Needs a browser.

### F133
`core/time/timecode.js`: drop-frame and fractional-frame timecode, round-trip tested.

### Next
1. Spike mp4box.js vs Mediabunny with `VideoDecoder` on your phone (0.4).
2. WebGL2 backend that passes `cpu.js` golden frames (0.5).
3. Wire encoder and sink into the export worker (0.6).

## 2026-12-12: Step 1.10 Speed and time (current editor, `js/ed/`)

Done out of plan order (steps 0.4 to 1.9 are still open).
- F220 speed 0.1x to 100x, log slider. Above 16x (the browser limit) preview seeks frame by frame and the clip has no sound, in preview and export.
- F221 set length in seconds; speed changes to fit. A clip is never shorter than 0.1 s.
- F222 Keep pitch / Change with speed, per clip (default keep). Export now keeps pitch on speed curves and at any speed up to 16x.
- F236 Length control for freeze frames and photos.

Checked: `tools/unit/s110-speed-time.test.js`, all unit tests, and a headless Chromium run at phone width (50x preview, set length, exported audio 440 Hz kept / 880 Hz natural, freeze then 5 s, MP4 export with a 100x clip).

Not done / limits
- Not checked on a real phone or on desktop, so the step stays unticked.
- A reversed clip's sound still changes pitch in preview (export keeps it).
- The plan's `core/time` time-remap function and optical-flow interpolation are not part of these four features and were not built.

## 2026-12-12: imported Phase 0 to step 1.8 bundles into `genesis/editor-phase0/`

A second engine for the same plan (Phase 0, steps 1.7 and 1.8), with its history. It sits beside `genesis/editor/` because both use the same file names with different APIs. Nothing in the app loads it yet. Which engine to keep, or how to merge them, is still to be decided. Its own status files: `genesis/editor-phase0/PHASE*_STATUS.md`.

## 2026-12-12: Step 1.11 Animation and keyframes (current editor, `js/ed/`)

(Asked for as "0.11"; Phase 0 ends at 0.10, so read as 1.11.)
- F244 volume keyframes, in preview and export. F251 drag keyframe diamonds on the timeline. F252 previous / next keyframe buttons.
- F253 to F255 In, Out and Combo animations for video, photos and stickers. F263 Auto motion for one photo or all photos.

Checked: `tools/unit/s111-animation.test.js`, all unit tests, and a headless Chromium run at phone width (volume keys, exported loudness, dragging a diamond, fade in, combo, auto motion).

Not done / limits
- Not checked on a real phone or desktop, so the step stays unticked.
- The Mix page ignores volume keyframes (its slider sets the clip's base volume).
- The plan's "every numeric property is animatable" goal is not met: transform and volume are; text style, filters and effects are not.

## 2026-12-12: Step 1.12 Text and titles (current editor, `js/ed/text.js`)
- F267 multi-line, F268 box width and wrapping (long words break), F270 114 bundled open-licence fonts loaded on use, F275 colour picker + hex, F280 underline, F281 left / center / right / justify, F282 letter spacing, F283 line spacing, F284 case, F288 box radius and padding, F289 shadow, F295 right-to-left and joined scripts, F300 saved styles, F301 apply to all.

Checked: `tools/unit/s112-text.test.js`, all unit tests, and a headless Chromium run (font load, controls, saved style, justify, Arabic/Hebrew, MP4 export).

Not done / limits
- Not checked on a real phone or desktop, so the step stays unticked.
- Shaping is the browser's own, not the HarfBuzz + SDF engine the plan names.
- Letter spacing needs canvas `letterSpacing`, which some browsers (Safari) lack. It is off for joined scripts.
- Box width is a slider; there are no drag handles on the canvas.
- Saved styles stay on the device.

## Step 1.13: captions and transcript (code done, device check pending)
- F311 language remembered; F312 language detected from the first 30 s (NOT verified with a real model).
- F319-F321 split, merge, caption list, find and replace; F323 position all; F326 VTT; F336 silence controls.
- Logic in `js/ed/caption-ops.js`, test `tools/unit/s113-captions.test.js`.
- Note: cutting or fixing words in "Edit by words" rebuilds that clip's captions and drops list edits.

## Step 1.14: audio (partly done, device check pending)
- Done: master volume (F342), mute button (F345), detach and re-attach (F347), manual beat markers (F358), per-clip compressor (F365), export loudness choice (F375).
- Not done: neural noise reduction in Editor (F371). Compressor and master volume not yet checked by ear.

## Step 1.15: filters and colour (code done, device check pending)
- F414-F418, F420 (highlights, shadows, whites, blacks, sharpen, vibrance) and F434 copy colour to all clips.
- 8-bit LUT and shader pass, not the 16-bit float pipeline the plan names. Phone speed not measured.

## 2026-12-12: Steps 1.17 to 1.20 wired into the editor (not ticked)

Step 1.16 (video effects) is still not built; these four were done out of order.

### 1.17 Slide down (F477)
- `Slide Down` is in `model.js` TRANSITIONS, drawn in `engine.js` by `EdSlideDown` (so preview and export share it), and in `assets/manifest.json` as `tr.slideD`.

### 1.18 Stickers and graphics (F498, F499, F508)
- F499 shapes: rectangle, circle, line, arrow, star. A shape is a `sticker` clip carrying a `shape` block, so layers, animation, keyframes, undo, templates and the timeline label all work unchanged. Edit panel: shape, fill, outline, outline width, width, height.
- F498 own PNG or GIF: reuses the existing import path as an overlay image clip (it already decodes animated GIFs with `EdAnim` and stores the file). The `loadSticker()` helper from the bundle is therefore **not used**; `s118` provides shapes and watermark only.
- F508 watermark: project setting `watermark {enabled, position, scale, opacity, assetId}`, off until a picture is chosen, drawn last in preview and export, included in undo and in the export job signature. The picture is stored as a media asset flagged `wm`, so it also shows in the media bin.
- Not built: Lottie and vector stickers.

### 1.19 Export (F594, F598)
- F583 (24, 25, 50 fps) and F587 (size estimate) already existed in the export sheet. Added: In / Out fields with "= playhead" buttons and "Whole video" (MP4 only), size estimate follows the range, audio is mixed then cut to the same range so timestamps start at 0, a resumed export keeps its range, and "Save frame at playhead" (PNG).
- WebM (real-time) export ignores the range; the fields are hidden for it.

### 1.20 Access (F624 to F631)
- `EdAccess.init()` runs once at load. Help has Text 100/115/130%, Reduce motion, Haptics, and a list of downloaded model caches with Remove (model caches only, not the app shell cache; IndexedDB models are not listed). Px font sizes in the editor CSS were converted to rem so text scaling works. Snap now gives a light tick (split already did).
- Haptics toggle writes both `genesis.access` and the older `genesis.haptics` key, so there is one setting for the person.

### Checked
`tests/editor_s117_120_e2e.py` (27 checks, headless Chromium at 390x844, zero console errors): Slide Down geometry, shape pixel equals the fill colour, own PNG sticker, watermark pixel on and off, export of a 1 s to 3 s range is 2.02 s at 25 fps with audio and timestamps from 0, saved frame is a PNG, 130% text with no sideways scroll, settings survive a reload. Unit tests all pass. Existing editor suites pass (editor, text, anim, keyframe, bundle, clip tools, multi). `tests/editor_engine_smoke.test.js` was already failing before this work (it did not load `EdText`); fixed.

### Not checked, so nothing is ticked
- No real phone or desktop browser. No screen-reader run and no full keyboard pass of the timeline (1.20).
- `editor_export_e2e` still fails its "faster than real time" check, as before (known, see 0.4).
- Haptics need a real device. Reduced motion only removes CSS animation and transition.


## 2026-12-13: Step 1.21 Beat-CapCut items (9 of 14 pass; step stays open)

Code is in `js/ed/s121-logic.js` and `js/ed/s121-ui.js`. Browser check: `tests/editor_s121_e2e.py` (27 checks, headless Chromium at 390x844).

Passing
- B01 editor opens, imports, edits and exports in flight mode. B03, B04. B10 (word timings seeded, not from the speech model). B11 (`editor_room_e2e`, matting model stubbed).
- B12 palette and remap (checked: every toolbar button is also a command). B16. B30 (captions and cutout ask first, with size).
- B21 frames handed to the encoder match the preview (99 dB). The compressed MP4 is about 32 dB against preview; that is encoder loss.

Open
- B02 summary is in the app but no lawyer has checked it.
- B06 project files round-trip on web (`editor_bundle_e2e`); the Android app was not built or tested.
- B20 16-bit float, linear-light compositing: the renderer is 8-bit Canvas 2D. Needs the GPU compositor (step 0.5).
- B31 30 fps at 1080p with 3 layers on a 4 GB phone, and B32 on a device: need a real phone.

Fixed
- The service worker never installed: three files were listed twice and `addAll` rejects the whole list. `main` has the same bug. Guard: `tools/unit/sw-precache.test.js`.
- Because it installs now, a first visit caches the shell list, about 12 MB. Worth trimming for low-data users. Fonts are cached only once used.
- Declining the cutout download no longer says "Cutout failed". The hidden safe-area button now has a name.
- Tests that fake files with `page.route` now block the service worker, which would otherwise bypass the fake.

Suite results: unit tests and editor suites pass (fixtures from `tools/make-test-media.sh`), except `editor_export_e2e` ("faster than real time") and `editor_smart_e2e` (reframe / silence checks). Both also failed on d0620a0, before this step.

## 2026-12-13: Step 2.1 Projects and home (not ticked: no real-device check)
- F009 search, F010 folders (a folder exists while a project is in it), F012 select, move and delete, F015 storage cleanup (unused imports and leftover export jobs), F028 cover picker. Code: `js/ed/s21-home.js`.
- Checked: `tools/unit/s21-home.test.js`, all unit tests, `tests/editor_s21_e2e.py` (headless Chromium at 390x844). Cover picking from real video frames and a desktop layout were not checked.

## 2026-12-13: Step 2.2 Import and media bin (not ticked: no real-device check)
- Code: `js/ed/s22-bin.js`, new "Project" tab in the media panel. F046-F048, F050-F052, F061, F063; F038 paste; F040/F041 screen and camera recorded as two clips; F058 alpha WebM skips the preview copy; F057 already worked through `EdAnim`.
- Checked: `tools/unit/s22-bin.test.js`, all unit tests, `tests/editor_s22_e2e.py` (headless Chromium, phone width).
- Not checked: screen/camera recording (needs a desktop browser with permission), paste, alpha in an exported file, desktop layout. Android Chrome cannot record the screen; the app says so.

## 2026-12-14: Step 2.4 Preview and canvas (current editor; not ticked)
- F143 safe areas already existed (step 1.21, B16). F144 guide lines: off, thirds, grid, centre, diagonals, in View. F145 preview zoom 100 to 600% with hand tool, Ctrl+wheel and Ctrl +/-/0 (page only, never exported). F151 align to canvas (left, centre, right, top, middle, bottom) on the Animate panel, works on rotated clips and writes a keyframe if the clip is animated.
- F155 ratios 2:1, 9:19.5 (5.8-inch phone) and 19.5:9. F156 custom size: id `c:WIDTHxHEIGHT` (16 to 8192), so undo, templates and export use the existing `ratio` field. It sets the shape; export quality is still picked by resolution, so a custom 1080x1350 exports at the chosen resolution's size, not exactly 1080x1350.
- F161 gradient background: `bg {type:'gradient', color, color2, angle}`, drawn in preview and export by `_bgFill`.
- Checked: `tools/unit/s24-canvas.test.js`, `tests/editor_s24_e2e.py` (13 checks, headless Chromium at 390x844). Not checked on a real phone or desktop. Not built on the WebGPU compositor (step 0.5 does not exist yet).

## Steps 2.9 and 2.10 (2026-12-15)
Built: own fonts F271, font favourites F272, eyedropper F276, gradient fill F277, extra outlines F286, curved text F291, bubbles F293, word and letter styles F294, countdown, scoreboard and ticker F307; keyword highlight F316, karaoke sweep F317, second-language captions F328.
Tests: tools/unit/s29-text.test.js, tests/editor_s29_e2e.py (pixels and a real MP4 export). Not yet tried on a phone.
Open: translation uses Whisper's translate task (English only) and needs the model download, so it is untested here.

## 2026-12-15: Step 2.3 Timeline editing (merged from your zip)
Code: js/ed/edit-tools.js, js/ed/edit-ui.js, plus hooks in model, engine, export, ui, panels. F071 adjustment layer, F074 blade, F076 ripple, F077 roll, F078 slip, F079 slide, F086 paste attributes, F090 to F093 tracks, F103 and F104 compound clips, F106 copy between projects, F108 history list, F119 loop, F121 skim, F123 marker colours, F124 marker list, F127 labels, F134 gaps.
Tests: tests/editor_edit.test.js, tests/editor_edit_e2e.py (13 checks). Not tested with a real finger on a phone; compound and adjustment layers in export not compared pixel by pixel.
The zip was built on an older copy with its own step 2.2; only 2.3 was merged. The zip's 2.2 (bin-logic, bin-ui, media-info) was left out because the branch already has 2.2 in s22-bin.js.
Plan ticks "[~]" mean built and tested in headless Chromium, not yet on a phone.

## 2026-12-16: Step 2.6 pen mask, brush mask, cutout edge brush
- F196 pen mask (tap to add points, drag to move, curved option), F197 brush mask (paint and rub out), F211 cutout edge brush (keep and remove). Code: `js/ed/s31-draw-mask.js`, `js/ed/maskgeom.js`, `js/ed/engine.js`.
- A cutout brush stroke stays in the same place on the source picture for the whole clip.
- Also fixed: on a slow load the home project list could stay blank (the editor started before `s21-home.js` had loaded).
- Checked: `tools/unit/s31-draw-mask.test.js`, all unit tests, `tests/editor_s31_e2e.py` (headless Chromium, phone width; cutout uses a stand-in matte, not the real model). Not checked on a real phone. Export runs; its pixels were not compared.

## 2026-12-16: Step 2.8 Animation and keyframes
- New: keyframes for colour adjustments (F242), effect settings (F243), filter strength (F246), text size, spacing, outline width and colour (F247); copy and paste keyframes (F250); loops for video, photos and stickers (F256). Code: `js/ed/s32-keyframes.js`.
- Already there: mask keyframes (F245, done as F201) and the curve editor (F249), which now also eases the new keys.
- Motion presets no longer delete volume, colour, effect or text keyframes.
- Checked: unit tests, `tests/editor_s32_e2e.py` (headless Chromium, phone width: brightness, paste, loop, text size). Effect, filter and text colour keys have no browser check. No export or real-phone check.

## 2026-12-16: Step 2.11 Audio
- New: fade shapes (F344), count-in and monitoring (F349), 10-band EQ (F363), de-esser (F367), reverb (F368), pan (F369), voice enhance (F373), 31 voices (F378), pitch shift (F379), CC0 licence check and note (F385). Code: `js/ed/s33-audio.js`, `js/ed/panels.js`.
- Already there: sound effects (F351), music (F352), favourites (F354).
- Voice enhance is filters, compression and de-essing, not a neural model. Pitch shift is a simple two-tap shifter and can sound grainy at large steps.
- Checked: unit tests, `tests/editor_s33_e2e.py` (chain rendered offline and measured), panel chips and one MP4 export in headless Chromium. Count-in and monitoring not tested (need a microphone). Not heard by ear or tried on a phone.

## 2026-12-16: Step 2.12 (first part): colour wheels, HSL per colour, RGB curves
- F424 wheels (lift, gamma, gain, offset; brightness + R/G/B each), F422 HSL for 8 colour bands (hue, saturation, brightness), F423 RGB curves (all/red/green/blue; tap to add a point, drag, double-tap to remove). Code: `js/ed/s34-colour.js`, hook in `engine.js` (`c.grade`), UI under Adjust in `panels.js`.
- One grade per clip is baked into a 17-point 3D LUT and applied through the existing `EdGpu` path (GPU, CPU fallback), so preview and export share it. Curves use a monotone spline (no overshoot).
- Checked: `tools/unit/s34-colour.test.js`, all unit tests, `tests/editor_s34_e2e.py` (8 checks, headless Chromium, pixels). Export of a graded clip not compared pixel by pixel; not tried on a phone.
- Limits: 17-point LUT, 8-bit (not the 16-bit float pipeline); a grade is per clip, not yet on adjustment layers (F435).
- Not yet built in 2.12: F397 look pack, F399 favourites, F435 adjustment layers. Step 2.11: all 13 items built, still `[~]` pending an ear/phone check; F371 neural noise reduction is not in 2.11 or 2.12.

## 2026-12-16: F435 Adjustment layers carry the full grade
- The wheels, HSL and curves panel now also shows for an adjustment layer and grades everything beneath it (same render path as clips). "Copy colour to all clips" and Paste attributes (Colour) now include the grade.
- Checked: `tests/editor_s34_e2e.py` (10 checks; adjustment layer pixel change, copy colour). Not checked in export or on a phone.
- Open in 2.12: F397 look pack, F399 filter favourites.

## 2026-12-16: F397 look pack and F399 filter favourites (already built, now verified)
- Both were already in the app: 429 original filters in 12 categories (`filters-lib.js`) with search, categories and a star per filter (`library-ui.js`, saved on the device). The plan still showed them open; now `[~]`.
- Checked in `tests/editor_s34_e2e.py` (category count, favourite stored and applied). Not on a phone. Step 2.12 now has no open items; all 12 are `[~]`.
- Limit: favourites are per device, not synced.

## 2026-12-16: Step 2.13 Video effects
- F456 reorder: the stack list in the Effects panel has up and down buttons per effect (`M.moveFxInStack`, trades lanes, or trades lane positions when a lane is busy). Undo works.
- F459 to F464 families were mostly in the 70-effect GPU library already (Blur: zoom, spin, motion, tilt shift; Lens: fisheye, chromatic shift, lens flare; Light: leak, rays, bokeh; Retro: CRT, film burn, old film; Distort: 14). Added what was missing: Gaussian Blur, Light Sweep, Anamorphic Flare, Film Dust, Super 8 (79 GPU effects now).
- Checked: `tools/unit/s35-fx.test.js`, `tests/editor_s34_e2e.py` (5 shaders compile, reorder, undo). Looks of the new shaders not judged by eye, no phone, no export compare.
- Limit: the two shaders with many taps (Gaussian 81, Anamorphic 25) are heavier on a low-end phone; speed not measured.

## 2026-12-16: Step 2.14 Transitions
- F488 easing (Default + 8 curves, `tr.ease`), F489 direction for slide, wipe, zigzag, spin, circle (`tr.dir`), F490 sound (a linked audio clip tagged `trFor`, 79 sounds), F493 transitions between touching picture clips on an overlay track (`M.plan`, `M.trPrev`), F494 stars on the 15 built-in transitions plus a Favourites strip shared with the library stars. Code: `js/ed/s36-trans.js`, hooks in `model.js`, `engine.js` (`_trans`), `panels.js`, `ui.js`.
- Checked: `tools/unit/s36-trans.test.js`, `tests/editor_s36_e2e.py` (37 checks, headless Chromium; all 15 built-in transitions pixel-identical to before when no easing or direction is set). Existing editor suites still pass.
- Limits: on overlay transitions the clips' opacity and blend are ignored and Flash whitens the whole frame; library (`gl.*`) transitions have no direction; no editor for custom curves; the sound does not follow if the cut moves, and Apply to all cuts does not copy it. Export pixels not compared, not tried on a phone, so items stay `[~]`.
- Plan markers for 2.1 and 2.2 corrected to `[~]` (built 2026-12-13, see above).

## 2026-12-16: Step 2.5 [~]
- Built: F182 split-screen and F183 collage already exist in `js/ed/s25-layouts.js` (12 layouts; Fill/Show all; cell gaps).
- Checked: existing `tools/unit/s25-layouts.test.js` passed in an isolated Node fixture (`s25 layouts: ok`); no feature rebuilt.
- Not checked: `tests/editor_s25_e2e.py`, real preview interaction, export bytes/pixels, desktop and physical phone behaviour.
- Limits: renderer path carries the stored transforms into export, but no export-file pixel proof was available; keep both items `[~]`.

## 2026-12-16: Step 2.10 [~]
- Built: F331/F333 are already covered by `Ed121.findFillers`, the word-picker UI and `EdTranscript.cut`; no duplicate feature was added.
- Checked: existing `tools/unit/s121.test.js` passed with upstream logic in an isolated Node fixture: `PASS s121: seeded render, fillers and retakes, shortcuts, safe areas, saver, model sizes`.
- Not checked: `tests/editor_s121_e2e.py`, real Whisper output, live browser undo, exported media bytes, phone and desktop behaviour.
- Limits: known-word and pause heuristics only; the UI deliberately marks candidates for review before cutting, and speech recognition may omit fillers. Keep [~].

## 2026-12-16: Step 2.15 (partial; F497 and F504)
- Built: F497 name search (`s38-sticker-search.js`) and F504 local QR image sticker (`s39-qr-sticker.js`); loaded in `editor-pro.html`, cached in shell v309.
- Checked: both new unit tests pass in isolated Node fixtures (`s38 sticker search: ok`; `s39 QR sticker: ok`); syntax checks pass; both tests were run red before their modules existed.
- Not checked: `editor_s38_e2e.py`, `editor_s39_e2e.py`, `node tools/unit/run-all.js`, real preview/export bytes, physical phone and desktop behaviour.
- Limits: F497 searches the 36 animated-library labels only. F504 creates a PNG image clip with its payload metadata using the existing QR encoder. F500/F501/F505/F506 remain open; F496 is inherited, not revalidated.

## 2026-12-16: Step 2.15 continued (F500 partial)
- Built: F500 touch/mouse doodle tool in new `js/ed/s40-doodle.js`; vector strokes are saved on a normal sticker clip, preserving project data and undo. The editor engine draws the same paths through its standard preview/export render path.
- Integrated: `editor-pro.html` loads S40 after the editor, `sw.js` caches it (shell v310).
- Checked: isolated pure-logic test `tools/unit/s40-doodle.test.js` passes (`s40 doodle: ok`); syntax and path-coordinate checks pass.
- Not checked: `tests/editor_s40_e2e.py`, live pointer capture on Android, browser rendering/undo, rendered export pixel comparison, physical phone and desktop.
- Limits: first version is a single editable vector-drawing layer per drawing operation; no eraser, per-point pressure, or multi-layer brush editor yet. Keep F500 `[~]`.

## 2026-12-16: Step 2.15 continued (F505/F506 partial)
- Built: js/ed/s41-graphics-widgets.js adds project-time progress bars, countdown timers, social handle chips and subscribe cards as vector sticker clips. Text, accent and duration are project data; editing uses the existing undo-aware path.
- Integrated: editor script order places S41 after S40; shell cache bumped to v311.
- Checked: tools/unit/s41-graphics-widgets.test.js passes in an isolated JS fixture (s41 graphics widgets: ok); deterministic timer/progress logic and draw operations checked.
- Not checked: tests/editor_s41_e2e.py, real canvas rendering at phone width, undo flow, preview/export pixel equivalence, physical device performance.
- Limits: timer and progress are deterministic against the clip's local timeline time, not wall-clock time. Social cards are simple editable text/CTA graphics; no platform logos, remote fonts or animated call-to-action variants yet. Keep both items [~].

## 2026-12-16: Step 2.15 continued (F501 partial)
- Built: new `js/ed/s42-lottie.js` for local JSON validation, size/frame/layer limits, no external linked files, and deterministic `goToAndStop` canvas frames.
- Vendor: pinned local Lottie Web canvas-only player 5.13.0 (MIT), with `vendor/lottie/LICENSE.md` and `README.md`; no CDN/runtime network fetch.
- Integrated: sticker-panel JSON import saves the JSON blob in the existing local media store, stores a `kind:lottie` project asset and creates a timeline sticker clip. Reopen reconstructs the Lottie renderer from the stored JSON; close/reopen releases old handles. Engine rendering uses project-local time.
- Checked: s42 unit test and real editor E2E fixture are added; execution status is recorded below after isolated verification.
- Not checked: complete editor browser E2E, physical Android/desktop operation, exported MP4 pixel comparison, complex image/font Lottie compatibility.
- Limits: max 2 MB JSON, 60 seconds, 150 layers, 8 MP canvas; rejects external assets/fonts, audio, footage and 3D cameras; expressions disabled. Keep F501 `[~]`.

## 2026-12-16: Step 2.15 audit (F496 partial)
- Found: `js/ed/anim-stickers.js` and a local index of 36 WebP stickers; all 36 matching WebP assets exist, with a bundled Noto Animated Emoji CC BY 4.0 attribution file.
- The sticker module imports a chosen WebP as an overlay clip through `EdUI.importBlobs`; `EdAnim.load` uses WebCodecs `ImageDecoder` to decode multiple frames where supported; the service worker caches the animated asset directory after first fetch.
- Added `tests/editor_s496_e2e.py` to check index count, insertion as an overlay, multi-frame decode and clip duration. Browser test is authored but not run here.
- Limits: first visit needs a network fetch for sticker images; animation requires `ImageDecoder`; physical Android and export frame equivalence remain unverified. Keep F496 `[~]`.

## 2026-12-16: Step 2.16 F532 partial
- Built: `js/ed/s43-reframe-track.js` smooths sampled subject positions and writes editable X/Y position keyframes. The Auto-reframe action now provides Auto/Left/Center/Right/manual point subject seeds plus a smoothing slider.
- Built: `EdStore.saliencyTrack` samples source timestamps from `EdModel.srcAt`, so clip speed, reverse and remap timing are reflected in the tracking samples. It uses local edge/motion saliency biased around the selected seed point.
- Integrated: S43 is loaded by `editor-pro.html` and cached by the service worker (shell v313).
- Checked: pure helper tests cover smoothing strength, source-to-canvas offsets, keyframe span and preserving volume keys. The browser e2e test checks subject selection, smoothing control, keyframe creation and undo; execution status is pending.
- Limits: this is a lightweight visual saliency/point tracker, not face identity or semantic object recognition. It can drift on low-detail/occluded footage; users can edit the produced keyframes. Physical phone and export checks remain outstanding.

## 2026-12-16: Step 2.17 F543 partial
- Built: `js/ed/s44-scene-changes.js` compares adjacent sampled colour histograms and luminance, applies a sensitivity threshold and minimum gap, and returns candidate scene boundaries.
- Built: `EdStore.sceneSamples` samples up to 300 frames at 48 px wide from the selected clip. Sampling uses `EdModel.srcAt`, so clip speed, reverse and remap are respected.
- Integrated: the video clip action **Scene changes** adds review markers to the timeline using the normal undoable edit path. It does not cut clips or change exported pixels.
- Integrated: S44 registered in `editor-pro.html` and service-worker shell v314.
- Checked: `tools/unit/s44-scene-changes.test.js` passes in an isolated JS fixture (`s44 scene changes: ok`), including high threshold, default options and minimum-gap suppression.
- Not checked: `tests/editor_s543_e2e.py`, actual decoding/seeking of real video in Chromium, physical phone performance and marker QA on varied footage.
- Limits: this is a low-resolution colour-histogram cut detector, not semantic scene understanding. Short flashes/fades and similar-colour cuts can be missed; markers are suggestions only. Keep F543 `[~]`.

## 2026-12-16: Step 2.17 F548 partial
- Built: local script builder panel in `js/ed/s45-script-writer.js`. It structures a topic, audience, tone, target length, talking points and CTA into an editable opening/context/points/closing draft.
- Built: **Send to teleprompter** saves the draft into the existing `vs_prompter` local setting and opens `studio.html?panel=prompter`; Studio's existing deep-link handler selects the private teleprompter panel.
- Integrated: Script tool added to the editor toolbar; S45 loaded after S44 and cached in shell v315.
- Checked: `tools/unit/s45-script-writer.test.js` covers input inclusion, empty topic validation and output bounds. `tests/editor_s548_e2e.py` checks editing and handoff; execution status remains pending.
- Limits: this is a local template-based writing assistant, not generative AI. It does not research facts or call a metered text-generation provider. User must add and verify evidence/examples. Keep F548 `[~]`.
