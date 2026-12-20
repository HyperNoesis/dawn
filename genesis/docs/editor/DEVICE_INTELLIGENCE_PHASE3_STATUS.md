> **Out of date (2026-12-20).** Written on the `device-intelligence` branch without a checkout. Most items in "Not marked complete" are built on `editor`; see `PROGRESS.md` and the ticks in `GENESIS_EDITOR_MASTER_PLAN.md` for the current state, and `GATE_3_25.md` for what is open.

# Phase 3 — On-device intelligence: branch audit

Branch: `device-intelligence`  
Baseline: `editor`  
Scope: Phase 3 of `docs/editor/GENESIS_EDITOR_MASTER_PLAN.md`

This is an implementation audit, not a claim that Phase 3 has passed its phase gate. A feature is marked below only when its code path was located in the editor branch or added on this branch. Existing features are not duplicated.

## Verified in the editor baseline

| Feature | Evidence |
|---|---|
| F011 — Project tags | `js/ed/s21-home.js` |
| F020 — Visual version comparison | `js/ed/extras.js`, `js/ed/versions.js` |
| F030 — SRT/VTT-only project import | `js/ed/s21-home.js` |
| F334 — Repeated-take selection | `js/ed/s121-logic.js`, `js/ed/s121-ui.js`; flags candidate retakes for user review/cutting |
| F430 — RGB parade scope | `js/ed/s42-quality.js`, `js/ed/s42-ui.js`; Rec.709 / 8-bit scope, not an HDR scope |
| F608 — OTIO and FCPXML timeline interchange | `js/ed/s42-interchange.js` |
| F620 — Remappable keyboard shortcuts | `js/ed/s121-logic.js`, `js/ed/s121-ui.js` |

The text-template panel also has search, categories and favourites (`js/ed/tpl-ui.js`). That is not evidence that the separate 500+ project-template pack / project-template search requirements are complete.

## Implemented on this branch

| Feature | Implementation |
|---|---|
| F042 — Import from phone by QR | `js/ed/device-transfer.js`; pairs through the existing signalling relay, then transfers approved media peer-to-peer over WebRTC data channel |
| F056 — Image-sequence import | Natural filename ordering, 1–120 fps mapping, bounded 600-frame import, placed at the current playhead |
| F059 — SVG import | 5 MB cap, XML parsing in browsers, restrictive SVG element allowlist, removal of event handlers and external references before import |
| F092 — Track colour | Per-lane colour picker; colour is stored on the track and reflected in lane/clip accents |
| F105 — Multiple timelines | Named empty/duplicated timelines, rename, switch and delete; each keeps its tracks, markers, ratio and fps while sharing project media |
| F162 — Background video | Full-frame main-track background at timeline start; prior main-track footage is moved above it, preserving the pre-existing overlay stack |
| F327 — Styled ASS caption export | Timed text exported with position, font, size, colour, outline and timing |
| F629 — RTL layout toggle | Device panel toggle persisted in local storage |
| F634 — Device/privacy dashboard | Shows local project count, browser storage estimate and camera/microphone permission state when exposed by the browser |

Multi-timeline metadata was added to `EdModel.snap/restore` so timeline creation, switching and deletion participate in the editor's existing undo/redo history.

## Not marked complete by this audit

These roadmap items still need implementation, verification against their Part 1 definitions of done, or external model/device validation. Existing partial tools must not be treated as substitutes for the full requirement.

- **Import:** F042 is implemented on this branch; QR scan, mobile-browser, real-network and large-file verification still need to run.
- **Compositing:** F177 3D perspective, F178 corner pin, F187 motion blur.
- **Masks / cutout:** F202 mask tracking, F203 multiple masks, F208 garbage matte, F212 tap-to-cutout object selection, F213 brush cutout, F214 sky replacement.
- **Time / animation:** F232 optical-flow slow motion, F240 stutter/repeat, F264 depth-parallax 3D photo motion, F265 drawn path animation.
- **Text:** F278 image/video text fill, F292 vertical text, F299 500+ project templates, F309 subject tracking for text.
- **Captions:** F329 translation, F330 automatic emoji, F337 speaker labels, F338 profanity bleep, F339 lyric captions, F340 script-guided correction. Whisper language options include Hausa, Yoruba and Igbo, but that alone does not meet B33's measured Nigerian English/Pidgin/Yoruba/Hausa/Igbo accuracy gate.
- **Audio / voice:** F353 mood-and-duration music search, F359 auto montage, F360 music fitting, F372 room-reverb removal, F381 vocal isolation, F382 vocal removal, F386–F391 text-to-speech and its language/voice controls.
- **Colour:** F402 .cube export, F425 qualifiers, F426 tracked windows, F432 colour matching, F433 skin-tone protection, F436 log transforms.
- **Effects / transitions / stickers:** F463 weather effects, F465 comic/sketch/halftone/posterise, F466 neon/subject echo, F467 pose-following body effects, F469 3D photo depth, F492 100+ transitions, F502 licensed GIF search, F503 sticker tracking.
- **Enhancement / retouch:** F509 stabilisation, F510 image denoise, F511 flicker removal, F514 frame-rate boost, F515 low-light lift, F520–F523 face retouch, F530 retouch disclosure option.
- **Tracking:** F533 object tracking, F534–F536 attaching text/stickers/masks or blur, F537 face auto-blur, F540 manual tracking correction.
- **AI / templates:** F542 multi-short generation, F544 rough-cut assistant, F547 metadata writer, F552 generated backgrounds, F558 thumbnail maker, F564 locked template elements, F565 project-template gallery completion and F566 project-template search/categories.
- **Export:** F584 120 fps and F599 alpha-channel video export.

## Beat-CapCut and release gate

- **B17:** Explainable assistant actions must be ordinary, individually reviewable editor commands. Not validated here.
- **B26:** Modal/GPU hair-cutout export and the blind 30-clip comparison against CapCut are not implemented or run by this branch.
- **B33:** Hausa, Yoruba and Igbo are present in the Whisper language selector, but Pidgin/Nigerian English accuracy has not been measured on recorded samples and is not being claimed.
- **Step 3.25:** The full editor suite, export parity, low-end Android testing, visual regression, scorecard and current CapCut comparison are not completed by this audit.

## Tests and verification

Added `tools/unit/device-intelligence.test.js` for natural image ordering, frame-rate mapping, SVG sanitisation, ASS formatting, sequence-history undo/redo, background/foreground layer order, and phone-transfer size/type/manifest checks. The repository's `npm run test:unit` runner automatically discovers `.test.js` files.

The full local test suite and phone/desktop UI checks were **not executed in this environment**: a local repository checkout could not be obtained. The phone-transfer flow requires the configured signalling endpoint and may need TURN on restrictive networks; per-file and total transfer limits are 200 MB and 500 MB respectively. The existing `.github/workflows/genesis-tests.yml` validates on pull requests, but this branch push alone does not constitute a passing CI run. Do not merge or label Phase 3 complete until CI and the Step 3.25 device gate pass.
