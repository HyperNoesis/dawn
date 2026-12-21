# Phase 3 phone and desktop checklist (feeds step 3.25)

Every row starts as **UNVERIFIED**. Change it only after you have done the check on the device named. Nothing in this file has been run.

Setup: open the editor on the phone in Chrome. Note the phone model, Android version and RAM below. Use a real handheld clip of 10 to 20 seconds with a person, some movement and speech. For desktop rows use current desktop Chrome.

Device: ______________  Android: ______  RAM: ____ GB  Date: __________

Result values: `PASS`, `FAIL (what happened)`, `UNVERIFIED`.

| Step | What to do | Expect | Phone | Desktop |
|---|---|---|---|---|
| 3.2 F042 | Import from phone by QR code | Phone opens link, file arrives in the project | UNVERIFIED | UNVERIFIED |
| 3.7 F232 | Smooth slow motion on a 3 s moving clip | New clip plays smoothly, original sound slowed on its own track, Undo restores | UNVERIFIED | UNVERIFIED |
| 3.7 F240 | Stutter a slice 4 times | Slice repeats, later clips move along | UNVERIFIED | UNVERIFIED |
| 3.8 F264/F265 | 3D zoom on a photo; draw a motion path | Parallax looks sane, path becomes keyframes | UNVERIFIED | UNVERIFIED |
| 3.10 | Captions: emoji, bleep, paste-script correction, lyrics, speaker labels; translate | Each works; translate says plainly when the browser lacks the translator | UNVERIFIED | UNVERIFIED |
| 3.11 F353 | Music search by mood and length (needs internet) | Real Audius or ccMixter results appear with licence badges | UNVERIFIED | UNVERIFIED |
| 3.11 | Fit music to video, echo removal, vocal isolation, remove vocals | Results sound right **by ear** | UNVERIFIED | UNVERIFIED |
| 3.12 | Text to speech: download the voice, hear it, speak all captions | Voice downloads after asking, speech is audible and sensible, speed and pitch change | UNVERIFIED | UNVERIFIED |
| 3.12 F387 | Each other-language voice: hear the sample | A native speaker says it is understandable. Record who listened | UNVERIFIED | UNVERIFIED |
| 3.13 | Qualifier, windows, match colour, skin protect, export .cube | Grade looks right, .cube loads in another tool | UNVERIFIED | UNVERIFIED |
| 3.14 | Rain, snow, fog, sparks, neon edges, body effects on a clip with one person | Effects look right, body effects follow the person, export matches preview | UNVERIFIED | UNVERIFIED |
| 3.15 | Pick 5 library transitions, export | Show in preview and export | UNVERIFIED | UNVERIFIED |
| 3.16 F502 | GIF search (needs internet) | Real results with "Powered by KLIPY" | UNVERIFIED | UNVERIFIED |
| 3.16 F503 | Sticker follows a face on handheld footage | Stays on the subject within a few percent of the frame | UNVERIFIED | UNVERIFIED |
| 3.17 | Stabilise, reduce noise, remove flicker, low-light lift, 60 fps on real footage | Better, not worse; time taken on this phone: ______ s | UNVERIFIED | UNVERIFIED |
| 3.19 | Track object; Blur all faces on a clip with 2 people | Patches follow, none left unblurred; Fix the track works | UNVERIFIED | UNVERIFIED |
| 3.20 | Shorts, rough cut, title writer, thumbnail, AI background (needs internet and the AI service) | Plan lists ordinary edits before applying; Undo puts it back | UNVERIFIED | UNVERIFIED |
| 3.21 | Lock a template part, gallery, search | Locked part cannot be edited when used | UNVERIFIED | UNVERIFIED |
| 3.22 F584 | Export at 120 fps if offered | File is 120 fps | UNVERIFIED | UNVERIFIED |
| 3.22 F599 | Export transparent PNG frames | Corners transparent, ZIP opens | UNVERIFIED | UNVERIFIED |
| Heat and memory | 3 layers, 1080p, 2 min of editing on a 4 GB phone | At least 30 fps preview, no crash, phone not hot | UNVERIFIED | n/a |
| Export | 60 s of 1080p30 | Under 60 s; time: ______ s; cancel works | UNVERIFIED | UNVERIFIED |
| Accessibility | Screen reader, keyboard-only pass, 130% text, 44 px targets | Everything reachable | UNVERIFIED | UNVERIFIED |

## Scorecard (run the same clips in CapCut on the same phone)

| Measure | Target | Genesis | CapCut |
|---|---|---|---|
| Cold start to usable editor | under 3 s | ___ | ___ |
| Tap to visible response | under 100 ms | ___ | ___ |
| Scrubbing 1080p proxy | at least 30 fps | ___ | ___ |
| Export 60 s of 1080p30 | under 60 s | ___ | ___ |
| Audio/video drift over 10 min | under 1 frame | ___ | ___ |
| Crash-free sessions | at least 99.5% | ___ | ___ |

## Still needing a decision

- eSpeak NG (GPL-3.0) inside the phonemizer used for text to speech: accept loading it as a separate script, or replace it.
- Piper voice licences: read each model card, then set `lic` and `heard` in `js/ed/s57-lang-logic.js`.
- CapCut re-check: do it on the day, then add new features to Part 6 of the plan.

The gate passes only when this table has real results, no known broken feature, and the scorecard is written down.
