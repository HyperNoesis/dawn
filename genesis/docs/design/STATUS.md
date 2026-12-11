# Genesis build status

Base: genesis/v3-d1-tokens (M1 to M10 = D1 to D10), plus D11 and D12 below. Not pushed: the supplied GitHub token returned 401.

## Gates (run from the genesis folder)
| Gate | Command | Result |
| --- | --- | --- |
| 1 Token lint | node tools/audit/lint.js | pass, 18 stylesheets and 17 pages |
| 2 Contrast | node tools/audit/contrast.js | pass, 65 pairs (report in contrast.md) |
| 3 State matrix | python3 tools/audit/browser-audit.py matrix | pass, 21 x 9 = 189 cells |
| 4 Size and sheets | python3 tools/audit/browser-audit.py size / sheets | pass, 20 screens at 360 and 390, sheets 40% max |
| 5 Screenshots | python3 tools/audit/browser-audit.py shots | docs/design/shots, guest session |
| 6 Device checklist | DEVICE_CHECKLIST.md | for the owner: not done, needs a real phone |
Unit suite: node tools/unit/run-all.js passes (includes d11-library and d12-gates).

## Added
- D11: assets/manifest.json (114 assets), 8 authored .cube LUTs, live effect and transition previews, gradient thumbnails removed.
- Studio: model download sheet, camera and microphone explanation sheet, low-storage sheet.
- Remote: Record and Stop (only when the camera is already on).
- Library: List view and Move to (folders kept on this device).
- Settings: storage used, persistent storage, Clear cache, Diagnostics and Copy report, typed confirmation for destructive actions.
- Environments: shape picker, AI mark, steps and Cancel on the generator.
- Legal: 680 px column, 44 px targets, banner with a triangle and a word.

## Added (partials pass)
- C-02 (colour half): legacy `--g-*` palette in atelier-tokens.css now equals the section 5.5 hub values; test `legacy-tokens-match-v3`. Legacy CSS is not unlinked yet.
- C-03 (audit half): `node tools/audit/gradients.js --write` classifies every gradient; the ones that reached cards, tabs, chips and empty states are now flattened by css/flat-v3.css (linked on home, settings, subscription, profile, environments, privacy, terms, reset-password). Not checked in a browser.
- C-10: the Kit's look-alike table is computed from the rendered components (test `kit-collisions`).
- C-08: Metered chip and New dot hooks (js/hooks.js, css/hooks-v3.css) on Export, the Environments generator and a script API for captions; off until flags.json `meteredChips` / `newDots` = 1.
- Light is the default on every hub page; workbench pages (studio, editor, mix, cam, remote, take) stay dark by spec.

## Screens pass
- The ledger in the vision doc is out of date for many screens: S03, S09, S10, S12, S13, S14, S16, S19, S20, S21, S22, S25, S28 to S31 already ship their spec lines (test `screen-copy` now guards 27 of them). Re-label them DONE after a device pass.
- S35: all internal labs now have noindex and a fixed "Internal" label (js/internal-label.js); benchmark, blindtest, components, design, desklabel and tests are no longer precached (sw.js v265). editor-classic stays until parity is proven (L-03).
- S22: the Edit by words UI handles a low-confidence word (dotted underline, "Check this word") but the transcription worker does not send a confidence value, so it never shows.
- S17: Mic mute not added: the phone camera stream is video only.

## Browser-verified (headless Chrome, CHROME_PATH=/tmp/chromium)
- Gates 3 and 4 pass in a real browser after this pass. Gate 5 grid regenerated: 506 images in docs/design/shots (all pages that render, seven widths, phone and tablet in both orientations, laptop landscape, hubs in light and dark). admin.html and audio.html redirect and have no own shots. Run with `CHROME_PATH=/path/to/chrome python3 tools/audit/browser-audit.py shots a:b` in chunks.
- Light hubs viewed at 390 wide (Home, Library, Environments): flat cards, gold only on actions.
- C-02 unlink tried on privacy.html: removing genesis-system.css breaks the page (it carries the base layout and typography). Reverted. Unlinking needs those base rules moved into a v3 file first.

## Studio pass (screens 13 to 15, K-03)
- The ledger rows S13, S14, S15 and S16 were behind the code. Already shipped before this pass: five rail groups in spec order (js/studio-ux.js), AI marks, Reset on headed groups, the heat line, "Cutout: Auto · NN fps", REC state, the take-screen lines. `screen-copy` now guards S15 too.
- Panel targets and text: every panel at 360 x 640, 800 x 360 and 1280 x 800 has no control under 44 px and no text under 12 px (seven panels had both). Gate 4 passes on all 20 screens.
- Sheet header carries the group: "Scene · Looks". The 48 px group row inside the scroll area is gone, so more of a 40 percent sheet is content. Preview stays at 43 percent at 360 x 640 with any sheet open.
- Reset per group now covers h4 groups as well as h3 (Looks has three groups, Captions one). Reset on "Light and colour" returns the sliders to zero and the picture to the look.
- Looks: Exposure, Temperature (cool to warm) and Tint (green to magenta), on you only, stacked on the chosen look (`GradeCore.adjust`, test `grade-adjust`). Saved with the grade; "Reset colour, skin and framing" clears them.
- Quality: "Live" line with the frame rate and the governor's heat line with a warning triangle, or "Running cool".
- Captions: Language and Style (Small, Medium, Large). The engine note says what is true: browser speech recognition, nothing downloaded to Genesis, Chrome may send the voice to its speech service. A language change applies at the next start.
- Teleprompter: the sheet title is the spec name; the rail keeps the short label "Prompter" because the 72 px landscape rail cannot hold the long one.
- K-03 (Studio half): 8 ms tick on a tool tap, 24 ms on Record start and stop. Browser ignores it when the system has vibration off; prefers-reduced-motion turns it off. Editor snaps and cuts are not done.
- sw.js is v266.

### Studio: not verified or not built
- Not run with a live camera: the sandbox has no segmentation models. The Quality "Live" line was checked with the page's own state (FPS text, Previewing, the warm banner) and the recording look (40 percent opacity, 56 px Record) by setting the record class. The real camera path, REC timer, storage warning under 10 minutes and draft recovery are still for a phone.
- Camera panel: resolution, focus and exposure lock are not built (they restart the camera in app.js; left alone on purpose).
- Quality panel: resolution is not a control (frame rate and bitrate are).
- Go Live: "Check before going live" exists; its pass, warning and error list was not exercised.
- Presets: no Pro mark, because the free versus Pro split is undecided (K-12).
- Saved setups menu in the top bar (room thumbnails) is not built; Presets is the only place.
- Recordings panel list rows show text and links, not thumbnails with duration and size.
- Spec table has five groups although its text says "six".

## Not done or not verified
- Still open: Q-08 full screenshot grid, C-01 (Kit uses product classes), S36 full Kit, S09/S13/S19/S20/S24/S28-32, S17 Mic mute decision, K-09, S22. The unlinking of legacy CSS (C-02) is also open.
- flat-v3.css was not viewed in a browser.
- Nothing tested on a real phone (see DEVICE_CHECKLIST.md).
- Live Remote-to-Studio session, the low-storage sheet and the generator Cancel were not exercised end to end.
- Camera has no Mic mute: the phone camera sends video only.
- Settings rows are 56 px high but have no chevrons.
- door.css (auth scene art) and the landing hero still use gradients; they are out of lint scope on purpose.
- 39 room photos have an unreviewed licence.
- The doc's claim that the selection ring is 3.3:1 on every clip fill is wrong; see contrast.md.

## Shortcut and lint pass
- K-01: J / K / L (back 1 s, stop, play), + and - zoom, Ctrl or Cmd+E export. Both help sheets match; test `shortcut-keys`.
- Q-04: lint fails on pills outside status tags and on emoji in linted pages. Fixed: guest button radius, two arrow glyphs in Studio. Emoji written by JavaScript is not checked (with Q-02).
- Verified done in code, older lists were stale: C-04, C-05 stroke, K-08, K-13, S33, Q-01, Q-03, Q-05, Q-06.

## Components pass
C-06 shared Pro badge (clip and export list), C-09 Kit widths, rotate and all contrast pairs, C-07 paywall example in the Kit only (no purchase logic), C-11 desktop tooltips, K-03 Editor haptics on split and delete (not on snap), Q-09 `browser-audit.py budget`. Q-09 FAILS today: more than one gold fill on library, projects, studio, editor and mix.

## Final code pass
Q-09 now passes. Q-02: inline style attributes are linted (colours set from JavaScript still are not). K-02: 200 ms cross-fade between pages (browsers with view transitions), not the shared-element handoff. K-03: snap tick in Editor timeline. Studio recording rows show thumbnail (when one exists), length and size; not run with a real recording.

## Last buildable pass
- S34 admin on shared tokens and linted (signed-in view not seen: guests are redirected). S13 focus and exposure lock (only where the browser allows it). Saved setups button in Studio. K-06 own-voice captions in Meet (not sent to the others). Six shape stickers.
- Owner decision: keep the current legacy CSS (C-02 unlink dropped).
- Not built: music beyond the current sounds (needs licensed audio); old editor retirement (L-03, needs a parity check and the owner's yes); one shared component class set (C-01); captions sent to other callers.
