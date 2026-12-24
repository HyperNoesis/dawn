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


## 2026-12-16: Step 2.19 Export and publish
- F578/F579 HEVC and AV1 offered only where the device encodes them, F586 custom bitrate, F592 export queue, F593 several ratios at once, F596 M4A and MP3, F597 GIF (first 15 s of the chosen range), F600 cover editor. Code: `js/ed/s40-export.js`, `js/ed/export.js`, `js/ed/panels.js`, `vendor/lamejs` (LGPL-3.0).
- Checked: `tools/unit/s40-export.test.js`, `tests/editor_s40_e2e.py` (headless Chromium, phone width; files read back with ffprobe), `tests/editor_export_e2e.py`.
- Not checked: HEVC and M4A (no encoder in the test browser), any real phone.
- Limits: the queue is lost when the app closes; queued and batch exports cannot be resumed; other ratios reuse the same layout, so check framing.


## 2026-12-16: Step 2.20 Settings, help and access
- F632 low-data mode (Auto, On, Off; asks before the caption and cutout model downloads), F633 heat saver (a serious or critical CPU reading on Chrome switches the saver on; battery saver is B32), F635 diagnostics report (copy or save; numbers and settings only, no project or file names), F638 install app button where the browser offers it, F628 UI language switch (English, French, Spanish, Portuguese). Code: `js/ed/s41-settings.js`, rows in the Help dialog.
- Checked: `tools/unit/s41-settings.test.js`, `tests/editor_s41_e2e.py` (8 checks, headless Chromium, phone width). The test had a deadlock (it awaited a dialog it had not yet closed); fixed.
- Limits: F628 covers the main screens only (about 60 labels); other text stays in English, so it stays `[~]`. No right-to-left languages yet. Heat saver needs PressureObserver (Chrome); not tried on a real phone. Install button is only shown when the browser fires the install prompt.
- Plan markers for 2.15 to 2.18 set to `[~]` from the commits on this branch (built, not signed off on a phone).


## 2026-12-17: Step 2.21 Beat-CapCut items
- B24 loudness per platform: `js/audio/truepeak.js` (8x oversampled true peak, look-ahead limiter, `matchLoudness`). Seven platform targets as Audio panel chips; export uses it when one is chosen (`p.tp`, `p.lp`, kept in undo). Test `s42-loudness.test.js`: three signals at four targets land within 0.02 LU and under the ceiling by an independent 16x reference meter.
- B23 quality report: `js/ed/s42-quality.js` (checks) and `s42-ui.js` (screen). Clipped audio, loudness, black frames, offline media, upscaled pictures, text off the edge. Each row seeks to its time and selects its clip. `mixAudio` got a raw option so the check sees the mix before loudness matching.
- B25 scopes: waveform, RGB parade, vectorscope, histogram, with luma numbers and below-black and above-white shares. Rec.709 maths. Test `s42-quality.test.js` compares against ffmpeg `signalstats` on four test charts (within 0.6 code values on averages, 2 on extremes).
- B18 macros: records each edit by comparing the project before and after (hook on the undo history), so no tool needed changing. Steps name their target as the selected clip, the clip at the playhead or every clip of a kind, so a macro made in one project applies in another. Kept in `localStorage` on the device; copy and paste moves one to another device.
- B15 shapes: other ratios are variants of the main edit with their own layout (position, size, rotation, fit, text size) per clip. Cuts and trims come from the main edit, so one change reaches every shape. A split keeps both halves' layout. Export of several ratios uses it. Test `s42-variants.test.js`.
- B13 versions: a small picture per version, compare two (what changed, plus five frames of each), branches (start from any version, switch between them). Test `s42-versions.test.js`.
- B05 transfer: open project file (`OPEN_FORMAT.md`), OpenTimelineIO, Final Cut XML 1.9; open `.genesis.json` or `.otio`. Test `s42-interchange.test.js` uses the real OpenTimelineIO library: it reads our file, re-writes it, and Genesis reads that back with the same cut; its Final Cut XML adapter reads our `.fcpxml`.
- Browser test `tests/editor_s42_e2e.py`: 33 checks, headless Chromium at phone width.
- Limits (so these stay `[~]`): not tried on a real phone. B25: the picture path is 8-bit sRGB; no HDR, wide-gamut or per-clip input colour space, so "colour-managed" is the scopes and the stated Rec.709 maths, not a full colour pipeline. B05: "another editor" is proven against OpenTimelineIO, not against Resolve or Final Cut themselves; titles in the Final Cut XML use the generic Basic Title and may need restyling there. Platform loudness numbers are the published or widely measured ones and platforms change them. B15: variants do not follow keyframed position, and layout overrides are not part of undo. B13: a branch name lives on the project, not in undo. B18: moving or reordering clips is not recorded.

## 2026-12-17: Step 2.22 Phase gate (not passed yet)
- Full results, scorecard sheet, phone checklist and CapCut re-check: `GATE_2_22.md`.
- Unit sets pass; 50 of 53 browser suites pass. Fixed outdated tests only; no app code changed.
- Open: B21 golden frames fail intermittently; export speed here is software encoding; one store-flow part needs Supabase; low-end Android test and phone scorecard not done.
- Plan markers corrected for 2.12, 2.13, F182, F183, F331, F333 (already built).

## 2026-12-17: final Phase 2 polish (asset packs)
- 116 original motion stickers (`tools/library/build-motion.py`), 1,852 Fluent 3D stickers (MIT), 35 synthesised sounds (ambience, applause, trailer, glitch).
- 51 of 53 browser suites pass. Still open: B21 golden frames, export speed on this machine; phone test.
- Not done by ear: the 35 new sounds need listening before release.


## 2026-12-18: Step 3.10 Captions and transcript
- Logic `js/ed/s46-logic.js` (pure), controls `js/ed/s46-captions.js` (added to the Captions panel). F327 (ASS) and F334 (repeated takes) were already in.
- F330 emoji: one per caption after the text, from about 100 keywords; add and remove. F338 bad words: common swear words starred, and optionally the sound under each word is cut out and muted, with one "Bleeps" audio clip (two undo steps: the cuts, then the clip). F340: paste the written text; it is lined up with what was heard and the captions take its wording, timing kept. F339: paste lyrics; Whisper hears the song, lyric lines are timed to it (one caption per line, word timing kept for karaoke).
- F337 speakers: labels "Speaker 1: ..." from pauses (a guess, says so), rename, set per caption, coloured label. No voice recognition: it cannot tell two voices apart. F329: uses the browser's own translator (Chrome Translator API) so nothing leaves the device; any other browser gets a plain message saying why. Whisper's English translation (F328) is unchanged.
- Alignment: global match of written words to heard words, misheard words keep the heard word's time, extra written words are spaced between neighbours, speech outside the text is free.
- Checked: `tools/unit/s46-captions.test.js`; `tests/editor_s46_e2e.py` (28 checks, headless Chromium at phone width, Whisper and the translator faked). All unit tests pass; related browser suites pass. `editor_s121_e2e` B12 fails on the branch before this change too (the new Device button has no command).
- Limits (so F329, F337, F339 and the step stay `[~]`): not tried on a real phone; real Whisper not run on singing, accuracy unmeasured; translator only in recent desktop Chrome; swear list is English only; Bleep cuts the clips, so linked pairs are not split together.
## 2026-12-18: Step 3.7 Speed and time
- F240 stutter and repeat: a slice from the playhead played 2 to 6 times; later clips on the same track move along. F232 smooth slow motion: rendered on the device to a new 30 fps clip by block-matching motion estimation and a WebGL2 warp; the original sound stays, slowed, on its own track. Code: `js/ed/s44-speed.js`, controls in the Speed panel.
- Checked: `tools/unit/s44-speed.test.js`, `tests/editor_s44_speed_e2e.py` (headless Chromium, phone width, includes export). On a 1.8 s test pattern the in-between frames scored 25.2 dB PSNR against 22.2 dB for repeated frames.
- Limits: not a neural model; fast or hidden movement can smear; 60 s of output per clip; long side capped at 1280; other tracks do not shift with a stutter. Not tried on a real phone or at desktop size.

## 2026-12-18: Step 3.8 Animation and keyframes
- F264 3D zoom on photos (push in, pull out, side, circle). F265 drawn motion path, turned into ordinary position keyframes. Code: `js/ed/s45-motion.js`, controls in the Animate panel.
- Checked: `tools/unit/s45-motion.test.js`, `tests/editor_s45_motion_e2e.py` (headless Chromium, phone width, with export).
- Limits: no depth model; depth comes from the tapped subject area plus a ground gradient, so straight lines can bend. The tap ignores crop. Path speed is constant. Not tried on a real photo, a real phone or desktop size.

## 2026-12-18: Step 3.12 Text to speech and voice
- F386 text to speech, F388 voice list with preview (26 voices, American and British, filters, Hear button), F389 speed (0.6x to 1.6x, set in the model, no chipmunk effect) and pitch (-6 to +6 semitones, set on the clip so Audio can change it later), F391 every caption spoken from where it starts, sped up (pitch kept) up to 1.5x to fit its slot, speech made from captions replaced on re-run. The speech lands as ordinary audio clips, so trim, volume, mix and export work on it. One undo step per action. Ways in: Audio panel, Read aloud on a text clip, Captions panel. Code: `js/ed/s47-tts-logic.js` (pure), `js/ed/s47-tts.js` (engine client and panel), `js/ed/tts-worker.js` (Kokoro-82M, Apache-2.0, quantised, about 90 MB, from the Hugging Face hub; phonemes from the phonemizer package; cached by the browser; the first download asks).
- Checked: `tools/unit/s47-tts.test.js` (also run against the real phonemizer package: real English phonemes for every voice); `tests/editor_s47_e2e.py` (28 checks, headless Chromium at phone width, voice model faked with a tone of the right length, includes an MP4 export where only the speech is audible); the real worker loads and fails cleanly with no network. transformers.js 3.8.1 exports what the worker uses.
- NOT run: the real Kokoro model (the build sandbox cannot reach Hugging Face). The inference code follows kokoro-js 1.2.1 step by step, but how it sounds and how fast it runs on a phone are unmeasured.
- F387 multiple languages is NOT built: the phonemizer package only knows English (checked: Spanish, French, Italian, Portuguese, Hindi, Yoruba and Hausa all fail), so Kokoro cannot speak them here. The panel says so when the captions are in another language. Needs another engine (Piper voices with per-voice licences, or a server voice). So the step stays `[ ]`.
- Licence to check before release: kokoro-js and phonemizer are Apache-2.0, but phonemizer embeds eSpeak NG (GPL-3.0). It is loaded as a separate script from a CDN, not bundled. Get a decision, or swap in a permissive English phoneme step.
- Limits: not tried on a real phone; no WebGPU path (CPU model only); preview needs the model, so the first Hear asks to download; no sentence-level timing inside a long text; no voice cloning or emotion.
## 2026-12-19: F387 other languages for text to speech (preview)
- Built: 15 Piper voices (medium quality) for Spanish (Spain, Mexico), French, German, Italian, Portuguese (Brazil, two voices), Hindi (two), Swahili, Arabic, Russian, Turkish, Chinese and Polish, in the Text to speech panel behind an "Other languages (preview)" switch, with language chips, a native sample sentence for Hear, and a caption-language hint that offers the matching voice. They run on the device (onnxruntime-web from `vendor/ort`, phoneme ids from `@diffusionstudio/piper-wasm`, each voice about 60 MB plus about 18 MB of phoneme data, downloaded once and cached), so there is no server, no quota and no per-user cost. Code: `js/ed/s57-lang-logic.js` (pure), `js/ed/tts-lang-worker.js`, changes in `js/ed/s47-tts.js`.
- Checked: `tools/unit/s57-lang.test.js` (23 checks), `tests/editor_s57_lang_e2e.py` (headless Chromium, voice model faked), and the existing `tests/editor_s47_e2e.py` still passes.
- NOT run: the real Piper models, the real phonemizer, any real audio. The build sandbox cannot reach Hugging Face, and a test run of the phonemizer was blocked here. The worker follows the `piper-tts-web` code (inputs `input`, `input_lengths`, `scales`, `sid`; ids from piper-phonemize) but is untested. How each voice sounds and how fast it runs on a phone are unmeasured.
- Not available: Yoruba, Hausa, Igbo. Piper has no voices for them, and Meta MMS voices are non-commercial (CC BY-NC), so they cannot go in a product without a licence.
- Before the switch can go away: for each voice, read its licence on its Hugging Face model card and write it in `lic`, and have a speaker of the language listen and set `heard: true` (both in `s57-lang-logic.js`). Voices with both are offered to everyone. The phonemizer embeds eSpeak NG (GPL-3.0); it is loaded as a separate script from a CDN, as for English, so the licence decision noted at 3.12 covers it.
- Shell cache v347.
## 2026-12-18: Music rebuilt around Audius and ccMixter
- The Audio panel now opens with a Music section: Discover (Audius trending, genres, Afrobeats, search), Free for video (ccMixter, licence-filtered), Saved (kept on the device), and a mini player (play, pause, next, seek, auto-advance). Each track shows a licence badge; adding a track with no free licence asks for confirmation, and the credit is copied on add. Code: `js/ed/s47-music-logic.js`, `js/ed/s47-music.js`.
- Removed: Apple Music/iTunes search, the bundled 113-track library (85 MB) and its player. They are kept on the `audio-fast` branch. Sound effects and the auto-edit synth music are untouched.
- Checked: `tools/unit/s47-music.test.js` and `tests/editor_s47_music_e2e.py` (headless Chromium, services faked). The real services were not reachable from the build machine: CORS, Audius licence field names and ccMixter file fields are unverified live. Phone check pending, so F352 stays `[~]`.
- Also pushed: steps 3.7 and 3.8 from the attached patches (kept `[~]`, phone checks pending). Shell cache v316.
- Openverse removed (rate limits). Added a "Free to use" chip on Audius Discover: it pages through Audius until it finds tracks whose artist chose CC BY, CC BY-SA or CC0, and hides the rest.
- Audius licence findings (read 2026-12-18): uploads default to All Rights Reserved; artists may pick one of six Creative Commons licences (CC BY to CC BY-NC-ND); the user terms say listeners get personal, non-commercial use unless the artist allows more and call the service "for active streaming use only"; the API terms limit caching to the session and put the rights check on the app developer. The Open Music License text itself could not be read from here. So only CC BY, CC BY-SA and CC0 tracks are treated as usable in a video; everything else asks for permission. Not legal advice.

## 2026-12-18: Steps 3.15 Transitions and 3.16 Stickers and graphics
- F492: already in. 15 built-in transitions plus 480 GPU transitions from gl-transitions (`assets/library/transitions.json`, 10 categories, search, favourites, loaded only when the panel opens; licences in `assets/library/LICENSES.txt`: 478 MIT, 1 BSD-2, 1 BSD-3). Checked by `tests/editor_library_e2e.py` (list of 480, draws in the preview instead of the fallback, exports) and `tests/editor_s36_e2e.py`. Ticked `[x]`. Limit: library transitions have no direction setting (noted at 2.14).
- F502: already in (KLIPY GIFs and stickers, `js/ed/s44-media-search.js`, key in `js/config.js`, "Powered by KLIPY" shown). `tests/editor_s44_e2e.py` passes with the service faked. NOT run against the live service: this build machine is not allowed to reach api.klipy.com. Kept `[~]` until one real search is tried on a phone.
- F503 sticker tracking: new. Logic `js/ed/s48-track-logic.js` (pure), controls `js/ed/s48-track.js`, a **Follow** button on sticker clips and on overlay pictures and GIFs. Tap the subject on a still of the first frame, choose a patch size (small, medium, large) and start (clip start or playhead), tap Follow it. The footage is read at 15 frames a second with every track above the main footage hidden, so the sticker cannot follow itself. The subject is followed by block matching (zero-mean sum of absolute differences, brightness changes do not fool it, template drifts slowly with the subject but stays near its first look). The path is smoothed, cut down to a few keyframes (about 10 for 3 s of wavy movement) and written as ordinary linear x and y keyframes. Undo, redo, split, easing, the curve editor and export treat them like hand-made keyframes. Remove tracking deletes just those two keyframe tracks.
- Checked: `tools/unit/s48-track.test.js` (synthetic footage with a known path: within 1.6 px, survives a brightness change, stops and says when the subject disappears, refuses a flat patch, keyframes stay within 1.2% of the frame); `tests/editor_s48_track_e2e.py` (19 checks, headless Chromium at phone width, footage `subj.webm` from `tools/make-test-media.sh`): worst error 0.8% of the frame over 3 s, the sticker draws on the subject in the preview, the project exports, undo and redo take it off and put it back, Cancel changes nothing, a flat picture is refused with a plain message, no track is left hidden.
- Limits: position only, not size or turning; a subject that leaves the picture or is covered stops the tracking there (the sticker stays at the last place); 240 samples at most per run, so very long clips are followed more coarsely; the sticker moves in canvas coordinates, so it follows what is on screen, including any crop, zoom or speed change on the footage; a flat patch (little detail) is refused; if the footage under the sticker changes cut, tracking stops. Not tried on a real phone or on real handheld footage, only synthetic footage and a moving test pattern. Text does not have a Follow button yet (that is F534).
- Shell cache v330.


## 2026-12-19, Step 3.22 (F584, F599)
- F584: 120 fps in the Export panel, shown only when the phone's encoder supports it at that size. Checked headless: 1 s export is 120/1 fps, 120 frames.
- F599: Export > Transparent background saves PNG frames in a ZIP (cap 900 frames, sound not included). Checked: corners alpha 0, sticker opaque. WebM/VP9 alpha not offered: this Chromium cannot encode it and the bundled muxer drops alpha data.
- Shell cache v339.
## 2026-12-19: Step 3.14 Video effects
- F463: Rain, Snowfall and Fog were already in the GPU library; added Sparks. All four now sit in a Weather group (library is 73 effects). F465: Comic, Pencil Sketch, Halftone and Posterize were already there; the new test draws each one and checks the picture changes.
- F466: Neon Edges was already there. New: Subject Echo (up to 6 fading copies behind the picture). It shows where the layer has see-through areas: a cut-out subject, or a clip smaller than the screen. On a full, opaque frame it does nothing visible. The copies are spatial, not past frames.
- F467: new body effects (Neon skeleton, Hand sparks, Halo) in the Effects panel for a selected video. MediaPipe Pose (lite) is vendored in `vendor/mediapipe/pose` (npm @mediapipe/pose 0.5.1675469404, Apache-2.0; hashes in `MODELS.sha256`), read once at 8 samples a second and kept on the clip (`c.body`), drawn with the picture in `js/ed/s51-body.js`, so preview and export agree. Needs a clip with one person, steady speed, up to 60 s.
- F469: 3D depth motion for photos is the 3D zoom built in step 3.8 (`js/ed/s45-motion.js`); no new code. Depth there comes from the tapped subject, not a depth model.
- Checked: `tests/editor_s51_fx_e2e.py` (headless Chromium, phone width, includes export). The pose was read from a real photo (NASA astronaut, public domain, from scikit-image): nose and shoulders found; the lower body and hands are out of frame, so Hand sparks were tested with a made-up wrist path, not a real hand.
- Not done: real hands and full-body footage; a pose model heavier than lite; phone and desktop checks.
## 2026-12-19: Step 3.17 Enhance and repair
- New "ENHANCE" row in the Adjust panel for a selected video: Stabilise (and "more"), Reduce noise (and "more"), Remove flicker, Low-light lift, 60 fps. Each one renders the clip once, on the device, into a new MP4 that replaces the clip's picture. The original sound stays on its own track (same hand-over as smooth slow motion in 3.7), Undo brings the original back, and preview and export show the same frames. Code: `js/ed/s52-enhance.js` (frame loop and screens), `js/ed/s52-logic.js` (maths, no browser needed). `js/ed/s44-speed.js` now takes an output frame rate, which F514 uses.
- F509: shake is measured on a small copy (five parts of the picture vote), the camera path is smoothed (0.4 s, or 1 s for "more"), each frame is moved back and the picture zoomed in just enough to hide the edges (at most 25%). Sideways and up-down shake only; no turning or rolling shutter.
- F510: neighbours that look alike are averaged, and the previous cleaned frame is mixed in where nothing moved. Fixed strength for "Reduce noise" and a higher one for "more". F511: each frame's brightness is pulled to the local middle value; slow changes stay. F514: the motion-fill from 3.7 at 60 fps; refused when the clip is already 45 fps or more. F515: dark frames are lifted with a curve that leaves highlights alone, then cleaned of the noise that the lift brings out; the lift follows the clip frame by frame.
- Checked (`tools/unit/s52-logic.test.js`, `tests/editor_s52_enhance_e2e.py <stab|noise|flicker|low|boost>`, headless Chromium, phone width, undo included): fast wobble in a shaky clip 15.7 px down to 1.6 px; noisy clip 24.7 dB up to 28.9 dB against the clean original; flicker swing 39.7 down to 0.8; dark clip mean brightness 26 up to 75 with no clipping; 30 fps clip came out at 60 fps with twice the frames. The shake, noise and low-light clips are made from one public-domain photo (NASA astronaut), not real handheld, night or flickering footage.
- Limits: up to 60 s per clip and 1280 on the long side; not for clips with a speed curve, reverse or time remap; each repair makes a new copy of the picture, so stacking repairs re-encodes each time; on a repeating pattern like a test chart the shake tracker can be fooled; fast fine detail can soften with noise reduction; the lift can make colours look warmer and more saturated. Takes roughly as long as the clip on a laptop, slower on a phone. Not tried on a real phone or at desktop size.

## 2026-12-19: Step 3.19 Tracking
- One tool on footage on the main track: **Track object**. Pick what rides on the subject (text, sticker, blur, pixelate), tap the subject in a still, and the new clip follows it (F533 to F536). The result is ordinary x and y keyframes on an ordinary clip, so undo, split, copy, easing and export work as usual. Text clips now have **Follow** too (F534; the engine is the one from 3.16). Code: `js/ed/s53-tracking.js`, `js/ed/s53-track-logic.js`; the follower is `js/ed/s48-track.js`.
- Blur patch: a new kind of adjustment clip (`c.spot`, drawn by `_spot` in `engine.js`) that blurs or pixelates an oval or box where its position keyframes put it. It has its own panel: kind, shape, size, strength, soft edge, Follow, Fix, Remove tracking.
- F537 **Blur all faces**: FaceMesh (vendored, runs on the device) reads the clip at 10 samples a second (fewer on very long clips), faces are linked into one track per person, and each person gets a following blur patch for the time they are on screen. Nothing is uploaded. It can miss a face or lose it for a moment, so the message tells the person to watch it through; patches can be fixed or removed like any clip. Steady speed only (no curve, reverse or remap), up to 60 s per clip, one footage clip at a time.
- F540 **Fix the track**: on any tracked clip, move the playhead to where it drifted and tap the real position. Three choices: fix this moment, move everything from here on by the same amount, or track on from here (keeps the earlier keys).
- Checked (`tools/unit/s53-track-logic.test.js`, `tests/editor_s53_track_e2e.py`, headless Chromium, phone width): a public-domain astronaut photo sliding across a frame. Text followed the face within 0.04 of the frame width over 2 s; a blur patch cut the detail at the face from about 8 to 1.3 (0.5 s) and 4.3 to 0.5 (2.5 s) while the rest of the picture was unchanged; Blur all faces made patches that follow the face and the exported frame had no detail at the face; fixing a moment, the later keys staying put, and undo all worked.
- Limits: position only (the patch size is set by hand for the one-subject tool; face patches do follow the face's size); a subject that leaves the picture or is covered stops tracking there; a single still photo's face is not real handheld footage, so only one face and slow, steady motion were tried; footage must be on the main track; the blur patch is not selectable by tapping the picture (use the timeline). Number-plate blur and camera tracking are Phase 4. Not tried on a real phone.
- Shell cache bumped.

## 2026-12-20: Phase 3 close-out: steps 3.11, 3.13, 3.20, 3.21, B17
- The code for these four steps was already on `editor` (s49 audio, s50 colour, s54/s55/s58 AI creation and assistant, s56 templates) with unit tests, but nothing was written up or ticked. Ticked `[~]` now, on the same terms as the other steps: built and checked in headless Chromium, phone and desktop checks still to do.
- New check, `tests/editor_p3_close_e2e.py` (headless Chromium at 390x844, real clicks, needs the server on :8765 and `_m` mapped to the media folder). It covers: F360 fit music to video (music ends with the video, one undo step); F372 echo reduction replaces the clip, Undo restores it; F381 on mono audio refuses and changes nothing; F436, F433, F425 controls present, qualifier added; F402 `.cube` downloaded and read back (size 33, 33^3 rows, values 0 to 1); F426 window = masked copy on a layer above; the assistant plan (B17, below); the five Genesis AI views open; F547 and F542/F544 offline from transcript words; F564 locked-layer template saved; F565 gallery; F566 categories, search, no-match message.
- Bug fixed (B17): in the Genesis AI chat the list of changes in a plan was invisible on a phone. The plan items used the class `tick`, and `editor-pro.css` has `.tick{display:none}` (timeline ruler), so the person saw "Here is the plan" and an Apply button with nothing listed. Renamed to `ag-tk`; the check now asserts each listed change is visible.
- Fixed in the assistant: "half speed", "double speed", "twice as fast" were not understood (only "slower" and "faster" were), so "warmer and play it at half speed" gave one step instead of two. Unit test added in `tests/s55-agent-logic.test.js`.
- B17 passes: every plan is a list of ordinary edits shown before anything changes, each can be switched off (button reads "Apply 1 of 2"), applying is one undo step, Undo puts the project back exactly, an unsupported request changes nothing.
- Test hygiene: `tools/audit/lint.js` now lints `image.html` (it was neither linted nor excused); `tools/unit/d12-gates.test.js` no longer expects Studio to call `modelDownload` (removed on purpose today). `npm run test:unit` is green.
- Reconciled: boxes under steps 3.5, 3.6, 3.9 and 3.18 that were `[ ]` while the step said done are now `[x]` (e2e for s31, s35, s36 and s39 pass today; retouch unit test passes). `DEVICE_INTELLIGENCE_PHASE3_STATUS.md` was written on another branch without a checkout and is out of date; it now says so at the top.
- Not checked here (no network, no phone): F353 mood and length chips against the live Audius/ccMixter search; F359 auto montage on real music; F432 match colour (unit only); Claude-backed shorts, rough-cut judging, post writer, backdrops and thumbnails (the offline paths were run); F552 AI backgrounds; phone checks for all of the above.
- Still open in Phase 3: B26 (needs your Modal GPU service and a 30-clip blind test), B33 (needs recorded Nigerian English, Pidgin, Yoruba, Hausa and Igbo samples to measure word error rate), and the 3.25 phase gate (see `GATE_3_25.md`).
- Shell cache v356.

## 2026-12-21: B23 before export
- The Export sheet now has a Quality check button, and the report has Back to export. Text on hidden tracks is no longer reported.
- Checked: `tools/unit/s42-quality.test.js`, `tests/editor_s42_e2e.py` (all pass, headless Chromium, phone width).
- Limits (so B23 stays `[~]`): not tried on a real phone. Black frames are sampled (about 40 points on long videos), so a short black gap can be missed. Sound is checked for the first 10 minutes only.


## 2026-12-21: B26 export stall
- One reader for the preview bake and Export reopens a stuck decoder; no seek when already on the frame.
- The service and stand-in now write a keyframe every 12 frames (`studio_export.py`): seeks averaged 13 ms against 129 ms with the default.
- Checked: `tests/editor_b26_gpu_cutout_e2e.py` (5 s clip, all pass) and the same flow up to export with a 29 s 1280x720 clip (all pass), headless Chromium with the stand-in.
- Limits: wedges still happen (each costs a few seconds); the cause is not known. Not deployed to Modal, no real GPU run, no phone, no blind test. B26 stays `[~]`.

## 2026-12-21: B26 deploy path, on-device connection, blind test page
- `.github/workflows/modal-deploy.yml` deploys the service once the three repository secrets are set. It has not run successfully yet.
- Cutout panel: Connect your GPU service stores the address and password on the device (not in the public `js/config.js`).
- `cutout-blind-test.html`: pick Genesis and CapCut exports with matching names; sides are shuffled; shows the tally.

## 2026-12-21: Phase 3 what can be done without a phone, network or recordings
- B33: built the measurement tool, not the measurement. `tools/wer/wer.js` (WER, CER, strict and tone-mark-folded scores, pooled totals, "not enough data" is never a pass), `tools/wer/cli.js`, test `tools/unit/b33-wer.test.js` (answers worked out by hand; passes). Recording and scoring steps are in `B33_WER_PROTOCOL.md`. No samples exist, so **no accuracy number exists**. B33 stays `[ ]` in the plan until one does (change to `[~]` once samples are scored). The 25% target in the protocol is a proposal, not from the plan.
- 3.25: wrote the owner checklist `PHASE3_PHONE_CHECKLIST.md`, every row UNVERIFIED, with a blank scorecard. The gate is still NOT passed.
- Plan boxes to correct (the plan file is over the size my GitHub connector can rewrite, so it was not edited): step 3.12 header should read `[~]` (its items are `[~]`), step 3.22 header should read `[~]` (F584, F599 `[~]`, F608 `[x]`).
- Not done, and why: F387 voice licences and listening checks (need a person who speaks each language); F599 WebM/MP4 alpha (the test Chromium cannot encode it); every phone and desktop check; live-service checks (network blocked in the build session); the eSpeak NG licence decision (yours); B26 (left aside on request).

## 2026-12-21: Step 4.1 Projects and home: F024 cloud project sync (core built, NOT wired, NOT run live)
- Database: `supabase/migrations/20261221_project_sync.sql` (table `editor_projects`, owner-only row security, 5 MB per project, 200 projects per person, soft delete). **Must be run once in your Supabase SQL editor.**
- Logic `js/ed/s60-sync-logic.js` (pure), provider `js/providers/project-sync-provider.js`, engine `js/ed/s60-sync.js`. Rule: nothing is overwritten silently. Saves are guarded by a revision number; if both this device and the cloud changed, both are kept (the device's version becomes "(conflict copy)"). A delete never removes newer work made on another device; work edited here but deleted elsewhere is kept as a copy.
- Checked: `tools/unit/s60-sync.test.js` (two simulated devices against a fake Supabase client: upload, download, edit, conflict, stale save, delete both ways, oversize project, two accounts kept apart). Full unit suite passes.
- NOT done, so the step and F024 stay `[ ]`: no "Sync now" button or sync status in the project list yet (the engine is not loaded by `editor-pro.html` or `sw.js`); never run against the real Supabase project; media is not synced (a project opened on another device shows its media as missing; media sync is a separate piece of work); no automatic sync in the background; not tried on a phone.
- Needed from you: run the SQL; say whether sync should be automatic or a button.

## 2026-12-21 (later): Phase 4, steps 4.1, 4.10, 4.15
Nothing here is ticked `[x]`: each item is `[~]` (built and checked in headless Chromium at phone width; no phone, no live database).

### Step 4.1 F024 Cloud project sync: now wired
- **Sync** button at the top of the project list (`js/ed/s60-sync-ui.js`). It is a button, not automatic: you decide when projects go to the cloud. Not signed in: the button reads "Sign in" and opens the sign-in page. The last result stays on screen ("2 projects sent. 1 copy kept because both sides changed.").
- Deleting a project that was synced is remembered, so the next Sync removes it from the cloud too (the engine's rules still protect newer work from another device).
- Page, service worker (`genesis-shell-v364`) and delete path load and call it. New test `tests/editor_s60_sync_e2e.py` (fake Supabase inside the page): first upload, nothing to do the second time, a project missing on this device comes back, a delete through the real menu reaches the cloud, signed out sends nothing.
- Still not done: the SQL in `supabase/migrations/20261221_project_sync.sql` has not been run by you, so nothing has touched the real database. Media files are not synced (a project opened on another device shows its media as missing). No background sync. Not tried on a phone.

### Step 4.15 F573 Multiple brands
- Brand panel: a **Brand** row with a chip per brand, **+ New brand**, Rename, Delete brand. Each brand has its own logo, colour, font, caption style, intro and outro. Up to 10; names are unique; the first brand cannot be deleted and is the kit you already had (same storage keys, nothing migrated). Deleting a brand erases its saved kit and files from this device; projects already made do not change.
- Code: `js/ed/s60-brands-logic.js` (pure), changes in `js/ed/s39-brand.js`. Tests: `tools/unit/s60-brands.test.js`, `tests/editor_s60_brands_e2e.py` (two brands keep their own colours, choice survives a reload, duplicate refused, delete falls back to the first brand).
- Limits: brands live on this device only (not synced); a project does not remember which brand it used; F568 (share a template by link) and F574 (photo templates) are not started.

### Step 4.10 F507 Charts and data graphics
- New **Chart** tool in the main tool row. Type or paste rows like `Mon, 12`, pick Bars, Rows, Line, Pie or Donut, a dark card, light card or no card, a colour (the active brand's colour to start) and an optional title. A live preview shows the result and says in words what is wrong ("Add at least two rows", "Line 2 could not be read"). Add chart puts a picture on an overlay track; the numbers stay on the clip, so selecting it and opening Chart shows them again and **Update this chart** redraws the same clip. Adding is one undo step.
- Code: `js/ed/s60-chart-logic.js` (reading, checks, scale, geometry; `tools/unit/s60-chart.test.js`), `js/ed/s60-chart.js` (drawing and panel), test `tests/editor_s60_chart_e2e.py` (all five types draw and differ, text stays small, bad input blocks Add, clip carries its numbers, update keeps one clip, undo and redo, survives reopening). Rendered each type and looked at it.
- Bug caught while checking: the first drawing took the font weight for the font size, so labels came out as a smear. Fixed; the test now fails if label text covers too much of the picture.
- Limits: a still picture, not animated; 12 rows at most (8 for pie and donut); one data series; labels longer than the space are shortened with "…"; fonts are the phone's system font, not the brand font; no import of a spreadsheet or CSV file yet (paste works).

### Plan file
- Boxes corrected now that the plan can be edited with git: steps 3.12 and 3.22 headers `[~]`; 4.1, 4.10, 4.15 headers `[~]`; F024, F507, F573 `[~]`.

### Left in Phase 4 and why
- Needs your service, GPU or accounts: F043 and F044 cloud-drive and link import, F380 to F395 voice conversion, cloning and dubbing, F512 and F513 deblur and upscale, F545 to F549 (Claude or image providers), F604 and F605 publishing (API approval), F609 to F617 teams and review links (backend design), F637 iOS app, B34 pricing.
- Needs a phone to judge: F437 and F438 HDR and wide gamut, F468 lenses, F524 to F529 retouch, F538 and F539 tracking.
- Buildable next without those: F060 PDF and slides as clips (needs a PDF reader library vendored), F519 red-eye and dust spot fix, F568 share template by link, F574 photo templates, F308 3D word art.
- Shell cache v364.

## 2026-12-21: Phase 4, the items that need no server, GPU or phone
All `[~]`: checked in headless Chromium at phone width, not on a phone.
- F060 PDF as clips (PDF tool; first 30 pages; pdf.js 4.10.38 vendored). PowerPoint must be saved as PDF first.
- F308 3D words (extruded lettering as a still overlay; re-editable).
- F519 Spot fix on photo clips: dust/blemish and red-eye. Small marks only; large areas smear. Not for video.
- F568 Share template by link (Share button in the gallery). Layout and text only, no media. Links are checked before use.
- F574 Collage and poster (five layouts, add to video or save picture).
- Code: `js/ed/s61-logic.js`, `js/ed/s61-create.js`; tests `tools/unit/s61.test.js`, `tests/editor_s61_create_e2e.py`. Shell cache v365.
- Still open in Phase 4: cloud import, voice AI, HDR/P3, lenses, retouch, tracking, deblur/upscale, publishing, teams, iOS, pricing, plus F217/F218 object removal, F491 morph cut, F518 lens correction, and the phase gate.

## 2026-12-21: Rest of the buildable Phase 4, and Phase 5 without a server
All `[~]`: headless Chromium only, not a phone.
- F044 Import from a direct https link (only sites that allow cross-origin downloads; 300 MB cap).
- F217/F218 Remove a boxed area (Repair tool). Fills from the edges, so plain backgrounds only; the box does not follow movement.
- F491 Morph cut transition (block-matching warp). Small head movements only; not judged on real talking-head footage.
- F518 Lens distortion correction. Rolling-shutter correction is NOT built.
- F516 Old footage: speckle removal, sharpen, contrast and colour lift. No scratch removal or deflicker.
- F153 Second-screen preview window (desktop).
- Code: `js/ed/s62-logic.js`, `js/ed/s62-repair.js`; tests `tools/unit/s62.test.js`, `tests/editor_s62_repair_e2e.py`. Shell cache v366.
- Rest of Phase 5 needs a model, paid generation, a GPU server or a team backend (F394, F470 (needs moderation and a sandbox design), F517, F528, F550 to F560, F567, F580, F606, F615, F616, F618). Phase gates 4.20 and 5.10 need a real phone.

## 2026-12-22: Auto punch-in
- New **Punch-in** tool (`js/ed/s63-punch.js`): zooms every other main-track shot (Subtle, Normal, Strong, Remove). Shots you already framed or animated are left alone. One undo step. It centres slightly high; it does not detect faces.
- Tests: `tools/unit/s63-punch.test.js`, `tests/editor_s63_punch_e2e.py`. Headless Chromium only, not a phone. Shell cache v397.

## 2026-12-22: Scene detection
- New **Scenes** tool (`js/ed/s63-scenes.js`): splits the selected video clip (or the longest one on the main track) where the picture changes. Three sensitivities, one undo step, runs on the device. Sharp cuts only, not slow fades. Very fast camera moves may be read as cuts.
- Tests: `tools/unit/s63-scenes.test.js`, `tests/editor_s63_scenes_e2e.py`. Headless Chromium with a generated clip, not a phone or real footage. Shell cache v398.

## 2026-12-22: Video progress bar
- New **Progress bar** tool (`js/ed/s63-bar.js`): top or bottom, three thicknesses, five colours, Remove. Saved with the project, drawn by the engine, included in undo. Shell cache v399.
- Test: `tests/editor_s63_bar_e2e.py` (headless Chromium, not a phone).

## 2026-12-23: Velocity, screen record, relight
- **Velocity** (`js/ed/velocity.js`): Punch, Wave, Rush out speed ramps per shot, average 1x so cuts stay on the beat.
- **Screen record** (`js/ed/screenrec.js`): desktop browsers only; the recording itself is not covered by a test.
- **Relight** effect (`gx.relight`): a movable soft light and darker surroundings. Flat, not depth-aware. Shell cache v400.
- Test: `tests/editor_velocity_e2e.py` (headless Chromium, not a phone).

## 2026-12-23: Library pack
- `js/ed/library-pack.js` (original data): 21 filters, 18 text styles, 20 text templates, 9 project templates. `js/ed/glfx.js`: 10 new effects. Shell cache v401.
- Stickers and sound effects were already large and were not changed. No music added (needs licensed tracks).
- Test: `tests/editor_library_pack_e2e.py` (headless Chromium, not a phone).

## 2026-12-23: Beats
- **Beats** (`js/ed/beats.js`): 8 original instrumentals synthesised on the device, offline, no credit needed. Simple synth sound. Shell cache v402. Test: `tests/editor_beats_e2e.py`.

## 2026-12-23: PRO tags
- `js/ed/pro-tags.js`: a PRO tag on processing features (edit `LIST` to change). Display only; nothing locks, charges or adds to the export Pro count. Shell cache v418. Test: `tests/editor_pro_tags_e2e.py`.
- Correction: scene splitting already existed (Smart panel, "Split at scene changes"), so the Scenes tool duplicates it. A 540-template browser also exists under Text.

## 2026-12-24: Step 4.1 and 4.17: sync hardening and media backup
- `editor_projects` SQL applied to the live project (stored size and name checks; deleted projects no longer use up the 200 limit).
- Media backup (F610, F611): opt-in "Back up media" box beside Sync. 50 MB per file, about 500 MB per person. Cloud files no project uses are removed after a day, only after an error-free sync. Account deletion also clears `editor-media`.
- `supabase/migrations/20261224_editor_media.sql` applied to the live project on 2026-12-24.
- Checked: unit tests, `tests/editor_s60_sync_e2e.py` (fake Supabase; its stale delete step was fixed), SQL on local Postgres with a stand-in storage schema. Not tried live or on a phone. Brand files, fonts and LUTs kept outside project assets are not backed up.

## 2026-12-24: Step 4.12: makeup and one chosen person
- F526: lip colour (4 shades), blush, brows, in Face retouch. All start at zero.
- F529: with two faces, retouch everyone, the left person or the right person. Assumes they do not swap sides.
- Checked: `tools/unit/retouch.test.js`, `tests/editor_retouch_makeup_e2e.py` (made-up face on a flat picture, headless Chromium). Not judged on a real face or phone.

## 2026-12-24: Studio extras borrowed from the Editor
- In Studio, Titles panel, folded away: chart on screen, tap reactions, talk timer bar (`js/studio-onscreen.js`). All are burned into the recording and stream.
- Checked: `tests/studio_onscreen_e2e.py` (graphics overlay in headless Chromium; the full Studio page with a camera was not run). Not tried on a phone.

## 2026-12-24: F538 number-plate blur
- Track object > Hide number plate: a wide pixel box; tap the plate and it follows. The plate is marked by hand (no automatic detection). Position only: it does not grow as a car gets closer. Not tried on real car footage or a phone.

## 2026-12-24: F468, F525 (eyes and mouth only), F539
- Face retouch: eye size, mouth size; lenses glasses, shades, crown. No nose slider yet; F524 face shape not started.
- Track object > Pin text to scene: follows sideways and up-down camera movement only, not zoom or rotation; fast pans may drift.
- Not tried on a phone or with real handheld footage.

## 2026-12-24: F513 (photos, 2x), F524 (slim face only), F525 nose
- Upscale 2x: ESRGAN-slim (MIT) on TensorFlow.js (Apache-2.0), both vendored from npm. Photos up to 1280 px. Video upscale not built.
- Narrow nose and slim face are soft-edged local warps; strong settings can bend the background. Not tried on a phone.

## 2026-12-24: Phase 4: stem split, deblur, status corrections
- F383 Stem split: **Split voice and music** on a stereo audio clip makes two clips. Centre-channel signal processing, not a neural model.
- F512 Deblur: photos only, two strengths (Richardson-Lucy, Gaussian blur assumed). Helps slight softness, not shake.
- F546, F549 and F609 boxes corrected to `[~]`: the assistant, image generation and accounts already exist in the app (image generation and live accounts were not exercised in this pass).
- Tests: `tools/unit/s65.test.js`, `tests/editor_s65_e2e.py` (headless Chromium, not a phone).
- Still open in Phase 4: F043 cloud-drive import, F380/F390/F392/F393/F395 voice models, F437/F438 HDR and P3, F527 hair colour (no hair model in the app), F545 script to video with stock, F604/F605 publishing (platform approval), F612-F614/F617 teams and review links, F637 iOS, B34 pricing, gate 4.20 (real phone).
## 2026-12-24: F614 review links
- review.html: owner uploads an exported video (50 MB limit) and shares a link; anyone with it watches and comments at a time. Run supabase/migrations/20261224_review_links.sql first. SQL not run against a database yet; page tested with a stand-in only. No link from the editor yet.

## 2026-12-24: F612, F613, F617 teams; review links live
- Migrations review_links and teams applied to the Supabase project; role rules checked with rolled-back SQL. team.html: invite link, owner/editor/viewer, shared brand files (20 MB each). Projects are not shared yet. Not tried with real accounts in a browser.

## 2026-12-24: F390 (basic), F438 (first version), review/team sharing from the editor
- Delivery chips are speed and pitch presets, not emotional voices.
- P3: opt-in, shown only on P3 screens; not checked on a real P3 display or exported file.
- F437 HDR not built: the editor draws through ordinary 8-bit canvases, so it needs a new pipeline.

## 2026-12-24: F527 hair colour, F392 own-voice cloning
- Hair: MediaPipe hair_segmenter (Apache-2.0) fetched from Google storage on first use.
- Voice: pocket-tts-fast 0.2.0-alpha.0 (MIT, alpha) with Kyutai Pocket TTS (CC BY 4.0, attribution needed in the app's credits). English only; recorded in-app with a spoken consent sentence (the words are not machine-checked).
- Neither real model has been run yet (sandbox cannot reach the model hosts). Tested with stand-ins only.

## 2026-12-24: F393 dub, F395/F380 re-voice (own voice only), F545 script to pictures
- Dub uses the existing online translation and on-device voices; languages without a voice are refused. Re-voice is English, own recorded voice only. Script to video adds still pictures from Openverse with credits.
- Tested with stand-ins only; no real model, translation or Openverse call has been run.

## 2026-12-24: Phase 5: talking photo (F556, F555, F394) and template submissions (F567), all `[~]`
- Talking photo tool: the jaw of a front-facing photo moves with the loudness of a voice clip (up to 60 s). Presenter = the same with Text to speech. Not lip-shape matching; F394 is not applied to video footage.
- Community tool: submit a saved template, browse approved ones; owner approves in admin.html. Run `supabase/migrations/20261224_template_submissions.sql` first (applied to the live project on 2026-12-24; rules checked on local Postgres with stand-ins).
- Checked: `tools/unit/s71.test.js`, `tests/editor_s71_talk_e2e.py` (headless Chromium; one real face photo). Supabase was unreachable, so submit, list and approve are untested. Not tried on a phone. Shell cache v468.
- Still not built: F550, F551 (paid generation), F580 (server), F616 (live co-editing).
- Lip-sync model: talking photo now uses lipsync-2d for mouth shapes, loudness as fallback. Tested with a stand-in model only (the real weights could not be fetched here). Shell cache v469.

## 2026-12-24: F550 AI video (first version, untested with the real model)
- AI video tool: Wan 2.1 1.3B on the person's WebGPU, 6.7 GB download, 480x832, 33 frames, 20 steps. Text to video only, so F551 (image to video) is not built.
- Tested with a stand-in library only: no WebGPU message, confirm, progress, clip added. Real download and generation never run. Shell cache v470.
