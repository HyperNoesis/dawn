# Step 2.22: Phase 2 gate (2026-12-17)

**Result: not passed yet.** The automated re-test, scorecard sheet and CapCut re-check are done. The low-end Android test is not, and one golden-frame check (B21) fails intermittently.

## Re-test (headless Chromium, cloud Linux, no real phone)
| Set | Result |
|---|---|
| `node tools/unit/run-all.js` | all pass (`store-migration` skipped: fake-indexeddb not installed) |
| `node editor/tests/run.js` | all pass |
| `tools/e2e/unit_*.js` | 47 of 47 pass |
| `tests/editor*_e2e.py`, shell, store flow | 50 of 53 pass in a full run plus re-runs of three fixed tests |

Test media comes from `tools/make-test-media.sh`. Some tests also need `/_m` served from `/tmp/media`, and `editor_s22_e2e.py` needs `a.mp4`, `al.webm` and `g.gif` in `/tmp/m`.

Outdated tests fixed (no app code changed): first-run tour covering buttons (glfx, audio, s21), library counts read too early or too strictly (library, sounds), Cut silences now asks for settings (smart), Library has its own tab bar, Projects redirects there and guests can reach Profile (shell).

### Still failing
1. **B21 frames given to the encoder vs preview** (`editor_s121_e2e.py`): about 30 dB, target 40. Passes at 99 dB on many runs and fails on others with the same code. With canvas acceleration off it failed 1 run in 4, on one frame. Cause not established, so treat as open.
2. **Export faster than real time** (`editor_export_e2e.py`): 15 to 21 s for 5 s of video here. This machine encodes in software; measure on a phone before judging.
3. **Delete a take that a project uses** (`store_flow_e2e.py`): the earlier 7 checks pass; this part tries to reach Supabase, which this environment blocks. Not verified.

## Scorecard
| Measure | Target | Genesis on phone | CapCut on same phone |
|---|---|---|---|
| Cold start to usable editor | under 3 s | | |
| Tap to visible response | under 100 ms | | |
| Scrubbing 1080p proxy | 30 fps or more | | |
| Export 60 s of 1080p30 | under 60 s | | |
| Audio/video drift over 10 min | under 1 frame | | |
| Crash-free sessions | 99.5% or more | | |

| Trust and quality item | Automated result |
|---|---|
| B01 footage stays on device, works offline | pass |
| B02 plain-language terms | in the app, not checked by a lawyer |
| B03, B04 no surprise paywall, no watermark | pass |
| B06 web and Android | web round trip only; Android not built |
| B10, B12, B16, B30 | pass |
| B20 16-bit compositing | not built (8-bit Canvas) |
| B21 preview equals export | intermittent, see above |
| B23, B24, B25 quality report, loudness, scopes | pass in headless |
| B31 30 fps on a 4 GB phone | needs a phone |
| B32 heat and battery saver | pass in headless, needs a phone |

## Phone checklist (low-end Android, Chrome)
1. Open the editor from a cold start and time it.
2. Import a 60 s 1080p clip. Scrub, split, trim, undo.
3. Add text, a transition, a filter, an effect and music. Check preview against the export.
4. Export 1080p30 and time it. Watch and listen to the whole file.
5. Try a cutout, a pen mask and the colour wheels with a finger.
6. Record with the count-in and monitoring (needs a microphone).
7. Turn on flight mode and repeat steps 2 to 4 with no model features.
8. Run the same clips in CapCut and fill in the table.
9. Help, then Diagnostics report: save it and keep it with these results.

## CapCut re-check (public pages, not tried in the app)
Added to Part 6 as F639 to F642. Items marked "teardown" were found in app code by a third party and may not be released.
- [CapCut World announcement](https://www.capcut.com/newsroom/capcut-world-la): EditPilot prompt editing (close to F546), area-select Interactive Edit, AI Extend (F560), mobile AI Lab, agentic first drafts.
- [19.9.0 notes](https://www.androidsage.com/2026/10/23/capcut-19-9-0-apk/): AI audio studio (F392, F553), shareable Skill Templates.
- [20.0 teardown](https://www.androidsage.com/2026/11/04/capcut-20-0-apk-teardown/): reference library, carousel canvas, voice notes on review comments, separate skin tone sliders (F433, F521).
