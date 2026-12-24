# Genesis Editor: Master Plan

One file with everything. Based on Dawn at commit `40d1f96` and research on 12 Dec 2026. CapCut was not opened or tested directly.

| Part | Contents |
|---|---|
| 1 | How to execute this plan |
| 2 | Phases, step by step |
| 3 | Where we beat CapCut |
| 4 | Design system |
| 5 | Architecture |
| 6 | Full feature catalogue |
| 7 | Risks, decisions and sources |

# Part 1: How to execute

1. Do phases in order, and steps in order inside a phase.
2. One step at a time: build, test, check on a real phone, commit, then move on. Large steps can be split into several sessions.
3. A step is **done** only when: every listed feature works in preview **and** export; undo works; it works on a phone and a desktop; tests are added and all pass; nothing half-built is visible.
4. Tick the box and write the date.
5. At the end of each phase run the scorecard in Part 3 beside CapCut.

Finishing every step gives you the whole catalogue. Whether it is *better* than CapCut is decided by the scorecard and by real users, since CapCut keeps changing. Recheck its features at the start of each phase.

**Prompt to give an AI coding session:**
> Read GENESIS_EDITOR_MASTER_PLAN.md. Execute only step X.Y. Inspect the existing code first and reuse it. Follow Parts 4 and 5. Add tests, run all tests, and report what is done, what is not, and how you checked. Stop after this step.

# Part 2: Phases, step by step

Feature IDs (F001 and so on) are described in Part 6. 🟡 means finish what exists.

## Phase 0: Foundation

**Goal:** New engine under the current editor. Nothing users see should break.

### [~] Step 0.1: Make the ground safe (2026-12-12: tests green, fixtures frozen; device baselines still to do, see PROGRESS.md)

Look into the three failing tests (`tools/e2e/unit_audio_chain.js`, `unit_recorder_mime.js`, `unit_security_sinks.js`; the last concerns camera and microphone not stopping). Freeze 5 real projects as migration fixtures. Record the scorecard (Part 3) for Genesis today and for CapCut on the same phone.

**Done when:** All tests pass or each failure is explained; baseline numbers written down

### [x] Step 0.2: Project schema v4 (done 2026-12-12)

Write the schema (Part 5, section 4) and a pure v2/v3 to v4 migration.

**Done when:** All 5 fixtures open identically

### [~] Step 0.3: Command bus and history (2026-12-12: core done and tested; old UI not yet routed through it, see PROGRESS.md)

Route split, trim, delete and move through commands first, then every other edit (section 5).

**Done when:** Undo and redo work for every edit; crash journal replays

### [ ] Step 0.4: Media pipeline

Spike a demuxer plus `VideoDecoder` on your lowest-end phone, then build ingest, proxy and frame cache with the `<video>` fallback (section 6).

**Done when:** Frame-exact seeking on the test phone

### [ ] Step 0.5: GPU compositor

WebGL2 first beside Canvas 2D, then WebGPU (section 7). Port existing effects, transitions and filters into the plugin format.

**Done when:** Golden frames match

### [ ] Step 0.6: Export on the new engine

Same compositor, streamed to storage, resume kept (section 9).

**Done when:** 10-minute export stays in sync; old export behind a flag

### [ ] Step 0.7: Import and media bin

*Build with:* Ingest worker: demux, probe, proxy, thumbnails, waveform; OPFS

- [ ] F055 Variable-frame-rate handling

**Done when:** all 1 items meet the definition of done in Part 1

### [ ] Step 0.8: Timeline editing

*Build with:* `core/commands`, `core/timeline` (pure, Node-tested), canvas timeline renderer

- [ ] F133 🟡 Fractional-frame-accurate timecode

**Done when:** all 1 items meet the definition of done in Part 1

### [ ] Step 0.9: Beat-CapCut items

- [ ] B14 Resumable export (already built) plus export queue. *Test:* Kill the tab at 50%, resume
- [ ] B22 Export from originals, never proxies. *Test:* Automated check

**Done when:** each test passes

### [ ] Step 0.10: Phase gate

Re-test the features already in Dawn that this phase touched. Run the scorecard. Test on a low-end Android phone. Re-check CapCut for new features and add them to Part 6.

**Done when:** Scorecard written down; no known broken feature

## Phase 1: Everyday parity

**Goal:** A creator can edit a whole short video without missing anything basic.

### [ ] Step 1.1: Design tokens and components

Build the tokens, icon set and component kit from Part 4, with every state.

**Done when:** Kit page shows all components; contrast lint passes

### [ ] Step 1.2: Phone shell

Rebuild top bar, preview, transport, timeline, tool row and sheets (Part 4, sections 5 and 6).

**Done when:** Parity with the old editor, then switch over

### [ ] Step 1.3: Desktop shell

Rail, library, preview, inspector, full-width timeline, shortcuts and command palette.

**Done when:** Every tool reachable with mouse and keyboard

### [ ] Step 1.4: Projects and home

*Build with:* `services/store.js`, OPFS media store, service worker

- [ ] F013 Trash with 30-day restore
- [ ] F014 Project size and storage used
- [ ] F016 Relink missing media
- [ ] F022 🟡 Crash recovery of edit
- [ ] F023 🟡 Single-tab lock
- [ ] F027 Choose frame rate at creation

**Done when:** all 6 items meet the definition of done in Part 1

### [ ] Step 1.5: Import and media bin

*Build with:* Ingest worker: demux, probe, proxy, thumbnails, waveform; OPFS

- [ ] F037 Drag and drop from desktop
- [ ] F039 🟡 Record from camera into project
- [ ] F045 Media bin panel (desktop)
- [ ] F049 Filter by type
- [ ] F053 Replace media keeping edits
- [ ] F054 🟡 HEVC and HDR phone footage

**Done when:** all 6 items meet the definition of done in Part 1

### [ ] Step 1.6: Timeline editing

*Build with:* `core/commands`, `core/timeline` (pure, Node-tested), canvas timeline renderer

- [ ] F066 Main track magnet toggle
- [ ] F073 Split all tracks
- [ ] F081 Ripple delete on any track
- [ ] F087 Cut to clipboard
- [ ] F094 Mute track
- [ ] F095 Solo track
- [ ] F099 Marquee select (desktop)
- [ ] F101 Group and ungroup
- [ ] F102 Link and unlink video with audio
- [ ] F117 🟡 J K L shuttle
- [ ] F118 Set in and out range
- [ ] F120 Jump to previous or next cut
- [ ] F125 Disable a clip
- [ ] F126 Replace clip
- [ ] F132 Free playhead (desktop)

**Done when:** all 15 items meet the definition of done in Part 1

### [ ] Step 1.7: Preview and canvas

*Build with:* `engine/compositor` on WebGPU with WebGL2 fallback, in a worker on OffscreenCanvas

- [ ] F141 Centre and edge alignment guides
- [ ] F142 Rotation snap at 0 and 90
- [ ] F146 Preview quality (full, half, quarter)
- [ ] F147 Dropped-frame indicator
- [ ] F149 Edit text directly on canvas
- [ ] F150 Layer order front and back
- [ ] F152 Compare before and after
- [ ] F159 Background blur amount
- [ ] F160 Background image

**Done when:** all 9 items meet the definition of done in Part 1

### [ ] Step 1.8: Clip transform and compositing

*Build with:* Compositor layer node; values are animatable properties

- [ ] F175 Crop handles on canvas
- [ ] F184 Borders and rounded corners

**Done when:** all 2 items meet the definition of done in Part 1

### [ ] Step 1.9: Masks, keying and cutout

*Build with:* Matting providers (on device first), mask textures in compositor

- [ ] F193 Mask: linear
- [ ] F194 Mask: mirror band
- [ ] F198 🟡 Mask position, size, rotation
- [ ] F200 Mask invert
- [ ] F205 Chroma eyedropper

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 1.10: Speed and time (2026-12-12: built and checked in headless Chromium; phone and desktop checks still to do, see PROGRESS.md)

*Build with:* Time-remap function in `core/time`; optical flow model for interpolation

- [ ] F220 Speed up to 100x
- [ ] F221 Set duration directly
- [ ] F222 🟡 Keep or change pitch
- [ ] F236 🟡 Freeze duration control

**Done when:** all 4 items meet the definition of done in Part 1

### [~] Step 1.11: Animation and keyframes (2026-12-12: built and checked in headless Chromium; phone and desktop checks still to do, see PROGRESS.md)

*Build with:* Every numeric property is `Animatable`; one evaluator shared by preview and export

- [ ] F244 Keyframe volume
- [ ] F251 Move keyframes on timeline
- [ ] F252 Previous and next keyframe buttons
- [ ] F253 🟡 In animations
- [ ] F254 🟡 Out animations
- [ ] F255 Combo animations
- [ ] F263 🟡 Photo Ken Burns auto motion

**Done when:** all 7 items meet the definition of done in Part 1

### [~] Step 1.12: Text and titles (2026-12-12: built and checked in headless Chromium; phone and desktop checks still to do, see PROGRESS.md)

*Build with:* Text layout engine on HarfBuzz-shaped glyphs to SDF atlas; bundled open-licence fonts

- [ ] F267 🟡 Multi-line text
- [ ] F268 Text box width and wrapping
- [ ] F270 100+ bundled open-licence fonts
- [ ] F275 Full colour picker with hex
- [ ] F280 Underline
- [ ] F281 🟡 Alignment
- [ ] F282 🟡 Letter spacing
- [ ] F283 Line spacing
- [ ] F284 Text case
- [ ] F288 Box corner radius and padding
- [ ] F289 Shadow
- [ ] F295 🟡 Right-to-left and complex scripts
- [ ] F300 Save my text style
- [ ] F301 Apply style to all text

**Done when:** all 14 items meet the definition of done in Part 1

### [~] Step 1.13: Captions and transcript (2026-12-12: code done and unit-tested; device check pending, see PROGRESS.md)

*Build with:* Whisper in a worker (WebGPU); server option for long files

- [ ] F311 🟡 Choose caption language
- [ ] F312 🟡 Auto-detect language
- [ ] F319 Split and merge captions
- [ ] F320 🟡 Caption list editor
- [ ] F321 Find and replace
- [ ] F323 🟡 Position all
- [ ] F326 Export VTT
- [ ] F336 Silence threshold and padding controls

**Done when:** all 8 items meet the definition of done in Part 1

### [~] Step 1.14: Audio (2026-12-12: partly done, F371 neural noise reduction not built; device check pending, see PROGRESS.md)

*Build with:* AudioWorklet graph shared by preview and offline render (`audio/chain.js`)

- [ ] F342 🟡 Master volume
- [ ] F345 🟡 Mute clip
- [ ] F347 🟡 Detach and re-attach audio
- [ ] F358 🟡 Manual beat markers
- [ ] F365 🟡 Compressor
- [ ] F371 🟡 Neural noise reduction in Editor
- [ ] F375 🟡 LUFS target choice

**Done when:** all 7 items meet the definition of done in Part 1

### [~] Step 1.15: Filters and colour (2026-12-12: code done; phone speed not measured, see PROGRESS.md)

*Build with:* 16-bit float colour pipeline; 3D LUT and grade shaders

- [ ] F414 Highlights
- [ ] F415 Shadows
- [ ] F416 Whites
- [ ] F417 Blacks
- [ ] F418 Sharpen
- [ ] F420 Vibrance
- [ ] F434 Copy grade to all clips

**Done when:** all 7 items meet the definition of done in Part 1

### [ ] Step 1.16: Video effects

*Build with:* Effect manifest (JSON) + WGSL/GLSL shader; same file drives preview tile and export

- [ ] F454 Per-effect parameters
- [ ] F455 🟡 Stack several effects
- [ ] F457 Apply effect to one layer only

**Done when:** all 3 items meet the definition of done in Part 1

### [~] Step 1.17: Transitions (2026-12-12: Slide Down wired and checked in headless Chromium; phone and desktop checks still to do, see PROGRESS.md)

*Build with:* Two-input shader nodes in the same manifest format

- [ ] F477 Slide down

**Done when:** all 1 items meet the definition of done in Part 1

### [~] Step 1.18: Stickers and graphics (2026-12-12: shapes, own PNG/GIF sticker, watermark wired and checked in headless Chromium; Lottie not built; device checks to do, see PROGRESS.md)

*Build with:* Vector (Lottie) and image layers

- [ ] F498 Import your own PNG or GIF sticker
- [ ] F499 Shapes: rectangle, circle, line, arrow, star
- [ ] F508 🟡 Watermark you choose

**Done when:** all 3 items meet the definition of done in Part 1

### [~] Step 1.19: Export and publish (2026-12-12: range and single frame added, fps and size estimate already existed; checked in headless Chromium; device checks to do, see PROGRESS.md)

*Build with:* Offline render in a worker, WebCodecs encode, mux; segmented and resumable

- [ ] F583 24, 25, 50 fps
- [ ] F587 Estimated file size
- [ ] F594 Export only a range
- [ ] F598 🟡 Export single frame as image

**Done when:** all 4 items meet the definition of done in Part 1

### [~] Step 1.20: Settings, help and access (2026-12-12: text size, reduce motion, haptics, model list, labels done; full keyboard timeline check and screen-reader test still to do, see PROGRESS.md)

*Build with:* Shared app shell

- [ ] F624 🟡 Screen-reader labels
- [ ] F625 🟡 Full keyboard operation
- [ ] F626 🟡 Reduced motion
- [ ] F627 🟡 Text scaling to 130%
- [ ] F630 🟡 Haptics setting
- [ ] F631 Data and model download manager

**Done when:** all 6 items meet the definition of done in Part 1

### [~] Step 1.21: Beat-CapCut items (2026-12-13: 9 of 14 pass in headless Chromium; B02, B06, B20, B31, B32 open, see PROGRESS.md)

- [x] B01 Your footage stays on your device by default. *Test:* Core editing and export work in flight mode
- [ ] B02 Plain-language terms: we claim no rights to your content. *Test:* One-page summary, lawyer checked
- [x] B03 No surprise paywall: Pro is marked before you apply it. *Test:* No export is ever blocked by something added without a visible badge
- [x] B04 No forced watermark or end card. *Test:* Automated export test
- [ ] B06 Works on the web with no install, and as an Android app. *Test:* Same project opens in both
- [x] B10 Edit by words (already built): delete text, video is cut. *Test:* Extend with filler and retake removal
- [x] B11 Clean room from Studio: swap the background after recording (already built). *Test:* Room swap with no re-shoot
- [x] B12 Command palette and fully remappable shortcuts. *Test:* Every command reachable by typing
- [x] B16 Safe-area simulator for each platform's buttons and captions. *Test:* Warning when text is covered
- [ ] B20 16-bit float compositing, linear-light blends, dithered output. *Test:* No banding on gradient test chart
- [x] B21 Frame-exact preview equals export (one render graph). *Test:* Golden-frame comparison, PSNR at or above 40 dB
- [x] B30 Low-data mode: models and packs downloaded only on request, size shown first. *Test:* First edit needs no model download
- [ ] B31 Runs on modest Android phones. *Test:* 1080p, 3 layers, at least 30 fps preview on a 4 GB device
- [ ] B32 Battery and heat saver that lowers preview quality, never export quality. *Test:* Device test

**Done when:** each test passes

### [ ] Step 1.22: Phase gate

Re-test the features already in Dawn that this phase touched. Run the scorecard. Test on a low-end Android phone. Re-check CapCut for new features and add them to Part 6.

**Done when:** Scorecard written down; no known broken feature

## Phase 2: Power editor

**Goal:** A desktop user can finish a full YouTube video.

### [~] Step 2.1: Projects and home

*Build with:* `services/store.js`, OPFS media store, service worker

- [~] F009 Project search
- [~] F010 Project folders
- [~] F012 Bulk select and delete projects
- [~] F015 Storage cleanup assistant
- [~] F028 Project cover picker

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 2.2: Import and media bin

*Build with:* Ingest worker: demux, probe, proxy, thumbnails, waveform; OPFS

- [~] F038 Paste image from clipboard
- [~] F040 Record screen into project
- [~] F041 Record screen and camera together
- [~] F046 Bin folders
- [~] F047 Bin search
- [~] F048 Sort by name, date, length
- [~] F050 Favourite media
- [~] F051 Show which media is used
- [~] F052 Source preview with in and out points
- [~] F057 Animated GIF and WebP import
- [~] F058 Transparent video import (alpha WebM)
- [~] F061 Metadata inspector (codec, fps, colour space)
- [~] F063 Proxy resolution choice

**Done when:** all 13 items meet the definition of done in Part 1

### [~] Step 2.3: Timeline editing

*Build with:* `core/commands`, `core/timeline` (pure, Node-tested), canvas timeline renderer

- [~] F071 Adjustment layer track
- [~] F074 Blade tool mode
- [~] F076 🟡 Ripple trim
- [~] F077 Roll edit
- [~] F078 Slip edit
- [~] F079 Slide edit
- [~] F086 Paste attributes only
- [~] F090 Reorder tracks
- [~] F091 Rename tracks
- [~] F093 Track height control
- [~] F103 Compound clips
- [~] F104 Open and edit inside a compound
- [~] F106 Copy between projects
- [~] F108 Visible undo history list
- [~] F119 Loop playback of range
- [~] F121 Timeline skimming preview (desktop)
- [~] F123 Marker colours and notes
- [~] F124 Marker list
- [~] F127 🟡 Clip labels and colour
- [~] F134 Gap clips and close gaps

**Done when:** all 20 items meet the definition of done in Part 1

### [~] Step 2.4: Preview and canvas (2026-12-14: built in the current canvas editor and checked in headless Chromium; GPU compositor not used; phone and desktop checks still to do, see PROGRESS.md)

*Build with:* `engine/compositor` on WebGPU with WebGL2 fallback, in a worker on OffscreenCanvas

- [~] F143 Safe-area overlays per platform
- [~] F144 Grid and thirds overlay
- [~] F145 Preview zoom and pan
- [~] F151 Align to canvas buttons
- [~] F155 2:1 and 5.8-inch ratios
- [~] F156 Custom canvas size
- [~] F161 Background gradient

**Done when:** all 7 items meet the definition of done in Part 1

### [~] Step 2.5: Clip transform and compositing

*Build with:* Compositor layer node; values are animatable properties

- [~] F166 Separate width and height scale
- [~] F172 Anchor point
- [~] F180 More blend modes: colour dodge, colour burn, hard light, linear add
- [~] F182 Split-screen layouts
- [~] F183 Collage grids
- [~] F185 Drop shadow
- [~] F186 Outline or glow on cutout subject

**Done when:** all 7 items meet the definition of done in Part 1

### [~] Step 2.6: Masks, keying and cutout

*Build with:* Matting providers (on device first), mask textures in compositor

- [~] F195 Mask: text shape
- [~] F196 Freeform pen mask
- [~] F197 Brush mask
- [~] F201 Mask keyframes
- [~] F207 Luma key
- [~] F211 Cutout edge refine brush
- [~] F215 Cutout outline styles
- [~] F216 Text behind person

**Done when:** all 8 items meet the definition of done in Part 1

### [~] Step 2.7: Speed and time

*Build with:* Time-remap function in `core/time`; optical flow model for interpolation

- [~] F231 Frame blending
- [~] F237 Time remap keyframes
- [~] F238 Boomerang
- [~] F239 Loop clip N times

**Done when:** all 4 items meet the definition of done in Part 1

### [~] Step 2.8: Animation and keyframes

*Build with:* Every numeric property is `Animatable`; one evaluator shared by preview and export

- [~] F242 Keyframe colour adjustments
- [~] F243 Keyframe effect parameters
- [~] F245 Keyframe mask
- [~] F246 Keyframe filter strength
- [~] F247 Keyframe text style
- [~] F249 Bezier graph editor
- [~] F250 Copy and paste keyframes
- [~] F256 Loop animations for video and stickers

**Done when:** all 8 items meet the definition of done in Part 1

### [~] Step 2.9: Text and titles

*Build with:* Text layout engine on HarfBuzz-shaped glyphs to SDF atlas; bundled open-licence fonts

- [~] F271 Import your own font
- [~] F272 Font search and favourites
- [~] F276 Eyedropper
- [~] F277 Gradient fill
- [~] F286 Multiple outlines
- [~] F291 Curved text
- [~] F293 Bubble and callout shapes
- [~] F294 Per-word and per-letter styling
- [~] F307 Countdown, scoreboard, ticker graphics

**Done when:** all 9 items meet the definition of done in Part 1

### [~] Step 2.10: Captions and transcript

*Build with:* Whisper in a worker (WebGPU); server option for long files

- [~] F316 Keyword highlight auto
- [~] F317 Karaoke colour sweep
- [~] F328 Bilingual captions
- [~] F331 Filler-word detection
- [~] F333 Remove all filler words

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 2.11: Audio

*Build with:* AudioWorklet graph shared by preview and offline render (`audio/chain.js`)

- [~] F344 Fade curve shapes
- [~] F349 Count-in and monitoring
- [~] F351 Licensed sound effects library
- [~] F352 Licensed music library
- [~] F354 Favourite sounds
- [~] F363 10-band EQ
- [~] F367 De-esser
- [~] F368 Reverb
- [~] F369 Stereo pan
- [~] F373 🟡 Voice enhance
- [~] F378 30+ voice effects
- [~] F379 Pitch shift
- [~] F385 Copyright and licence check for bundled audio

**Done when:** all 13 items meet the definition of done in Part 1

### [~] Step 2.12: Filters and colour

*Build with:* 16-bit float colour pipeline; 3D LUT and grade shaders

- [~] F397 100+ look pack
- [~] F399 Filter favourites
- [~] F419 Clarity
- [~] F421 Dehaze
- [~] F422 HSL per colour (8 bands)
- [~] F423 RGB curves
- [~] F424 Colour wheels (lift, gamma, gain, offset)
- [~] F427 Waveform scope
- [~] F428 Vectorscope
- [~] F429 Histogram
- [~] F431 Auto colour correct
- [~] F435 Adjustment layers

**Done when:** all 12 items meet the definition of done in Part 1

### [~] Step 2.13: Video effects

*Build with:* Effect manifest (JSON) + WGSL/GLSL shader; same file drives preview tile and export

- [~] F456 Reorder effect stack
- [~] F459 Blur family: gaussian, radial, zoom, motion, tilt-shift
- [~] F460 Lens family: fisheye, chromatic aberration, anamorphic flare
- [~] F461 Light family: leaks, sweeps, rays, bokeh
- [~] F462 Retro family: CRT, film burn, dust, super 8
- [~] F464 Distort family: ripple, swirl, bulge, kaleidoscope

**Done when:** all 6 items meet the definition of done in Part 1

### [~] Step 2.14: Transitions

*Build with:* Two-input shader nodes in the same manifest format

- [~] F488 Easing control
- [~] F489 Direction control
- [~] F490 Transition with sound
- [~] F493 Overlay-track transitions
- [~] F494 Favourite transitions

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 2.15: Stickers and graphics

*Build with:* Vector (Lottie) and image layers

- [~] F496 Animated sticker library
- [~] F497 Sticker search
- [~] F500 Drawing and doodle tool
- [~] F501 Lottie import
- [~] F504 🟡 QR code sticker
- [~] F505 Progress bar and timer graphics
- [~] F506 🟡 Social handle and subscribe cards

**Done when:** all 7 items meet the definition of done in Part 1

### [~] Step 2.16: Tracking

*Build with:* Point, box and segmentation trackers writing keyframes the user can edit

- [~] F532 Reframe subject choice and smoothing

**Done when:** all 1 items meet the definition of done in Part 1

### [~] Step 2.17: AI creation and assistants

*Build with:* Assistant emits ordinary editor commands; generation via metered providers

- [~] F543 Scene-change detection
- [~] F548 🟡 Script writer and teleprompter link

**Done when:** all 2 items meet the definition of done in Part 1

### [~] Step 2.18: Templates and brand

*Build with:* Template = project with replaceable slots

- [~] F563 🟡 Template slots UI
- [~] F569 🟡 Brand kit logo and colour
- [~] F570 Brand fonts
- [~] F571 Brand intro and outro
- [~] F572 Brand caption style

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 2.19: Export and publish

*Build with:* Offline render in a worker, WebCodecs encode, mux; segmented and resumable

- [~] F578 HEVC export where the device encodes it
- [~] F579 AV1 export where the device encodes it
- [~] F586 Custom bitrate
- [~] F592 Export queue
- [~] F593 Batch several ratios
- [~] F596 Export M4A or MP3
- [~] F597 Export GIF
- [~] F600 Cover and thumbnail editor

**Done when:** all 8 items meet the definition of done in Part 1

### [~] Step 2.20: Settings, help and access

*Build with:* Shared app shell

- [~] F628 Language packs and translation of the UI
- [~] F632 Low-data mode
- [~] F633 Battery and heat saver
- [~] F635 🟡 Diagnostics report
- [~] F638 🟡 Desktop installable app

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 2.21: Beat-CapCut items

- [~] B05 Open project format plus OTIO and FCPXML export. *Test:* Round trip into another editor
- [~] B13 Version history with visual compare and branches. *Test:* Restore any point; compare two side by side
- [~] B15 One edit, many shapes: 9:16, 16:9, 1:1 kept in sync, each with its own layout overrides. *Test:* Change a cut once, all variants follow
- [~] B18 Record and replay your own actions as macros. *Test:* Apply a macro to another project
- [~] B23 Quality report before export: clipped audio, loudness, black frames, offline media, text outside safe area, upscaled clips. *Test:* Each problem jumps to its place
- [~] B24 Loudness target per platform with true-peak limiting. *Test:* Within 1 LU of target
- [~] B25 Colour-managed pipeline with scopes on phone. *Test:* Scopes match a reference tool

**Done when:** each test passes

### [~] Step 2.22: Phase gate (2026-12-17: automated re-test and CapCut re-check done; phone test, phone scorecard and B21 open, see GATE_2_22.md)

Re-test the features already in Dawn that this phase touched. Run the scorecard. Test on a low-end Android phone. Re-check CapCut for new features and add them to Part 6.

**Done when:** Scorecard written down; no known broken feature

## Phase 3: On-device intelligence

**Goal:** Smart tools that run on the phone, or say clearly why they cannot.

### [x] Step 3.1: Projects and home (done 2026-12-19; built in the device-intelligence work, checked in tests/editor_device_e2e.py)

*Build with:* `services/store.js`, OPFS media store, service worker

- [x] F011 Project tags
- [x] F020 Visual version compare
- [x] F030 Import an SRT-only project

**Done when:** all 3 items meet the definition of done in Part 1

### [~] Step 3.2: Import and media bin (2026-12-19: built and tested; F042 QR import still needs a real phone and network test)

*Build with:* Ingest worker: demux, probe, proxy, thumbnails, waveform; OPFS

- [x] F042 Import from phone by QR code
- [x] F056 Image sequence import
- [x] F059 SVG import

**Done when:** all 3 items meet the definition of done in Part 1

### [x] Step 3.3: Timeline editing (done 2026-12-18)

*Build with:* `core/commands`, `core/timeline` (pure, Node-tested), canvas timeline renderer

- [x] F092 Track colour
- [x] F105 Multiple timelines in one project

**Done when:** all 2 items meet the definition of done in Part 1

### [x] Step 3.4: Preview and canvas (done 2026-12-18)

*Build with:* `engine/compositor` on WebGPU with WebGL2 fallback, in a worker on OffscreenCanvas

- [x] F162 Background video

**Done when:** all 1 items meet the definition of done in Part 1

### [x] Step 3.5: Clip transform and compositing (done 2026-12-18)

*Build with:* Compositor layer node; values are animatable properties

- [x] F177 3D tilt and perspective
- [x] F178 Corner pin
- [x] F187 Motion blur on animated layers

**Done when:** all 3 items meet the definition of done in Part 1

### [x] Step 3.6: Masks, keying and cutout (done 2026-12-18; classical methods, no ML)

*Build with:* Matting providers (on device first), mask textures in compositor

- [x] F202 Mask tracking
- [x] F203 Multiple masks per clip
- [x] F208 Garbage matte
- [x] F212 Object cutout (tap anything)
- [x] F213 Custom cutout by brush strokes
- [x] F214 Sky replacement

**Done when:** all 6 items meet the definition of done in Part 1

### [~] Step 3.7: Speed and time (2026-12-18: built, checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md)

*Build with:* Time-remap function in `core/time`; optical flow model for interpolation

- [~] F232 Optical-flow smooth slow motion
- [~] F240 Stutter and repeat

**Done when:** all 2 items meet the definition of done in Part 1

### [~] Step 3.8: Animation and keyframes (2026-12-18: built, checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md)

*Build with:* Every numeric property is `Animatable`; one evaluator shared by preview and export

- [~] F264 3D zoom (depth parallax from a photo)
- [~] F265 Path animation drawn on canvas

**Done when:** all 2 items meet the definition of done in Part 1

### [x] Step 3.9: Text and titles (done 2026-12-18; 540 generated templates, tracking is classical)

*Build with:* Text layout engine on HarfBuzz-shaped glyphs to SDF atlas; bundled open-licence fonts

- [x] F278 Image or video fill inside text
- [x] F292 Vertical text
- [x] F299 500+ template pack
- [x] F309 Text tracking to a subject

**Done when:** all 4 items meet the definition of done in Part 1

### [~] Step 3.10: Captions and transcript (built 2026-12-18, not signed off on a phone)

*Build with:* Whisper in a worker (WebGPU); server option for long files

- [x] F327 Export ASS with styling
- [~] F329 Translate captions
- [x] F330 Auto emoji
- [x] F334 Remove repeated takes
- [~] F337 Speaker labels
- [x] F338 Profanity bleep
- [~] F339 Lyrics captions for your own audio
- [x] F340 Script-guided caption correction

**Done when:** all 8 items meet the definition of done in Part 1

### [~] Step 3.11: Audio (2026-12-20: built, unit-tested, checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md)

*Build with:* AudioWorklet graph shared by preview and offline render (`audio/chain.js`)

- [~] F353 Music search by mood and length
- [~] F359 Auto montage to music
- [~] F360 Fit music to video length
- [~] F372 Echo and room-reverb removal
- [~] F381 Vocal isolation
- [~] F382 Remove vocals (karaoke)

**Done when:** all 6 items meet the definition of done in Part 1

### [~] Step 3.12: Text to speech and voice

*Build with:* Provider interface; open models on device, premium voices on server

- [~] F386 Text to speech
- [~] F387 Multiple languages (preview: 15 Piper voices, 12 languages, on the device; no Yoruba, Hausa or Igbo; see PROGRESS.md)
- [~] F388 Voice list with preview
- [~] F389 Speed and pitch of voice
- [~] F391 Turn all captions into speech

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 3.13: Filters and colour (2026-12-20: built, unit-tested, checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md)

*Build with:* 16-bit float colour pipeline; 3D LUT and grade shaders

- [~] F402 Export grade as .cube
- [~] F425 Qualifier secondaries
- [~] F426 Windows with tracking
- [x] F430 Parade scope
- [~] F432 Match colour between clips
- [~] F433 Skin tone protect
- [~] F436 Log footage input transforms

**Done when:** all 7 items meet the definition of done in Part 1

### [~] Step 3.14: Video effects (2026-12-19: built, checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md)

*Build with:* Effect manifest (JSON) + WGSL/GLSL shader; same file drives preview tile and export

- [~] F463 Weather family: rain, snow, fog, sparks
- [~] F465 Comic, sketch, halftone, posterise
- [~] F466 Neon edges and subject echo
- [~] F467 Body effects (follow pose)
- [~] F469 Photo effects: 3D depth motion

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 3.15: Transitions (2026-12-18: checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md)

*Build with:* Two-input shader nodes in the same manifest format

- [x] F492 100+ transition pack

**Done when:** all 1 items meet the definition of done in Part 1

### [~] Step 3.16: Stickers and graphics (2026-12-18: built, checked in headless Chromium; live GIF service and phone checks to do, see PROGRESS.md)

*Build with:* Vector (Lottie) and image layers

- [~] F502 GIF search from a licensed provider
- [~] F503 Sticker tracking to a subject

**Done when:** all 2 items meet the definition of done in Part 1

### [~] Step 3.17: Enhance and repair (2026-12-19: built, checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md)

*Build with:* On-device where the phone can; export job or GPU server otherwise

- [~] F509 Stabilise
- [~] F510 Reduce image noise
- [~] F511 Remove flicker
- [~] F514 Frame-rate boost
- [~] F515 Low-light lift

**Done when:** all 5 items meet the definition of done in Part 1

### [x] Step 3.18: Face and body retouch (done 2026-12-19; face only, checked on one real portrait)

*Build with:* Face landmarks and pose (MediaPipe); warps and masks in compositor. Off by default

- [x] F520 Skin smoothing
- [x] F521 Even skin tone
- [x] F522 Teeth and eye brighten
- [x] F523 Under-eye softening
- [x] F530 Retouch disclosure label option

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 3.19: Tracking (2026-12-19: built, checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md)

*Build with:* Point, box and segmentation trackers writing keyframes the user can edit

- [~] F533 Track object
- [~] F534 Attach text to track
- [~] F535 Attach sticker to track
- [~] F536 Attach mask or blur to track
- [~] F537 Face auto-blur for privacy
- [~] F540 Manual track correction

**Done when:** all 6 items meet the definition of done in Part 1

### [~] Step 3.20: AI creation and assistants (2026-12-20: built, unit-tested, checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md; Claude-backed replies not exercised)

*Build with:* Assistant emits ordinary editor commands; generation via metered providers

- [~] F542 Long video to several shorts
- [~] F544 Auto rough cut from raw takes
- [~] F547 Title, description and hashtag writer
- [~] F552 🟡 AI background generation
- [~] F558 AI thumbnail maker

**Done when:** all 5 items meet the definition of done in Part 1

### [~] Step 3.21: Templates and brand (2026-12-20: built, unit-tested, checked in headless Chromium; phone and desktop checks to do, see PROGRESS.md)

*Build with:* Template = project with replaceable slots

- [~] F564 Lock parts of a template
- [~] F565 Template gallery
- [~] F566 Search and categories

**Done when:** all 3 items meet the definition of done in Part 1

### [~] Step 3.22: Export and publish

*Build with:* Offline render in a worker, WebCodecs encode, mux; segmented and resumable

- [~] F584 120 fps
- [~] F599 Alpha-channel export (PNG frames in a ZIP; MP4 and WebM alpha not offered)
- [x] F608 Timeline interchange (OTIO, FCPXML)

**Done when:** all 3 items meet the definition of done in Part 1

### [x] Step 3.23: Settings, help and access (done 2026-12-19; checked in tests/editor_device_e2e.py)

*Build with:* Shared app shell

- [x] F620 Custom shortcuts
- [x] F629 Right-to-left UI
- [x] F634 Privacy dashboard

**Done when:** all 3 items meet the definition of done in Part 1

### [ ] Step 3.24: Beat-CapCut items

- [x] B17 Explainable assistant: every AI action is a list of normal edits you can accept one by one or undo. *Test:* No opaque result (2026-12-20: checked in headless Chromium, see PROGRESS.md)
- [~] B26 Studio-grade hair cutout offered as a GPU export job (your Modal service). *Test:* Blind test against CapCut on 30 clips — PARTIAL: client built (button, consent, job, preview matte). Tested only against a stand-in. Export stall fixed by recovery (2026-12-21): a 29 s clip bakes and exports with the stand-in, but the test browser's decoder still wedges and is reopened several times. Not deployed to Modal; blind test not done.
- [ ] B33 Captions for Nigerian English, Pidgin, Yoruba, Hausa, Igbo. *Test:* Measure word error rate on recorded samples first; fine-tune if poor

**Done when:** each test passes

### [ ] Step 3.25: Phase gate

Re-test the features already in Dawn that this phase touched. Run the scorecard. Test on a low-end Android phone. Re-check CapCut for new features and add them to Part 6.

**Done when:** Scorecard written down; no known broken feature

## Phase 4: Cloud and reach

**Goal:** Sync, teams, review and publishing.

### [~] Step 4.1: Projects and home

*Build with:* `services/store.js`, OPFS media store, service worker

- [~] F024 Cloud project sync (Sync button, text of projects only; media not synced; not run against the live database; see PROGRESS.md)

**Done when:** all 1 items meet the definition of done in Part 1

### [~] Step 4.2: Import and media bin

*Build with:* Ingest worker: demux, probe, proxy, thumbnails, waveform; OPFS

- [ ] F043 Import from cloud drives
- [~] F044 Import from a link you own
- [~] F060 PDF or slides as clips

**Done when:** all 3 items meet the definition of done in Part 1

### [~] Step 4.3: Masks, keying and cutout

*Build with:* Matting providers (on device first), mask textures in compositor

- [~] F217 Remove object and fill
- [~] F218 Remove logo or blemish area you own

**Done when:** all 2 items meet the definition of done in Part 1

### [~] Step 4.4: Text and titles

*Build with:* Text layout engine on HarfBuzz-shaped glyphs to SDF atlas; bundled open-licence fonts

- [~] F308 Word art 3D

**Done when:** all 1 items meet the definition of done in Part 1

### [~] Step 4.5: Audio

*Build with:* AudioWorklet graph shared by preview and offline render (`audio/chain.js`)

- [~] F380 AI voice conversion (consented voices)
- [~] F383 Stem split

**Done when:** all 2 items meet the definition of done in Part 1

### [ ] Step 4.6: Text to speech and voice

*Build with:* Provider interface; open models on device, premium voices on server

- [~] F390 Emotion styles
- [~] F392 Clone your own voice with recorded consent
- [~] F393 Dubbing into another language
- [~] F395 Speech-to-speech voice change

**Done when:** all 4 items meet the definition of done in Part 1

### [ ] Step 4.7: Filters and colour

*Build with:* 16-bit float colour pipeline; 3D LUT and grade shaders

- [ ] F437 HDR (HLG, PQ) pipeline
- [~] F438 Wide-gamut P3 preview and export

**Done when:** all 2 items meet the definition of done in Part 1

### [ ] Step 4.8: Video effects

*Build with:* Effect manifest (JSON) + WGSL/GLSL shader; same file drives preview tile and export

- [~] F468 Face effects and lenses

**Done when:** all 1 items meet the definition of done in Part 1

### [~] Step 4.9: Transitions

*Build with:* Two-input shader nodes in the same manifest format

- [~] F491 Morph cut for talking heads

**Done when:** all 1 items meet the definition of done in Part 1

### [~] Step 4.10: Stickers and graphics

*Build with:* Vector (Lottie) and image layers

- [~] F507 Charts and data graphics (still picture; bar, rows, line, pie, donut; no animated growth yet)

**Done when:** all 1 items meet the definition of done in Part 1

### [~] Step 4.11: Enhance and repair

*Build with:* On-device where the phone can; export job or GPU server otherwise

- [~] F512 Deblur
- [~] F513 Upscale 2x and 4x
- [~] F518 Lens distortion and rolling-shutter correction
- [~] F519 Red-eye and dust spot fix

**Done when:** all 4 items meet the definition of done in Part 1

### [~] Step 4.12: Face and body retouch

*Build with:* Face landmarks and pose (MediaPipe); warps and masks in compositor. Off by default

- [~] F524 Face shape sliders
- [~] F525 Eye, nose, mouth sliders
- [~] F526 Makeup: lips, blush, brows
- [~] F527 Hair colour
- [~] F529 Retouch one chosen person (left or right of two)

**Done when:** all 5 items meet the definition of done in Part 1

### [ ] Step 4.13: Tracking

*Build with:* Point, box and segmentation trackers writing keyframes the user can edit

- [~] F538 Number-plate blur
- [~] F539 Camera tracking (pin to scene)

**Done when:** all 2 items meet the definition of done in Part 1

### [~] Step 4.14: AI creation and assistants

*Build with:* Assistant emits ordinary editor commands; generation via metered providers

- [~] F545 Script to video with stock
- [~] F546 Prompt-based editing assistant
- [~] F549 🟡 AI image generation

**Done when:** all 3 items meet the definition of done in Part 1

### [~] Step 4.15: Templates and brand

*Build with:* Template = project with replaceable slots

- [~] F568 Share template by link
- [~] F573 Multiple brands
- [~] F574 Photo templates (collage, poster)

**Done when:** all 3 items meet the definition of done in Part 1

### [ ] Step 4.16: Export and publish

*Build with:* Offline render in a worker, WebCodecs encode, mux; segmented and resumable

- [ ] F604 Direct publish to YouTube
- [ ] F605 Direct publish to TikTok and Instagram (subject to their API approval)

**Done when:** all 2 items meet the definition of done in Part 1

### [~] Step 4.17: Cloud and teamwork

*Build with:* Optional backend (Supabase is already wired for accounts)

- [~] F609 🟡 Accounts
- [~] F610 Cloud backup (opt-in media backup; not tried live or on a phone; see PROGRESS.md)
- [~] F611 Sync across devices (manual Sync button; see PROGRESS.md)
- [~] F612 Shared team space
- [~] F613 Roles and permissions
- [~] F614 Review link with timestamped comments
- [~] F617 Shared brand assets

**Done when:** all 7 items meet the definition of done in Part 1

### [ ] Step 4.18: Settings, help and access

*Build with:* Shared app shell

- [ ] F637 iOS app

**Done when:** all 1 items meet the definition of done in Part 1

### [ ] Step 4.19: Beat-CapCut items

- [ ] B34 Local-currency pricing, if and when you charge. *Test:* n/a

**Done when:** each test passes

### [ ] Step 4.20: Phase gate

Re-test the features already in Dawn that this phase touched. Run the scorecard. Test on a low-end Android phone. Re-check CapCut for new features and add them to Part 6.

**Done when:** Scorecard written down; no known broken feature

## Phase 5: Frontier

**Goal:** Generative video, avatars, community packs and live co-editing.

### [~] Step 5.1: Preview and canvas

*Build with:* `engine/compositor` on WebGPU with WebGL2 fallback, in a worker on OffscreenCanvas

- [x] F153 Second-monitor preview

**Done when:** all 1 items meet the definition of done in Part 1

### [ ] Step 5.2: Text to speech and voice

*Build with:* Provider interface; open models on device, premium voices on server

- [~] F394 Lip sync to dubbed audio

**Done when:** all 1 items meet the definition of done in Part 1

### [ ] Step 5.3: Video effects

*Build with:* Effect manifest (JSON) + WGSL/GLSL shader; same file drives preview tile and export

- [x] F470 Community effect packs (sandboxed shaders)

**Done when:** all 1 items meet the definition of done in Part 1

### [~] Step 5.4: Enhance and repair

*Build with:* On-device where the phone can; export job or GPU server otherwise

- [~] F516 Old video restore
- [~] F517 Black-and-white colourise

**Done when:** all 2 items meet the definition of done in Part 1

### [ ] Step 5.5: Face and body retouch

*Build with:* Face landmarks and pose (MediaPipe); warps and masks in compositor. Off by default

- [~] F528 Body shape sliders

**Done when:** all 1 items meet the definition of done in Part 1

### [ ] Step 5.6: AI creation and assistants

*Build with:* Assistant emits ordinary editor commands; generation via metered providers

- [~] F550 AI video generation
- [ ] F551 Image to video
- [~] F553 AI music generation
- [~] F554 AI sound effect generation
- [~] F555 AI avatar presenter
- [~] F556 Talking photo
- [~] F557 Style transfer video
- [x] F559 Product photo to ad
- [~] F560 Extend or outpaint frame

**Done when:** all 9 items meet the definition of done in Part 1

### [ ] Step 5.7: Templates and brand

*Build with:* Template = project with replaceable slots

- [~] F567 Creator submissions with moderation

**Done when:** all 1 items meet the definition of done in Part 1

### [ ] Step 5.8: Export and publish

*Build with:* Offline render in a worker, WebCodecs encode, mux; segmented and resumable

- [ ] F580 ProRes via server
- [~] F606 Schedule posts

**Done when:** all 2 items meet the definition of done in Part 1

### [ ] Step 5.9: Cloud and teamwork

*Build with:* Optional backend (Supabase is already wired for accounts)

- [x] F615 Approval status
- [ ] F616 Live co-editing
- [x] F618 Activity history

**Done when:** all 3 items meet the definition of done in Part 1

### [ ] Step 5.10: Phase gate

Re-test the features already in Dawn that this phase touched. Run the scorecard. Test on a low-end Android phone. Re-check CapCut for new features and add them to Part 6.

**Done when:** Scorecard written down; no known broken feature

# Part 3: Where we beat CapCut

"Better" has to be measurable, so each idea comes with a test. "Not in CapCut" below means we found no public sign of it in the research; verify before using it in marketing.

## A. Trust (the cheapest wins)
| ID | Feature | Why it matters | Test |
|---|---|---|---|
| B01 | **Your footage stays on your device** by default | CapCut's content terms drew heavy criticism in June 2025 | Core editing and export work in flight mode |
| B02 | Plain-language terms: we claim no rights to your content | Same | One-page summary, lawyer checked |
| B03 | **No surprise paywall**: Pro is marked before you apply it | Complaints about features locking at export are common in reviews | No export is ever blocked by something added without a visible badge |
| B04 | No forced watermark or end card | Trust | Automated export test |
| B05 | Open project format plus OTIO and FCPXML export | No lock-in | Round trip into another editor |
| B06 | Works on the web with no install, and as an Android app | Reach | Same project opens in both |

## B. Editing power
| ID | Feature | Test |
|---|---|---|
| B10 | **Edit by words** (already built): delete text, video is cut | Extend with filler and retake removal |
| B11 | **Clean room from Studio**: swap the background after recording (already built) | Room swap with no re-shoot |
| B12 | Command palette and fully remappable shortcuts | Every command reachable by typing |
| B13 | Version history with visual compare and branches | Restore any point; compare two side by side |
| B14 | Resumable export (already built) plus export queue | Kill the tab at 50%, resume |
| B15 | One edit, many shapes: 9:16, 16:9, 1:1 kept in sync, each with its own layout overrides | Change a cut once, all variants follow |
| B16 | Safe-area simulator for each platform's buttons and captions | Warning when text is covered |
| B17 | Explainable assistant: every AI action is a list of normal edits you can accept one by one or undo | No opaque result |
| B18 | Record and replay your own actions as macros | Apply a macro to another project |

## C. Quality
| ID | Feature | Test |
|---|---|---|
| B20 | 16-bit float compositing, linear-light blends, dithered output | No banding on gradient test chart |
| B21 | Frame-exact preview equals export (one render graph) | Golden-frame comparison, PSNR at or above 40 dB |
| B22 | Export from originals, never proxies | Automated check |
| B23 | Quality report before export: clipped audio, loudness, black frames, offline media, text outside safe area, upscaled clips | Each problem jumps to its place |
| B24 | Loudness target per platform with true-peak limiting | Within 1 LU of target |
| B25 | Colour-managed pipeline with scopes on phone | Scopes match a reference tool |
| B26 | Studio-grade hair cutout offered as a GPU export job (your Modal service) | Blind test against CapCut on 30 clips |

## D. Built for where you are
| ID | Feature | Test |
|---|---|---|
| B30 | **Low-data mode**: models and packs downloaded only on request, size shown first | First edit needs no model download |
| B31 | Runs on modest Android phones | 1080p, 3 layers, at least 30 fps preview on a 4 GB device |
| B32 | Battery and heat saver that lowers preview quality, never export quality | Device test |
| B33 | Captions for Nigerian English, Pidgin, Yoruba, Hausa, Igbo | Measure word error rate on recorded samples first; fine-tune if poor |
| B34 | Local-currency pricing, if and when you charge | n/a |

B33 and B31 are the ones I would push hardest: a global product tends to treat them as edge cases.

## Scorecard to run each release
| Measure | Target |
|---|---|
| Cold start to usable editor, mid-range Android | under 3 s |
| Tap to visible response | under 100 ms |
| Scrubbing 1080p proxy | at least 30 fps |
| Export 60 s of 1080p30, mid-range phone | under 60 s |
| Audio/video drift over 10 minutes | under 1 frame |
| Crash-free sessions | at least 99.5% |

Run the same clips through CapCut on the same phone and write the numbers side by side. Until then, "better" is a goal, not a claim.

# Part 4: Design system

This extends your **Design Vision v3.1** and `css/tokens.css`. Those values stay; this adds what a full editor needs.

**The line we hold:** we use the layout conventions people already know from mobile editors (preview on top, timeline in the middle, tool row at the bottom). The colours, icons, type, artwork, names, templates and sounds are ours. Do not trace CapCut screens, extract its assets or copy its effect and template names: that invites a takedown or an app-store rejection, and it makes the product look like a knock-off.

## 1. Principles
1. The footage is the brightest thing on screen. Chrome stays neutral charcoal.
2. Gold means brand, the one primary action, and selection. Nothing else.
3. One meaning per colour, and colour never works alone.
4. Every tool is two taps or fewer from a selected clip.
5. Nothing covers the timeline unless asked.
6. Every gesture has a visible button too.
7. Feedback within 100 ms. Anything over 1 s shows progress and Cancel.

## 2. Colour (dark workbench)

### Surfaces and lines
| Token | Value | Use |
|---|---|---|
| `--wb-0` | `#0C0C0D` | Behind preview, app backdrop |
| `--wb-1` | `#141415` | Bars, panels, timeline |
| `--wb-2` | `#1B1B1D` | Cards, inputs, tiles |
| `--wb-3` | `#232326` | Hover, alternate lane |
| `--wb-4` | `#2C2C30` | Pressed, selected surface |
| `--wb-line` | `rgba(255,255,255,.08)` | Hairline |
| `--wb-line-strong` | `rgba(255,255,255,.14)` | Panel edge |
| `--wb-input` | `#6B737C` | Input border |

### Text and signals
| Token | Value | Meaning |
|---|---|---|
| `--tx` | `#F2F0EB` | Primary text and icons |
| `--tx-2` | `#B4B0A8` | Labels |
| `--tx-3` | `#8F8B83` | Hints, ruler |
| `--tx-off` | `#6F737A` | Disabled (always explain on tap) |
| `--key` / `--on-key` | `#D6AD70` / `#17130D` | Brand, primary, selection |
| `--rec` | `#FF6B5E` | Recording (with the word) |
| `--ok` | `#4CC38A` | Saved, ready |
| `--warn` | `#F2A93B` | Warning (triangle + word) |
| `--err` | `#FF8A80` | Error text |
| `--info` | `#6FA8FF` | New, notices |
| `--pro` / `--pro-tx` | `#6B5BE6` / `#A99BFF` | Paid plan only |
| `--ai` | `#5BC8F0` | Small "AI" mark, never a fill |

### Clip colours
| Type | Token | Value |
|---|---|---|
| Video | `--c-video` | `#3A5A8C` |
| Image | `--c-image` | `#3F7A5A` |
| Audio | `--c-audio` | `#2B7A78` |
| Text | `--c-text` | `#8C5A3C` |
| Effect | `--c-effect` | `#8A4673` |
| Sticker | `--c-sticker` | `#8F4A55` |
| Adjustment | `--c-adjust` | `#596273` |

### New editor tokens
| Token | Value | Use |
|---|---|---|
| `--playhead` | `#FFFFFF` | 2 px line, 1 px dark edge each side |
| `--snap` | `#F2F0EB` | 1 px dashed snap guide |
| `--wave` | `rgba(255,255,255,.62)` | Waveform bars |
| `--wave-clip` | `#F2A93B` | Clipped peaks, with triangle |
| `--kf` / `--kf-on` | `#F2F0EB` / `#D6AD70` | Keyframe diamond: outline / filled |
| `--beat` | `#D6AD70` | 4 px beat dot under audio |
| `--range` | `rgba(214,173,112,.16)` | In and out range wash |
| `--guide` | `#D6AD70` | Canvas alignment guide, 1 px |
| `--safe` | `rgba(255,255,255,.35)` | Platform safe-area dashes |
| `--scrim` | `rgba(0,0,0,.6)` | Behind dialogs, under labels on footage |

Scopes (waveform, vectorscope, histogram) draw red `#FF6B5E`, green `#4CC38A`, blue `#6FA8FF` on `#000000`. This is the one place those hues carry their literal colour meaning.

## 3. Type
System sans (or bundled Inter) for the workbench; tabular numbers everywhere.

| Role | Size / line | Weight |
|---|---|---|
| Screen title | 22 / 28 | 600 |
| Panel title | 17 / 24 | 600 |
| Body | 15 / 22 | 500 |
| Button and control | 13 / 16 | 600 |
| Tool label, tile label | 12 / 16 | 500 |
| Ruler tick | 11 / 12 | 500 |
| Timecode | 13 / 16 mono | 500 |

## 4. Spacing, shape, depth
- **Grid:** 4 px. Steps 4, 8, 12, 16, 24, 32, 48, 64.
- **Radius:** 6 (buttons, chips, clips), 10 (cards, inputs), 16 (sheets, dialogs).
- **Targets:** 44 px touch minimum, 48 primary. 32 allowed with a mouse.
- **Depth:** surface step plus hairline. Shadow only for floating things: `0 18px 48px rgba(0,0,0,.45)`.
- **Icons:** 24 px grid, 1.75 px stroke, round caps; filled when active. One original set, about 180 glyphs.

## 5. Layout

### Phone portrait (reference 390 × 844)
| Region | Height | Contents |
|---|---|---|
| Top bar | 48 + safe area | Back 44, project name and save state, help, resolution chip, Export (gold, 32 high visual, 44 target) |
| Preview | flexible, at least 38% | Canvas, centred, 8 px margin |
| Transport | 44 | Timecode left; undo, play (44 round), redo centre; keyframe, full screen right |
| Timeline | 232 | Ruler 22; text and effect lanes 28; overlay 40; main 56; audio 36; lane gap 4; playhead fixed at centre |
| Tool row | 64 + safe area | 64 wide items: 24 icon, 4 gap, 12 label; scrolls sideways |

Tool sheet: rises over the tool row and timeline, 280 to 360 high, at most 42% of the screen. Header 48 (title, reset, done), tabs 40, content with 16 padding. The preview stays visible.

Asset tiles: 4 per row, 8 gap, square preview, 12 px label, download and Pro marks in corners.

### Desktop (1024 and up, reference 1440 × 900)
| Region | Size |
|---|---|
| Top bar | 48 |
| Category rail | 72 wide |
| Library panel | 304 wide (resizable 240 to 480) |
| Preview | flexible |
| Inspector | 320 wide (resizable 280 to 420) |
| Timeline | 340 high (resizable 200 to 60%), track headers 120 wide, toolbar 40 |

Landscape phone: 64 rail on the left, sheet becomes a 320 right panel. Tablet: preview plus one 320 panel.

## 6. Tool map (what appears when)

| Selection | Tool row, in order |
|---|---|
| Nothing | Edit · Audio · Text · Stickers · Overlay · Effects · Filters · Captions · Adjust · Ratio · Background · AI tools |
| Video | Split · Speed · Volume · Animate · Delete · Cutout · Mask · Filters · Adjust · Effects · Transform · Crop · Stabilise · Enhance · Retouch · Replace · Duplicate · Freeze · Reverse · Extract audio |
| Audio | Split · Volume · Fade · Voice · Denoise · Speed · Beats · Mix · Delete · Duplicate |
| Text | Edit · Style · Animate · Read aloud · Track · Split · Duplicate · Delete |
| Sticker | Animate · Track · Replace · Duplicate · Delete |
| Effect or filter | Change · Settings · Apply to · Duplicate · Delete |
| Cut point | Transition · Duration · Apply to all |

### Panel tabs
| Panel | Tabs |
|---|---|
| Text | Keyboard · Fonts · Styles · Effects · Templates · Animate |
| Audio | Music · Sounds · Record · Extract · From files |
| Speed | Normal · Curve · Smooth motion |
| Cutout | Auto · Brush · Object · Chroma |
| Adjust | Basic · HSL · Curves · Wheels · LUT · Scopes |
| Animate | In · Out · Loop · Keyframes |
| Captions | Create · Edit · Style · Translate |
| Export | Video · Audio · GIF · Image |

## 7. Components
The state matrix in Design Vision v3.1 section 6 still applies. Added components:

| Component | Spec |
|---|---|
| Scrub slider | 2 px track, 16 thumb (24 while dragging), value above thumb, double tap resets, centre tick for two-sided values |
| Number field | Drag to change, type to enter, Shift = ×10, Alt = ×0.1 |
| Keyframe button | Diamond; outline, filled when a key is at the playhead |
| Curve editor | 1:1 grid, 12 px handles with 44 hit area, numeric readout |
| Colour wheel | 120 diameter, luminance ring, reset |
| Colour picker | Swatches, brand row, hex, eyedropper |
| Asset tile | Live preview, loading ring, favourite on long press, selected = 2 px gold |
| Clip | Type fill, filmstrip or waveform, label chip, 14 px gold trim handles with 44 hit area |
| Transition chip | 20 × 20 white square on the cut, gold when set |
| Track header | Name, mute, solo, hide, lock |
| Context menu | Right click or long press; shows shortcuts |
| Command palette | Ctrl or Cmd + K; every command searchable |

## 8. Motion and haptics
Press 120 ms. Sheet 200 ms, `cubic-bezier(.2,.8,.2,1)`. Selection ring 120 ms. Never animate over footage. Reduced motion keeps opacity only. Light haptic on snap, medium on split and record.

## 9. Gestures
| Gesture | Where | Result |
|---|---|---|
| Drag | Timeline | Scroll time |
| Pinch | Timeline | Zoom |
| Tap | Clip | Select |
| Long press and drag | Clip | Reorder or move |
| Drag edge | Selected clip | Trim |
| Drag, pinch, twist | Canvas | Move, scale, rotate |
| Double tap | Canvas text | Edit text |
| Two-finger tap | Anywhere in editor | Undo |
| Three-finger tap | Anywhere in editor | Redo |

## 10. Desktop shortcuts to add
Existing ones stay. Add: Ctrl/Cmd+B split, Ctrl/Cmd+K palette, Ctrl/Cmd+G group, Alt+G compound, I and O range, Q and W delete left and right, V select, B blade, N snapping, P magnet, Shift+Z fit, Up and Down previous and next cut.

## 11. Accessibility
WCAG 2.2 AA minimum. Text 4.5:1, controls 3:1. 2 px focus ring. Clips exposed as a list with track, start and length. Meters show numbers. System font scale to 130%.

## 12. Words
Short verbs on buttons (Split, Export). Errors say what happened and what to do next. Every limit is shown before the person commits.

![Layout and colour study](mockup.png)

# Part 5: Architecture

## 1. What you have now
Read from commit `40d1f96`:

| Area | Today | Limit it puts on us |
|---|---|---|
| Model | `js/ed/model.js`, pure and Node-tested; project v2 in use, a v3 store added alongside | Fixed track kinds; properties animate only for x, y, scale, rotation, opacity |
| Render | Canvas 2D compositor in `engine.js`, WebGL only for LUTs | Effects cost CPU; 8-bit; hard to stack effects |
| Decode | A pool of `<video>` elements (4 or 8) | Seeking is not frame exact; caps layer count |
| Export | WebCodecs + mp4-muxer, resumable segments | Frames come from element seeking; audio is decoded whole into memory; output is built in memory, so long 4K can run out |
| Undo | Full project snapshots | Grows with project size; no history list |
| UI | Plain scripts and globals, DOM timeline rebuilt on change | Slows with hundreds of clips |
| Tests | Many unit and end-to-end files | Keep them: they are the safety net for migration |

**Recommendation: evolve, do not rewrite.** Keep the model logic, export resume, transcript cutting, captions, audio chain and tests. Replace the render and media layers underneath them.

## 2. Target shape

```
UI (main thread)     phone shell | desktop shell | panels | timeline canvas
        |  commands                         ^  state changes
CORE (pure JS)       project store | command bus + history | selectors | time maths
        |  render description (per frame)
ENGINE (workers)     demux > decode > frame cache > compositor (WebGPU | WebGL2) > preview
                     audio graph (AudioWorklet)        export (same compositor > encode > mux)
                     AI runtime (ONNX / Whisper)       ingest (probe, proxy, thumbs, peaks)
        |
STORAGE              OPFS: media, proxies, caches    IndexedDB: projects, history, jobs
        |
OPTIONAL CLOUD       accounts | sync | GPU jobs | asset catalogue | review links
```

**Rules**
1. One render path for preview, thumbnails and export.
2. Core has no DOM and no browser media APIs, so it runs in Node tests.
3. Every change is a command. UI, keyboard, assistant and macros use the same ones.
4. Engines sit behind provider interfaces (you already do this for segmentation).
5. Heavy work never runs on the main thread.
6. Every GPU or codec feature has a detected fallback and an honest message.

## 3. Folder layout

```
genesis/editor/
  core/      project/  commands/  timeline/  anim/  time/  migrate/
  engine/    media/    render/    audio/     export/ ai/
  plugins/   effects/  transitions/ filters/ text-templates/   (manifest + shader)
  ui/        shell/    timeline/  panels/    components/  tokens/
  platform/  web/      android/
  tests/     unit/     golden/    e2e/       perf/
```

Use ES modules and JSDoc types checked by `tsc --noEmit`. That keeps your no-build rule while catching type errors. Adding a bundler is **your decision**: it would help load time and code splitting.

## 4. Project schema v4

```js
{
  v: 4, id, name, fps: {num: 30000, den: 1001}, canvas: {w, h, colorSpace: 'srgb'},
  assets: { id: { kind, hash, name, duration, w, h, fps, audio, proxy, words } },
  sequences: { main: { tracks: [ { id, kind, flags: {mute, solo, hide, lock}, items: [] } ] } },
  markers: [], variants: [ { canvas, overrides } ]
}
// item
{ id, type: 'video|image|audio|text|sticker|shape|adjustment|sequence',
  start, duration,               // integer ticks, 240000 per second
  source: { assetId, in, timeMap },
  transform: { x, y, scaleX, scaleY, rotation, anchorX, anchorY, opacity },   // each Animatable
  effects: [ { id, pluginId, version, params, enabled } ],
  masks: [], blend, audio: { gain, pan, fades, chain: [] },
  linkId, groupId }
// Animatable = number | { keys: [ { t, value, ease: [x1,y1,x2,y2] } ] }
```

- Integer ticks stop rounding drift, including 29.97 fps.
- A `sequence` item gives compound clips and multiple timelines.
- `variants` gives one edit in many shapes.
- Migration v2/v3 to v4 is a pure function with fixtures from real projects. Keep the old copy until the new one is saved and re-read.
- `.genp` bundles get a version bump and streamed writing.

## 5. Commands and history
```js
dispatch({ type: 'clip.split', itemId, at })
// -> { patches, inversePatches, label: 'Split clip' }
```
History stores patches, not snapshots. Drags coalesce into one entry. A journal in IndexedDB replays after a crash. The same log later powers macros and live co-editing.

## 6. Media pipeline
1. **Ingest:** copy to OPFS, hash, demux, probe (codec, rotation, colour, variable frame rate).
2. **Derive:** thumbnails, peaks, 720p proxy with short keyframe spacing. All resumable and disposable.
3. **Decode:** WebCodecs `VideoDecoder` per active source, seek to the previous keyframe, decode forward.
4. **Cache:** ring buffer of frames around the playhead, sized from a memory budget; close every `VideoFrame`.
5. **Fallback:** the current `<video>` pool where WebCodecs cannot decode the file.

Demuxer: **mp4box.js** or **Mediabunny** (check licences and pick after a spike). Where the device cannot decode HEVC, say so and offer a server transcode.

## 7. Render engine
- A pure function turns (project, time) into a list of layers; the compositor only draws that list.
- **WebGPU** first, **WebGL2** second, current Canvas 2D as last resort.
- Runs in a worker on `OffscreenCanvas`.
- Per layer: decode, input colour, time map, crop, mask or matte, clip effects, transform, blend. Then track effects, transitions, output colour, dither.
- 16-bit float targets where supported.
- Text: shaped with HarfBuzz (WASM) and drawn from a glyph atlas so preview and export match on every device.

### Plugin format
```json
{ "id": "fx.rgb-split", "version": 1, "type": "effect",
  "name": "RGB split",
  "params": [ { "id": "amount", "type": "float", "min": 0, "max": 1, "default": 0.65, "animatable": true } ],
  "passes": [ { "wgsl": "rgb.wgsl", "glsl": "rgb.glsl" } ],
  "cost": "low", "licence": "own" }
```
The panel, sliders, keyframes and preview tile are generated from this file. Adding effect number 200 needs no editor code.

## 8. Audio engine
Per clip: source, time stretch, gate or neural denoise, EQ, compressor, pan, gain. Then track bus, ducking, master limiter, meters. The same graph definition builds live and offline, as `audio/chain.js` already does. Export renders **in blocks** so memory stays flat.

## 9. Export
- Runs in a worker: compose, `VideoEncoder`, mux, **stream to OPFS** instead of memory.
- Keeps your 2 s segment resume.
- Preflight: codec support, free storage, estimated size and time.
- A phone browser may throttle or stop a hidden tab. The Android shell should run long exports natively or keep them in the foreground; the browser shows "keep this screen open".
- Server export (your Modal service) for heavy models, ProRes, or weak phones. Upload only with clear consent.

## 10. AI runtime
One job interface: `run(task, input, {signal, onProgress})`. The scheduler picks on-device (WebGPU, then WASM) or server, and shows the download size first.

| Task | Candidate | Licence note |
|---|---|---|
| Speech to text | Whisper (in use) | MIT |
| Voice activity | Silero VAD | MIT |
| Denoise | RNNoise (in use), DeepFilterNet | permissive |
| Person matting | your current chain | see `LICENSES.md`; **RVM is GPL-3.0** |
| Object cutout and tracking | EdgeTAM, SAM 2 | Apache-2.0 |
| Slow motion | RIFE | MIT code; check weights |
| Upscale | Real-ESRGAN | BSD-3 |
| Object removal | LaMa | Apache-2.0 |
| Depth (3D zoom) | Depth Anything V2 Small | Apache-2.0; larger sizes are non-commercial |
| Text to speech | Kokoro | Apache-2.0; check each voice |
| Translation | Opus-MT, MADLAD | avoid NLLB (non-commercial) |
| Stem separation | Demucs | check weight and training-data terms |

Apart from rows already in your `LICENSES.md`, these licence notes are from general knowledge. **Verify each before shipping.**

**Assistant:** a language model receives a text summary of the timeline and transcript and returns commands from section 5. The user previews the list, then applies it. It can do nothing the UI cannot.

## 11. UI layer
- Timeline drawn on canvas with only visible items, plus a hidden accessible list.
- Panels generated from schemas.
- Small custom elements or plain modules; no framework needed.
- Tokens in one file; your colour lint keeps running.

## 12. Services (only when needed)
Supabase for accounts (already present), object storage for sync with resumable uploads, a job queue to GPU workers, a signed asset-pack catalogue on a CDN, review pages. Rules: row-level security on every table, signed short-lived URLs, delete really deletes, no model training on user media.

**The export token is public today.** It sits in `js/config.js`, and your deploy guide already calls it only a speed bump behind the daily cap and size limits. Before this becomes a real service, move to per-user sign-in checked on the server, with per-user quotas.

## 13. Testing and budgets
- Unit: core commands, time maths, migrations.
- Golden frames: fixed projects rendered and compared per renderer.
- End to end: your Playwright suite.
- Performance: the scorecard in Part 3, on a real low-end phone.
- Budgets: editor shell under 300 KB compressed before packs and models; no main-thread task over 50 ms; memory under 600 MB on a 4 GB phone.

## 14. Migration order
| Step | Change | Safety |
|---|---|---|
| 1 | Schema v4 + commands behind the current UI | Migration fixtures, feature flag |
| 2 | Compositor in WebGL2/WebGPU beside Canvas 2D | Golden frames must match |
| 3 | WebCodecs decode | `<video>` fallback stays |
| 4 | Export on the new compositor, streamed | Old export behind a flag for one release |
| 5 | New UI shell, phone then desktop | Old page stays until parity |
| 6 | Plugin format; port 14 effects, 14 transitions, 13 filters | Visual diff per item |

# Part 6: Full feature catalogue

**638 features** in 24 areas. In Dawn today: **223 have**, **48 partial**, **367 to build**. Some rows group several related items.

**How to read it.** The list covers CapCut's editor features as found in public sources and general product knowledge (Dec 2026), plus our own additions. CapCut changes often and differs by platform, region and plan, so no list can be proven complete. Status comes from reading the code at commit `40d1f96`, not from testing each feature by hand. Phase numbers match Part 2.

| # | Area | Total | Have | Partial | Build |
|---|---|---|---|---|---|
| 1 | Projects and home | 31 | 16 | 2 | 13 |
| 2 | Import and media bin | 32 | 6 | 2 | 24 |
| 3 | Timeline editing | 71 | 33 | 4 | 34 |
| 4 | Preview and canvas | 29 | 11 | 0 | 18 |
| 5 | Clip transform and compositing | 24 | 12 | 0 | 12 |
| 6 | Masks, keying and cutout | 31 | 10 | 1 | 20 |
| 7 | Speed and time | 22 | 12 | 2 | 8 |
| 8 | Animation and keyframes | 25 | 8 | 3 | 14 |
| 9 | Text and titles | 44 | 16 | 4 | 24 |
| 10 | Captions and transcript | 31 | 10 | 4 | 17 |
| 11 | Audio | 45 | 17 | 8 | 20 |
| 12 | Text to speech and voice | 10 | 0 | 0 | 10 |
| 13 | Filters and colour | 43 | 15 | 0 | 28 |
| 14 | Video effects | 32 | 16 | 1 | 15 |
| 15 | Transitions | 24 | 16 | 0 | 8 |
| 16 | Stickers and graphics | 14 | 1 | 3 | 10 |
| 17 | Enhance and repair | 11 | 0 | 0 | 11 |
| 18 | Face and body retouch | 11 | 0 | 0 | 11 |
| 19 | Tracking | 10 | 1 | 0 | 9 |
| 20 | AI creation and assistants | 20 | 1 | 3 | 16 |
| 21 | Templates and brand | 14 | 2 | 2 | 10 |
| 22 | Export and publish | 34 | 15 | 1 | 18 |
| 23 | Cloud and teamwork | 10 | 0 | 1 | 9 |
| 24 | Settings, help and access | 20 | 5 | 7 | 8 |

## 1. Projects and home

*How it is built:* `services/store.js`, OPFS media store, service worker

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F001 | New project | ✅ Have | 1 |
| F002 | Project grid with thumbnails | ✅ Have | 1 |
| F003 | Rename project | ✅ Have | 1 |
| F004 | Duplicate project | ✅ Have | 1 |
| F005 | Delete project | ✅ Have | 1 |
| F006 | Autosave | ✅ Have | 1 |
| F007 | Save-state indicator | ✅ Have | 1 |
| F008 | Recent projects sorted by edit date | ✅ Have | 1 |
| F009 | Project search | ⬜ Build | 2 |
| F010 | Project folders | ⬜ Build | 2 |
| F011 | Project tags | ⬜ Build | 3 |
| F012 | Bulk select and delete projects | ⬜ Build | 2 |
| F013 | Trash with 30-day restore | ⬜ Build | 1 |
| F014 | Project size and storage used | ⬜ Build | 1 |
| F015 | Storage cleanup assistant | ⬜ Build | 2 |
| F016 | Relink missing media | ⬜ Build | 1 |
| F017 | Version history with auto snapshots | ✅ Have | 1 |
| F018 | Named versions | ✅ Have | 1 |
| F019 | Restore a version | ✅ Have | 1 |
| F020 | Visual version compare | ⬜ Build | 3 |
| F021 | Project bundle export and import (.genp) | ✅ Have | 1 |
| F022 | Crash recovery of edit | 🟡 Partial | 1 |
| F023 | Single-tab lock | 🟡 Partial | 1 |
| F024 | Cloud project sync | ⬜ Build | 4 |
| F025 | Open a Studio recording in Editor | ✅ Have | 1 |
| F026 | Choose canvas at creation | ✅ Have | 1 |
| F027 | Choose frame rate at creation | ⬜ Build | 1 |
| F028 | Project cover picker | ⬜ Build | 2 |
| F029 | Draft templates | ✅ Have | 1 |
| F030 | Import an SRT-only project | ⬜ Build | 3 |
| F031 | Offline use (installable PWA) | ✅ Have | 1 |

## 2. Import and media bin

*How it is built:* Ingest worker: demux, probe, proxy, thumbnails, waveform; OPFS

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F032 | Import video | ✅ Have | 1 |
| F033 | Import photo | ✅ Have | 1 |
| F034 | Import audio | ✅ Have | 1 |
| F035 | Multi-select import | ✅ Have | 1 |
| F036 | Selection order badges and tray | ✅ Have | 1 |
| F037 | Drag and drop from desktop | ⬜ Build | 1 |
| F038 | Paste image from clipboard | ⬜ Build | 2 |
| F039 | Record from camera into project | 🟡 Partial | 1 |
| F040 | Record screen into project | ⬜ Build | 2 |
| F041 | Record screen and camera together | ⬜ Build | 2 |
| F042 | Import from phone by QR code | ⬜ Build | 3 |
| F043 | Import from cloud drives | ⬜ Build | 4 |
| F044 | Import from a link you own | ⬜ Build | 4 |
| F045 | Media bin panel (desktop) | ⬜ Build | 1 |
| F046 | Bin folders | ⬜ Build | 2 |
| F047 | Bin search | ⬜ Build | 2 |
| F048 | Sort by name, date, length | ⬜ Build | 2 |
| F049 | Filter by type | ⬜ Build | 1 |
| F050 | Favourite media | ⬜ Build | 2 |
| F051 | Show which media is used | ⬜ Build | 2 |
| F052 | Source preview with in and out points | ⬜ Build | 2 |
| F053 | Replace media keeping edits | ⬜ Build | 1 |
| F054 | HEVC and HDR phone footage | 🟡 Partial | 1 |
| F055 | Variable-frame-rate handling | ⬜ Build | 0 |
| F056 | Image sequence import | ⬜ Build | 3 |
| F057 | Animated GIF and WebP import | ⬜ Build | 2 |
| F058 | Transparent video import (alpha WebM) | ⬜ Build | 2 |
| F059 | SVG import | ⬜ Build | 3 |
| F060 | PDF or slides as clips | ⬜ Build | 4 |
| F061 | Metadata inspector (codec, fps, colour space) | ⬜ Build | 2 |
| F062 | Background proxy generation | ✅ Have | 1 |
| F063 | Proxy resolution choice | ⬜ Build | 2 |

## 3. Timeline editing

*How it is built:* `core/commands`, `core/timeline` (pure, Node-tested), canvas timeline renderer

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F064 | Multi-track timeline | ✅ Have | 1 |
| F065 | Magnetic main track | ✅ Have | 1 |
| F066 | Main track magnet toggle | ⬜ Build | 1 |
| F067 | Overlay tracks | ✅ Have | 1 |
| F068 | Text tracks | ✅ Have | 1 |
| F069 | Audio tracks | ✅ Have | 1 |
| F070 | Effect tracks | ✅ Have | 1 |
| F071 | Adjustment layer track | ⬜ Build | 2 |
| F072 | Split at playhead | ✅ Have | 1 |
| F073 | Split all tracks | ⬜ Build | 1 |
| F074 | Blade tool mode | ⬜ Build | 2 |
| F075 | Trim by handles | ✅ Have | 1 |
| F076 | Ripple trim | 🟡 Partial | 2 |
| F077 | Roll edit | ⬜ Build | 2 |
| F078 | Slip edit | ⬜ Build | 2 |
| F079 | Slide edit | ⬜ Build | 2 |
| F080 | Delete | ✅ Have | 1 |
| F081 | Ripple delete on any track | ⬜ Build | 1 |
| F082 | Delete left of playhead | ✅ Have | 1 |
| F083 | Delete right of playhead | ✅ Have | 1 |
| F084 | Duplicate | ✅ Have | 1 |
| F085 | Copy and paste | ✅ Have | 1 |
| F086 | Paste attributes only | ⬜ Build | 2 |
| F087 | Cut to clipboard | ⬜ Build | 1 |
| F088 | Drag to reorder | ✅ Have | 1 |
| F089 | Move between tracks | ✅ Have | 1 |
| F090 | Reorder tracks | ⬜ Build | 2 |
| F091 | Rename tracks | ⬜ Build | 2 |
| F092 | Track colour | ⬜ Build | 3 |
| F093 | Track height control | ⬜ Build | 2 |
| F094 | Mute track | ⬜ Build | 1 |
| F095 | Solo track | ⬜ Build | 1 |
| F096 | Hide track | ✅ Have | 1 |
| F097 | Lock track | ✅ Have | 1 |
| F098 | Multi-select | ✅ Have | 1 |
| F099 | Marquee select (desktop) | ⬜ Build | 1 |
| F100 | Select all earlier or later | ✅ Have | 1 |
| F101 | Group and ungroup | ⬜ Build | 1 |
| F102 | Link and unlink video with audio | ⬜ Build | 1 |
| F103 | Compound clips | ⬜ Build | 2 |
| F104 | Open and edit inside a compound | ⬜ Build | 2 |
| F105 | Multiple timelines in one project | ⬜ Build | 3 |
| F106 | Copy between projects | ⬜ Build | 2 |
| F107 | Undo and redo | ✅ Have | 1 |
| F108 | Visible undo history list | ⬜ Build | 2 |
| F109 | Snapping | ✅ Have | 1 |
| F110 | Snap guides with haptics | ✅ Have | 1 |
| F111 | Snap toggle | ✅ Have | 1 |
| F112 | Timeline pinch zoom | ✅ Have | 1 |
| F113 | Ctrl-scroll zoom | ✅ Have | 1 |
| F114 | Zoom buttons | ✅ Have | 1 |
| F115 | Zoom to fit | ✅ Have | 1 |
| F116 | Frame stepping | ✅ Have | 1 |
| F117 | J K L shuttle | 🟡 Partial | 1 |
| F118 | Set in and out range | ⬜ Build | 1 |
| F119 | Loop playback of range | ⬜ Build | 2 |
| F120 | Jump to previous or next cut | ⬜ Build | 1 |
| F121 | Timeline skimming preview (desktop) | ⬜ Build | 2 |
| F122 | Markers | ✅ Have | 1 |
| F123 | Marker colours and notes | ⬜ Build | 2 |
| F124 | Marker list | ⬜ Build | 2 |
| F125 | Disable a clip | ⬜ Build | 1 |
| F126 | Replace clip | ⬜ Build | 1 |
| F127 | Clip labels and colour | 🟡 Partial | 2 |
| F128 | Thumbnails on clips | ✅ Have | 1 |
| F129 | Waveforms on clips | ✅ Have | 1 |
| F130 | Keyframe marks on clips | ✅ Have | 1 |
| F131 | Fixed-centre playhead (phone) | ✅ Have | 1 |
| F132 | Free playhead (desktop) | ⬜ Build | 1 |
| F133 | Fractional-frame-accurate timecode | 🟡 Partial | 0 |
| F134 | Gap clips and close gaps | ⬜ Build | 2 |

## 4. Preview and canvas

*How it is built:* `engine/compositor` on WebGPU with WebGL2 fallback, in a worker on OffscreenCanvas

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F135 | Play and pause | ✅ Have | 1 |
| F136 | Full-screen preview | ✅ Have | 1 |
| F137 | Drag to move layer | ✅ Have | 1 |
| F138 | Pinch to scale | ✅ Have | 1 |
| F139 | Twist to rotate | ✅ Have | 1 |
| F140 | Corner handle | ✅ Have | 1 |
| F141 | Centre and edge alignment guides | ⬜ Build | 1 |
| F142 | Rotation snap at 0 and 90 | ⬜ Build | 1 |
| F143 | Safe-area overlays per platform | ⬜ Build | 2 |
| F144 | Grid and thirds overlay | ⬜ Build | 2 |
| F145 | Preview zoom and pan | ⬜ Build | 2 |
| F146 | Preview quality (full, half, quarter) | ⬜ Build | 1 |
| F147 | Dropped-frame indicator | ⬜ Build | 1 |
| F148 | Select layer by tapping canvas | ✅ Have | 1 |
| F149 | Edit text directly on canvas | ⬜ Build | 1 |
| F150 | Layer order front and back | ⬜ Build | 1 |
| F151 | Align to canvas buttons | ⬜ Build | 2 |
| F152 | Compare before and after | ⬜ Build | 1 |
| F153 | Second-monitor preview | ✅ Have | 5 |
| F154 | Aspect ratios 9:16, 16:9, 1:1, 4:5, 3:4, 4:3, 21:9 | ✅ Have | 1 |
| F155 | 2:1 and 5.8-inch ratios | ⬜ Build | 2 |
| F156 | Custom canvas size | ⬜ Build | 2 |
| F157 | Background solid colour | ✅ Have | 1 |
| F158 | Background blur | ✅ Have | 1 |
| F159 | Background blur amount | ⬜ Build | 1 |
| F160 | Background image | ⬜ Build | 1 |
| F161 | Background gradient | ⬜ Build | 2 |
| F162 | Background video | ⬜ Build | 3 |
| F163 | Apply background to all clips | ✅ Have | 1 |

## 5. Clip transform and compositing

*How it is built:* Compositor layer node; values are animatable properties

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F164 | Position | ✅ Have | 1 |
| F165 | Scale | ✅ Have | 1 |
| F166 | Separate width and height scale | ⬜ Build | 2 |
| F167 | Rotation | ✅ Have | 1 |
| F168 | Opacity | ✅ Have | 1 |
| F169 | Flip horizontal | ✅ Have | 1 |
| F170 | Flip vertical | ✅ Have | 1 |
| F171 | Rotate 90 degrees | ✅ Have | 1 |
| F172 | Anchor point | ⬜ Build | 2 |
| F173 | Crop sliders | ✅ Have | 1 |
| F174 | Crop by ratio | ✅ Have | 1 |
| F175 | Crop handles on canvas | ⬜ Build | 1 |
| F176 | Fit or fill | ✅ Have | 1 |
| F177 | 3D tilt and perspective | ⬜ Build | 3 |
| F178 | Corner pin | ⬜ Build | 3 |
| F179 | Blend modes: normal, screen, multiply, overlay, lighten, darken, soft light, difference | ✅ Have | 1 |
| F180 | More blend modes: colour dodge, colour burn, hard light, linear add | ⬜ Build | 2 |
| F181 | Picture-in-picture | ✅ Have | 1 |
| F182 | Split-screen layouts | ⬜ Build | 2 |
| F183 | Collage grids | ⬜ Build | 2 |
| F184 | Borders and rounded corners | ⬜ Build | 1 |
| F185 | Drop shadow | ⬜ Build | 2 |
| F186 | Outline or glow on cutout subject | ⬜ Build | 2 |
| F187 | Motion blur on animated layers | ⬜ Build | 3 |

## 6. Masks, keying and cutout

*How it is built:* Matting providers (on device first), mask textures in compositor

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F188 | Mask: rounded rectangle | ✅ Have | 1 |
| F189 | Mask: circle | ✅ Have | 1 |
| F190 | Mask: heart | ✅ Have | 1 |
| F191 | Mask: star | ✅ Have | 1 |
| F192 | Mask: diamond | ✅ Have | 1 |
| F193 | Mask: linear | ⬜ Build | 1 |
| F194 | Mask: mirror band | ⬜ Build | 1 |
| F195 | Mask: text shape | ⬜ Build | 2 |
| F196 | Freeform pen mask | ⬜ Build | 2 |
| F197 | Brush mask | ⬜ Build | 2 |
| F198 | Mask position, size, rotation | 🟡 Partial | 1 |
| F199 | Mask feather | ✅ Have | 1 |
| F200 | Mask invert | ⬜ Build | 1 |
| F201 | Mask keyframes | ⬜ Build | 2 |
| F202 | Mask tracking | ⬜ Build | 3 |
| F203 | Multiple masks per clip | ⬜ Build | 3 |
| F204 | Chroma key colour | ✅ Have | 1 |
| F205 | Chroma eyedropper | ⬜ Build | 1 |
| F206 | Chroma tolerance, softness, spill | ✅ Have | 1 |
| F207 | Luma key | ⬜ Build | 2 |
| F208 | Garbage matte | ⬜ Build | 3 |
| F209 | AI person cutout | ✅ Have | 1 |
| F210 | Export-quality re-matting | ✅ Have | 1 |
| F211 | Cutout edge refine brush | ⬜ Build | 2 |
| F212 | Object cutout (tap anything) | ⬜ Build | 3 |
| F213 | Custom cutout by brush strokes | ⬜ Build | 3 |
| F214 | Sky replacement | ⬜ Build | 3 |
| F215 | Cutout outline styles | ⬜ Build | 2 |
| F216 | Text behind person | ⬜ Build | 2 |
| F217 | Remove object and fill | ⬜ Build | 4 |
| F218 | Remove logo or blemish area you own | ⬜ Build | 4 |

## 7. Speed and time

*How it is built:* Time-remap function in `core/time`; optical flow model for interpolation

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F219 | Constant speed 0.1x to 4x | ✅ Have | 1 |
| F220 | Speed up to 100x | ⬜ Build | 1 |
| F221 | Set duration directly | ⬜ Build | 1 |
| F222 | Keep or change pitch | 🟡 Partial | 1 |
| F223 | Curve: Montage | ✅ Have | 1 |
| F224 | Curve: Hero | ✅ Have | 1 |
| F225 | Curve: Bullet | ✅ Have | 1 |
| F226 | Curve: Flash in | ✅ Have | 1 |
| F227 | Curve: Flash out | ✅ Have | 1 |
| F228 | Curve: Jump cut | ✅ Have | 1 |
| F229 | Custom curve points | ✅ Have | 1 |
| F230 | Add and delete curve points | ✅ Have | 1 |
| F231 | Frame blending | ⬜ Build | 2 |
| F232 | Optical-flow smooth slow motion | ⬜ Build | 3 |
| F233 | Reverse video | ✅ Have | 1 |
| F234 | Reverse audio | ✅ Have | 1 |
| F235 | Freeze frame | ✅ Have | 1 |
| F236 | Freeze duration control | 🟡 Partial | 1 |
| F237 | Time remap keyframes | ⬜ Build | 2 |
| F238 | Boomerang | ⬜ Build | 2 |
| F239 | Loop clip N times | ⬜ Build | 2 |
| F240 | Stutter and repeat | ⬜ Build | 3 |

## 8. Animation and keyframes

*How it is built:* Every numeric property is `Animatable`; one evaluator shared by preview and export

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F241 | Keyframe position, scale, rotation, opacity | ✅ Have | 1 |
| F242 | Keyframe colour adjustments | ⬜ Build | 2 |
| F243 | Keyframe effect parameters | ⬜ Build | 2 |
| F244 | Keyframe volume | ⬜ Build | 1 |
| F245 | Keyframe mask | ⬜ Build | 2 |
| F246 | Keyframe filter strength | ⬜ Build | 2 |
| F247 | Keyframe text style | ⬜ Build | 2 |
| F248 | Easing presets | ✅ Have | 1 |
| F249 | Bezier graph editor | ⬜ Build | 2 |
| F250 | Copy and paste keyframes | ⬜ Build | 2 |
| F251 | Move keyframes on timeline | ⬜ Build | 1 |
| F252 | Previous and next keyframe buttons | ⬜ Build | 1 |
| F253 | In animations | 🟡 Partial | 1 |
| F254 | Out animations | 🟡 Partial | 1 |
| F255 | Combo animations | ⬜ Build | 1 |
| F256 | Loop animations for video and stickers | ⬜ Build | 2 |
| F257 | Zoom in and out presets | ✅ Have | 1 |
| F258 | Pan presets | ✅ Have | 1 |
| F259 | Drift | ✅ Have | 1 |
| F260 | Spin | ✅ Have | 1 |
| F261 | Pop | ✅ Have | 1 |
| F262 | Fade in | ✅ Have | 1 |
| F263 | Photo Ken Burns auto motion | 🟡 Partial | 1 |
| F264 | 3D zoom (depth parallax from a photo) | ⬜ Build | 3 |
| F265 | Path animation drawn on canvas | ⬜ Build | 3 |

## 9. Text and titles

*How it is built:* Text layout engine on HarfBuzz-shaped glyphs to SDF atlas; bundled open-licence fonts

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F266 | Add text | ✅ Have | 1 |
| F267 | Multi-line text | 🟡 Partial | 1 |
| F268 | Text box width and wrapping | ⬜ Build | 1 |
| F269 | Font choice (6 system stacks today) | ✅ Have | 1 |
| F270 | 100+ bundled open-licence fonts | ⬜ Build | 1 |
| F271 | Import your own font | ⬜ Build | 2 |
| F272 | Font search and favourites | ⬜ Build | 2 |
| F273 | Size | ✅ Have | 1 |
| F274 | Fill colour | ✅ Have | 1 |
| F275 | Full colour picker with hex | ⬜ Build | 1 |
| F276 | Eyedropper | ⬜ Build | 2 |
| F277 | Gradient fill | ⬜ Build | 2 |
| F278 | Image or video fill inside text | ⬜ Build | 3 |
| F279 | Bold and italic | ✅ Have | 1 |
| F280 | Underline | ⬜ Build | 1 |
| F281 | Alignment | 🟡 Partial | 1 |
| F282 | Letter spacing | 🟡 Partial | 1 |
| F283 | Line spacing | ⬜ Build | 1 |
| F284 | Text case | ⬜ Build | 1 |
| F285 | Outline | ✅ Have | 1 |
| F286 | Multiple outlines | ⬜ Build | 2 |
| F287 | Background box | ✅ Have | 1 |
| F288 | Box corner radius and padding | ⬜ Build | 1 |
| F289 | Shadow | ⬜ Build | 1 |
| F290 | Glow | ✅ Have | 1 |
| F291 | Curved text | ⬜ Build | 2 |
| F292 | Vertical text | ⬜ Build | 3 |
| F293 | Bubble and callout shapes | ⬜ Build | 2 |
| F294 | Per-word and per-letter styling | ⬜ Build | 2 |
| F295 | Right-to-left and complex scripts | 🟡 Partial | 1 |
| F296 | Emoji inside text | ✅ Have | 1 |
| F297 | Style presets | ✅ Have | 1 |
| F298 | Motion text templates | ✅ Have | 1 |
| F299 | 500+ template pack | ⬜ Build | 3 |
| F300 | Save my text style | ⬜ Build | 1 |
| F301 | Apply style to all text | ⬜ Build | 1 |
| F302 | Enter animations | ✅ Have | 1 |
| F303 | Exit animations | ✅ Have | 1 |
| F304 | Loop animations | ✅ Have | 1 |
| F305 | Animation speed | ✅ Have | 1 |
| F306 | Lower thirds | ✅ Have | 1 |
| F307 | Countdown, scoreboard, ticker graphics | ⬜ Build | 2 |
| F308 | Word art 3D | ⬜ Build | 4 |
| F309 | Text tracking to a subject | ⬜ Build | 3 |

## 10. Captions and transcript

*How it is built:* Whisper in a worker (WebGPU); server option for long files

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F310 | On-device auto captions | ✅ Have | 1 |
| F311 | Choose caption language | 🟡 Partial | 1 |
| F312 | Auto-detect language | 🟡 Partial | 1 |
| F313 | Word timestamps | ✅ Have | 1 |
| F314 | Caption styles | ✅ Have | 1 |
| F315 | Word-by-word highlight | ✅ Have | 1 |
| F316 | Keyword highlight auto | ⬜ Build | 2 |
| F317 | Karaoke colour sweep | ⬜ Build | 2 |
| F318 | Edit caption text | ✅ Have | 1 |
| F319 | Split and merge captions | ⬜ Build | 1 |
| F320 | Caption list editor | 🟡 Partial | 1 |
| F321 | Find and replace | ⬜ Build | 1 |
| F322 | Restyle all | ✅ Have | 1 |
| F323 | Position all | 🟡 Partial | 1 |
| F324 | Import SRT | ✅ Have | 1 |
| F325 | Export SRT | ✅ Have | 1 |
| F326 | Export VTT | ⬜ Build | 1 |
| F327 | Export ASS with styling | ⬜ Build | 3 |
| F328 | Bilingual captions | ⬜ Build | 2 |
| F329 | Translate captions | ⬜ Build | 3 |
| F330 | Auto emoji | ⬜ Build | 3 |
| F331 | Filler-word detection | ⬜ Build | 2 |
| F332 | Delete words to cut video | ✅ Have | 1 |
| F333 | Remove all filler words | ⬜ Build | 2 |
| F334 | Remove repeated takes | ⬜ Build | 3 |
| F335 | Silence removal | ✅ Have | 1 |
| F336 | Silence threshold and padding controls | ⬜ Build | 1 |
| F337 | Speaker labels | ⬜ Build | 3 |
| F338 | Profanity bleep | ⬜ Build | 3 |
| F339 | Lyrics captions for your own audio | ⬜ Build | 3 |
| F340 | Script-guided caption correction | ⬜ Build | 3 |

## 11. Audio

*How it is built:* AudioWorklet graph shared by preview and offline render (`audio/chain.js`)

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F341 | Clip volume to 200% | ✅ Have | 1 |
| F342 | Master volume | 🟡 Partial | 1 |
| F343 | Fade in and out | ✅ Have | 1 |
| F344 | Fade curve shapes | ⬜ Build | 2 |
| F345 | Mute clip | 🟡 Partial | 1 |
| F346 | Extract audio from video | ✅ Have | 1 |
| F347 | Detach and re-attach audio | 🟡 Partial | 1 |
| F348 | Voiceover recording | ✅ Have | 1 |
| F349 | Count-in and monitoring | ⬜ Build | 2 |
| F350 | Built-in sound effects | ✅ Have | 1 |
| F351 | Licensed sound effects library | ⬜ Build | 2 |
| F352 | Licensed music library | ⬜ Build | 2 |
| F353 | Music search by mood and length | ⬜ Build | 3 |
| F354 | Favourite sounds | ⬜ Build | 2 |
| F355 | Import your own music | ✅ Have | 1 |
| F356 | Beat detection | ✅ Have | 1 |
| F357 | Cut to beat | ✅ Have | 1 |
| F358 | Manual beat markers | 🟡 Partial | 1 |
| F359 | Auto montage to music | ⬜ Build | 3 |
| F360 | Fit music to video length | ⬜ Build | 3 |
| F361 | Auto ducking | ✅ Have | 1 |
| F362 | 3-band EQ | ✅ Have | 1 |
| F363 | 10-band EQ | ⬜ Build | 2 |
| F364 | Low cut | ✅ Have | 1 |
| F365 | Compressor | 🟡 Partial | 1 |
| F366 | Limiter | ✅ Have | 1 |
| F367 | De-esser | ⬜ Build | 2 |
| F368 | Reverb | ⬜ Build | 2 |
| F369 | Stereo pan | ⬜ Build | 2 |
| F370 | Noise gate | ✅ Have | 1 |
| F371 | Neural noise reduction in Editor | 🟡 Partial | 1 |
| F372 | Echo and room-reverb removal | ⬜ Build | 3 |
| F373 | Voice enhance | 🟡 Partial | 2 |
| F374 | Loudness normalise | ✅ Have | 1 |
| F375 | LUFS target choice | 🟡 Partial | 1 |
| F376 | Level meters | ✅ Have | 1 |
| F377 | Voice effects: telephone, megaphone, robot, echo, cave | ✅ Have | 1 |
| F378 | 30+ voice effects | ⬜ Build | 2 |
| F379 | Pitch shift | ⬜ Build | 2 |
| F380 | AI voice conversion (consented voices) | ⬜ Build | 4 |
| F381 | Vocal isolation | ⬜ Build | 3 |
| F382 | Remove vocals (karaoke) | ⬜ Build | 3 |
| F383 | Stem split | ⬜ Build | 4 |
| F384 | Multitrack mixer view | ✅ Have | 1 |
| F385 | Copyright and licence check for bundled audio | ⬜ Build | 2 |

## 12. Text to speech and voice

*How it is built:* Provider interface; open models on device, premium voices on server

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F386 | Text to speech | ⬜ Build | 3 |
| F387 | Multiple languages | ⬜ Build | 3 |
| F388 | Voice list with preview | ⬜ Build | 3 |
| F389 | Speed and pitch of voice | ⬜ Build | 3 |
| F390 | Emotion styles | ⬜ Build | 4 |
| F391 | Turn all captions into speech | ⬜ Build | 3 |
| F392 | Clone your own voice with recorded consent | ⬜ Build | 4 |
| F393 | Dubbing into another language | ⬜ Build | 4 |
| F394 | Lip sync to dubbed audio | 🟡 Partial | 5 |
| F395 | Speech-to-speech voice change | ⬜ Build | 4 |

## 13. Filters and colour

*How it is built:* 16-bit float colour pipeline; 3D LUT and grade shaders

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F396 | Filter looks (13 today) | ✅ Have | 1 |
| F397 | 100+ look pack | ⬜ Build | 2 |
| F398 | Filter strength | ✅ Have | 1 |
| F399 | Filter favourites | ⬜ Build | 2 |
| F400 | Built-in LUTs | ✅ Have | 1 |
| F401 | Import .cube LUT | ✅ Have | 1 |
| F402 | Export grade as .cube | ⬜ Build | 3 |
| F403 | Brightness | ✅ Have | 1 |
| F404 | Contrast | ✅ Have | 1 |
| F405 | Saturation | ✅ Have | 1 |
| F406 | Hue | ✅ Have | 1 |
| F407 | Exposure | ✅ Have | 1 |
| F408 | Temperature | ✅ Have | 1 |
| F409 | Tint | ✅ Have | 1 |
| F410 | Fade | ✅ Have | 1 |
| F411 | Vignette | ✅ Have | 1 |
| F412 | Grain | ✅ Have | 1 |
| F413 | Blur | ✅ Have | 1 |
| F414 | Highlights | ⬜ Build | 1 |
| F415 | Shadows | ⬜ Build | 1 |
| F416 | Whites | ⬜ Build | 1 |
| F417 | Blacks | ⬜ Build | 1 |
| F418 | Sharpen | ⬜ Build | 1 |
| F419 | Clarity | ⬜ Build | 2 |
| F420 | Vibrance | ⬜ Build | 1 |
| F421 | Dehaze | ⬜ Build | 2 |
| F422 | HSL per colour (8 bands) | ⬜ Build | 2 |
| F423 | RGB curves | ⬜ Build | 2 |
| F424 | Colour wheels (lift, gamma, gain, offset) | ⬜ Build | 2 |
| F425 | Qualifier secondaries | ⬜ Build | 3 |
| F426 | Windows with tracking | ⬜ Build | 3 |
| F427 | Waveform scope | ⬜ Build | 2 |
| F428 | Vectorscope | ⬜ Build | 2 |
| F429 | Histogram | ⬜ Build | 2 |
| F430 | Parade scope | ⬜ Build | 3 |
| F431 | Auto colour correct | ⬜ Build | 2 |
| F432 | Match colour between clips | ⬜ Build | 3 |
| F433 | Skin tone protect | ⬜ Build | 3 |
| F434 | Copy grade to all clips | ⬜ Build | 1 |
| F435 | Adjustment layers | ⬜ Build | 2 |
| F436 | Log footage input transforms | ⬜ Build | 3 |
| F437 | HDR (HLG, PQ) pipeline | ⬜ Build | 4 |
| F438 | Wide-gamut P3 preview and export | ⬜ Build | 4 |

## 14. Video effects

*How it is built:* Effect manifest (JSON) + WGSL/GLSL shader; same file drives preview tile and export

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F439 | Zigzag | ✅ Have | 1 |
| F440 | Wave | ✅ Have | 1 |
| F441 | Glitch | ✅ Have | 1 |
| F442 | RGB split | ✅ Have | 1 |
| F443 | Shake | ✅ Have | 1 |
| F444 | Beat pulse | ✅ Have | 1 |
| F445 | VHS | ✅ Have | 1 |
| F446 | Glow | ✅ Have | 1 |
| F447 | Ghost trail | ✅ Have | 1 |
| F448 | Mirror | ✅ Have | 1 |
| F449 | Pixelate | ✅ Have | 1 |
| F450 | Soft blur | ✅ Have | 1 |
| F451 | Strobe | ✅ Have | 1 |
| F452 | Cinema bars | ✅ Have | 1 |
| F453 | Effect intensity | ✅ Have | 1 |
| F454 | Per-effect parameters | ⬜ Build | 1 |
| F455 | Stack several effects | 🟡 Partial | 1 |
| F456 | Reorder effect stack | ⬜ Build | 2 |
| F457 | Apply effect to one layer only | ⬜ Build | 1 |
| F458 | Live preview tiles | ✅ Have | 1 |
| F459 | Blur family: gaussian, radial, zoom, motion, tilt-shift | ⬜ Build | 2 |
| F460 | Lens family: fisheye, chromatic aberration, anamorphic flare | ⬜ Build | 2 |
| F461 | Light family: leaks, sweeps, rays, bokeh | ⬜ Build | 2 |
| F462 | Retro family: CRT, film burn, dust, super 8 | ⬜ Build | 2 |
| F463 | Weather family: rain, snow, fog, sparks | ⬜ Build | 3 |
| F464 | Distort family: ripple, swirl, bulge, kaleidoscope | ⬜ Build | 2 |
| F465 | Comic, sketch, halftone, posterise | ⬜ Build | 3 |
| F466 | Neon edges and subject echo | ⬜ Build | 3 |
| F467 | Body effects (follow pose) | ⬜ Build | 3 |
| F468 | Face effects and lenses | ⬜ Build | 4 |
| F469 | Photo effects: 3D depth motion | ⬜ Build | 3 |
| F470 | Community effect packs (sandboxed shaders) | ✅ Have | 5 |

## 15. Transitions

*How it is built:* Two-input shader nodes in the same manifest format

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F471 | Dissolve | ✅ Have | 1 |
| F472 | Dip to black | ✅ Have | 1 |
| F473 | Flash | ✅ Have | 1 |
| F474 | Slide left | ✅ Have | 1 |
| F475 | Slide right | ✅ Have | 1 |
| F476 | Slide up | ✅ Have | 1 |
| F477 | Slide down | ⬜ Build | 1 |
| F478 | Zoom in | ✅ Have | 1 |
| F479 | Zoom out | ✅ Have | 1 |
| F480 | Spin | ✅ Have | 1 |
| F481 | Wipe | ✅ Have | 1 |
| F482 | Zigzag wipe | ✅ Have | 1 |
| F483 | Circle | ✅ Have | 1 |
| F484 | Glitch | ✅ Have | 1 |
| F485 | Blur | ✅ Have | 1 |
| F486 | Duration control | ✅ Have | 1 |
| F487 | Apply to all cuts | ✅ Have | 1 |
| F488 | Easing control | ⬜ Build | 2 |
| F489 | Direction control | ⬜ Build | 2 |
| F490 | Transition with sound | ⬜ Build | 2 |
| F491 | Morph cut for talking heads | ⬜ Build | 4 |
| F492 | 100+ transition pack | ⬜ Build | 3 |
| F493 | Overlay-track transitions | ⬜ Build | 2 |
| F494 | Favourite transitions | ⬜ Build | 2 |

## 16. Stickers and graphics

*How it is built:* Vector (Lottie) and image layers

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F495 | Emoji stickers | ✅ Have | 1 |
| F496 | Animated sticker library | ⬜ Build | 2 |
| F497 | Sticker search | ⬜ Build | 2 |
| F498 | Import your own PNG or GIF sticker | ⬜ Build | 1 |
| F499 | Shapes: rectangle, circle, line, arrow, star | ⬜ Build | 1 |
| F500 | Drawing and doodle tool | ⬜ Build | 2 |
| F501 | Lottie import | ⬜ Build | 2 |
| F502 | GIF search from a licensed provider | ⬜ Build | 3 |
| F503 | Sticker tracking to a subject | ⬜ Build | 3 |
| F504 | QR code sticker | 🟡 Partial | 2 |
| F505 | Progress bar and timer graphics | ⬜ Build | 2 |
| F506 | Social handle and subscribe cards | 🟡 Partial | 2 |
| F507 | Charts and data graphics | ⬜ Build | 4 |
| F508 | Watermark you choose | 🟡 Partial | 1 |

## 17. Enhance and repair

*How it is built:* On-device where the phone can; export job or GPU server otherwise

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F509 | Stabilise | ⬜ Build | 3 |
| F510 | Reduce image noise | ⬜ Build | 3 |
| F511 | Remove flicker | ⬜ Build | 3 |
| F512 | Deblur | ⬜ Build | 4 |
| F513 | Upscale 2x and 4x | ⬜ Build | 4 |
| F514 | Frame-rate boost | ⬜ Build | 3 |
| F515 | Low-light lift | ⬜ Build | 3 |
| F516 | Old video restore | 🟡 Partial | 5 |
| F517 | Black-and-white colourise | 🟡 Partial | 5 |
| F518 | Lens distortion and rolling-shutter correction | ⬜ Build | 4 |
| F519 | Red-eye and dust spot fix | ⬜ Build | 4 |

## 18. Face and body retouch

*How it is built:* Face landmarks and pose (MediaPipe); warps and masks in compositor. Off by default

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F520 | Skin smoothing | ⬜ Build | 3 |
| F521 | Even skin tone | ⬜ Build | 3 |
| F522 | Teeth and eye brighten | ⬜ Build | 3 |
| F523 | Under-eye softening | ⬜ Build | 3 |
| F524 | Face shape sliders | ⬜ Build | 4 |
| F525 | Eye, nose, mouth sliders | ⬜ Build | 4 |
| F526 | Makeup: lips, blush, brows | ⬜ Build | 4 |
| F527 | Hair colour | ⬜ Build | 4 |
| F528 | Body shape sliders | 🟡 Partial | 5 |
| F529 | Retouch one chosen person | ⬜ Build | 4 |
| F530 | Retouch disclosure label option | ⬜ Build | 3 |

## 19. Tracking

*How it is built:* Point, box and segmentation trackers writing keyframes the user can edit

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F531 | Auto reframe | ✅ Have | 1 |
| F532 | Reframe subject choice and smoothing | ⬜ Build | 2 |
| F533 | Track object | ⬜ Build | 3 |
| F534 | Attach text to track | ⬜ Build | 3 |
| F535 | Attach sticker to track | ⬜ Build | 3 |
| F536 | Attach mask or blur to track | ⬜ Build | 3 |
| F537 | Face auto-blur for privacy | ⬜ Build | 3 |
| F538 | Number-plate blur | ⬜ Build | 4 |
| F539 | Camera tracking (pin to scene) | ⬜ Build | 4 |
| F540 | Manual track correction | ⬜ Build | 3 |

## 20. AI creation and assistants

*How it is built:* Assistant emits ordinary editor commands; generation via metered providers

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F541 | Highlight finder | ✅ Have | 1 |
| F542 | Long video to several shorts | ⬜ Build | 3 |
| F543 | Scene-change detection | ⬜ Build | 2 |
| F544 | Auto rough cut from raw takes | ⬜ Build | 3 |
| F545 | Script to video with stock | ⬜ Build | 4 |
| F546 | Prompt-based editing assistant | ⬜ Build | 4 |
| F547 | Title, description and hashtag writer | ⬜ Build | 3 |
| F548 | Script writer and teleprompter link | 🟡 Partial | 2 |
| F549 | AI image generation | 🟡 Partial | 4 |
| F550 | AI video generation | 🟡 Partial | 5 |
| F551 | Image to video | ⬜ Build | 5 |
| F552 | AI background generation | 🟡 Partial | 3 |
| F553 | AI music generation | 🟡 Partial | 5 |
| F554 | AI sound effect generation | 🟡 Partial | 5 |
| F555 | AI avatar presenter | 🟡 Partial | 5 |
| F556 | Talking photo | 🟡 Partial | 5 |
| F557 | Style transfer video | 🟡 Partial | 5 |
| F558 | AI thumbnail maker | ⬜ Build | 3 |
| F559 | Product photo to ad | ✅ Have | 5 |
| F560 | Extend or outpaint frame | 🟡 Partial | 5 |

## 21. Templates and brand

*How it is built:* Template = project with replaceable slots

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F561 | Save project as template | ✅ Have | 1 |
| F562 | Apply template to new media | ✅ Have | 1 |
| F563 | Template slots UI | 🟡 Partial | 2 |
| F564 | Lock parts of a template | ⬜ Build | 3 |
| F565 | Template gallery | ⬜ Build | 3 |
| F566 | Search and categories | ⬜ Build | 3 |
| F567 | Creator submissions with moderation | 🟡 Partial | 5 |
| F568 | Share template by link | ⬜ Build | 4 |
| F569 | Brand kit logo and colour | 🟡 Partial | 2 |
| F570 | Brand fonts | ⬜ Build | 2 |
| F571 | Brand intro and outro | ⬜ Build | 2 |
| F572 | Brand caption style | ⬜ Build | 2 |
| F573 | Multiple brands | ⬜ Build | 4 |
| F574 | Photo templates (collage, poster) | ⬜ Build | 4 |

## 22. Export and publish

*How it is built:* Offline render in a worker, WebCodecs encode, mux; segmented and resumable

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F575 | MP4 H.264 | ✅ Have | 1 |
| F576 | VP9 fallback | ✅ Have | 1 |
| F577 | WebM real-time fallback | ✅ Have | 1 |
| F578 | HEVC export where the device encodes it | ⬜ Build | 2 |
| F579 | AV1 export where the device encodes it | ⬜ Build | 2 |
| F580 | ProRes via server | ⬜ Build | 5 |
| F581 | 720p, 1080p, 1440p, 4K | ✅ Have | 1 |
| F582 | 30 and 60 fps | ✅ Have | 1 |
| F583 | 24, 25, 50 fps | ⬜ Build | 1 |
| F584 | 120 fps | ⬜ Build | 3 |
| F585 | Bitrate quality choice | ✅ Have | 1 |
| F586 | Custom bitrate | ⬜ Build | 2 |
| F587 | Estimated file size | ⬜ Build | 1 |
| F588 | Device capability check before export | ✅ Have | 1 |
| F589 | Platform presets | ✅ Have | 1 |
| F590 | Progress with cancel | ✅ Have | 1 |
| F591 | Pause and resume export | ✅ Have | 1 |
| F592 | Export queue | ⬜ Build | 2 |
| F593 | Batch several ratios | ⬜ Build | 2 |
| F594 | Export only a range | ⬜ Build | 1 |
| F595 | Export audio only (WAV) | ✅ Have | 1 |
| F596 | Export M4A or MP3 | ⬜ Build | 2 |
| F597 | Export GIF | ⬜ Build | 2 |
| F598 | Export single frame as image | 🟡 Partial | 1 |
| F599 | Alpha-channel export | ⬜ Build | 3 |
| F600 | Cover and thumbnail editor | ⬜ Build | 2 |
| F601 | Save to device | ✅ Have | 1 |
| F602 | System share sheet | ✅ Have | 1 |
| F603 | Save to library | ✅ Have | 1 |
| F604 | Direct publish to YouTube | ⬜ Build | 4 |
| F605 | Direct publish to TikTok and Instagram (subject to their API approval) | ⬜ Build | 4 |
| F606 | Schedule posts | 🟡 Partial | 5 |
| F607 | No forced watermark | ✅ Have | 1 |
| F608 | Timeline interchange (OTIO, FCPXML) | ⬜ Build | 3 |

## 23. Cloud and teamwork

*How it is built:* Optional backend (Supabase is already wired for accounts)

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F609 | Accounts | 🟡 Partial | 4 |
| F610 | Cloud backup | ⬜ Build | 4 |
| F611 | Sync across devices | ⬜ Build | 4 |
| F612 | Shared team space | ⬜ Build | 4 |
| F613 | Roles and permissions | ⬜ Build | 4 |
| F614 | Review link with timestamped comments | ⬜ Build | 4 |
| F615 | Approval status | ✅ Have | 5 |
| F616 | Live co-editing | ⬜ Build | 5 |
| F617 | Shared brand assets | ⬜ Build | 4 |
| F618 | Activity history | ✅ Have | 5 |

## 24. Settings, help and access

*How it is built:* Shared app shell

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F619 | Keyboard shortcuts | ✅ Have | 1 |
| F620 | Custom shortcuts | ⬜ Build | 3 |
| F621 | Shortcut sheet | ✅ Have | 1 |
| F622 | First-run tour | ✅ Have | 1 |
| F623 | Contextual tooltips | ✅ Have | 1 |
| F624 | Screen-reader labels | 🟡 Partial | 1 |
| F625 | Full keyboard operation | 🟡 Partial | 1 |
| F626 | Reduced motion | 🟡 Partial | 1 |
| F627 | Text scaling to 130% | 🟡 Partial | 1 |
| F628 | Language packs and translation of the UI | ⬜ Build | 2 |
| F629 | Right-to-left UI | ⬜ Build | 3 |
| F630 | Haptics setting | 🟡 Partial | 1 |
| F631 | Data and model download manager | ⬜ Build | 1 |
| F632 | Low-data mode | ⬜ Build | 2 |
| F633 | Battery and heat saver | ⬜ Build | 2 |
| F634 | Privacy dashboard | ⬜ Build | 3 |
| F635 | Diagnostics report | 🟡 Partial | 2 |
| F636 | Android app (Capacitor) | ✅ Have | 1 |
| F637 | iOS app | ⬜ Build | 4 |
| F638 | Desktop installable app | 🟡 Partial | 2 |

## 25. Found at the Phase 2 gate (CapCut re-check, 2026-12-17)

| ID | Feature | Dawn | Phase |
|---|---|---|---|
| F639 | Select an area of the preview and edit just that with a prompt | ⬜ Build | 4 |
| F640 | Shareable technique packs applied to a timeline (macros B18 is the base) | 🟡 Partial | 4 |
| F641 | Saved reference library for characters and brand style (teardown) | ⬜ Build | 5 |
| F642 | Voice notes on review comments (teardown) | ⬜ Build | 4 |

# Part 7: Risks, decisions and sources

## Risks
| Risk | Response |
|---|---|
| Scope: several hundred features | Ship by phase; refuse half-built tools in the toolbar |
| Browser limits on phones | Android shell, server export |
| Model licences | Licence table is a release gate |
| Music, font, sticker rights | Only licensed or CC0, record kept per asset |
| GPU cost | Quotas and server-side auth from day one |
| Looking like a copy | Own icons, art, names, sounds |
| Voice, face and likeness misuse | Recorded consent, labels on synthetic media |

## Decisions for you
1. Allow a build step (bundler), or stay build-free?
2. Phone first, or desktop first? I suggest phone.
3. Free only for now, or plan a Pro tier in the schema?
4. This roadmap makes the editor a main product. Your `MASTER_ROADMAP.md` names mmhmm as the competitor to beat: update it so future sessions are not pulled two ways.

## Sources
- [CapCut, Wikipedia](https://en.wikipedia.org/wiki/CapCut)
- [CapCut desktop editor page](https://www.capcut.com/resource/pc-professional-video-editor)
- [CapCut audio tools](https://www.capcut.com/tools/audio)
- [CapCut Standard vs Pro](https://capcut.com/resource/capcut-standard-vs-pro)
- [CapCut tool cheat sheet (third party)](https://litcommerce.com/wp-content/uploads/2025/06/Capcut-Tool-Cheat-Sheet.pdf)
- [CapCut AI features guide (third party)](https://arwriterai.com/en/blog/capcut-ai-features-complete-guide-2026/)
- [CapCut ChatGPT plugin, Nov 2026](https://routenote.com/radar/capcut-launches-chatgpt-plugin-for-ai-powered-video-editing/)
- [CapCut terms controversy, TechRadar](https://www.techradar.com/pro/popular-video-editing-app-capcut-wants-to-use-any-content-you-produce-for-free-forever-heres-what-you-should-know)
- [WebCodecs codec support data](https://webcodecsfundamentals.org/datasets/codec-analysis-2026/)

## Phase 5 pass, 24 December 2026 (Studio+ panel)
Built: F153, F470 (import only, no shared gallery), F559, F615, F618. Basic versions: F516, F517 (two-colour tint, not true colourising), F528, F553 (composed by code, not an AI model), F554, F557 (shader looks: comic, sketch, oil, pixel), F560 (soft fill, not new scenery), F606 (calendar reminder, no auto-post).
Not built, need a paid GPU server or platform approval: F394, F550, F551, F555, F556, F567, F580, F616. Do not use non-commercial models for these (Wav2Lip, MusicGen weights, MMS voices, BRIA RMBG, MatAnyone).
