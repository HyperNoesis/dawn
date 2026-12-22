# Genesis Editor: completion architecture and build order (22 Dec 2026)

## 0. What "complete" means
CapCut changes monthly, so "match it forever" cannot be a target. The target is the list in section 1, frozen today. The editor screen is done when every item is PASS or is written off by the owner. New CapCut features go to a backlog, reviewed once a quarter.

## 1. Gap list
Method: search of `js/ed` plus public CapCut pages and reviews, 22 Dec 2026. It is not an official or exhaustive CapCut inventory; CapCut differs by version, region and plan. "Missing" means no code was found. Phase 0 confirms each item against the real app.

### Missing
| ID | Feature or button | Needs | Phase |
|---|---|---|---|
| M1 | Relight | phone model or GPU | 4 |
| M2 | Makeup (lipstick, blush, etc.) | phone (FaceMesh is vendored) | 3 |
| M3 | Body reshape / slim | phone (pose is vendored), hard | 3 |
| M4 | Velocity: beat-driven speed edit | phone | 2 |
| M5 | Optical-flow slow motion (only 60 fps boost and morph cut exist) | GPU | 4 |
| M6 | Voice cloning / custom voice | server, consent rules | 5 |
| M7 | Speech to song | server | 5 |
| M8 | AI expand (outpaint) | server | 5 |
| M9 | AI stickers | server | 5 |
| M10 | Script to video | server | 5 |
| M11 | Text to video, image to video | server, paid | 5 |
| M12 | AI avatars | server, paid | 5 |
| M13 | Dubbing and lip sync | server | 5 |
| M14 | Eye-contact correction | GPU | 4 |
| M15 | Automatic caption translation (manual second language exists) | on-device model or server | 4 |
| M16 | TikTok sounds, TikTok direct publish | platform approval | 6 |
| M17 | Screen recording inside the editor | desktop browsers only | 2 |
| M18 | Team spaces and review links | backend | 6 |
| M19 | Online template marketplace (bundled templates and share links exist) | backend, moderation | 6 |
| M20 | Product link to video ad | server | 5 |
| M21 | Conversational edit assistant at CapCut's depth (a basic agent exists) | server | 5 |
| M22 | Director mode, infinite canvas | server, separate product | write off |
| M23 | Native iOS and desktop apps | packaging | 6 |

### Exists but weaker (code present, depth unverified or limited)
| ID | Area | Limit | Phase |
|---|---|---|---|
| P1 | Vocal isolation | centre-channel only | 4 |
| P2 | Camera tracking | follows a picked subject; no face/body/hands presets | 2 |
| P3 | Remove object | plain backgrounds, static box | 4 |
| P4 | Stabilise, deflicker, denoise | not judged on real phone footage | 1 |
| P5 | Cutout / background removal | known weak on low-end phones | 1 |
| P6 | Auto captions | accuracy and languages unmeasured | 1 |
| P7 | Library size: templates, effects, stickers, music, voices | far smaller than CapCut's | 3 |
| P8 | Cloud sync | projects only, no media; SQL never run | 6 |
| P9 | HDR and 4K | HDR not handled; 4K unproven on phones | 4 |

## 2. Architecture rules (keep what works, stop the drift)
Today: plain scripts, no build step, 130+ files in `js/ed`, several modules that wrap engine methods, long lines in `ui.js`, `engine.js`, `model.js`.
1. **One data model.** Every effect is data on the clip or project. Any new project key is added to `snap` AND `restore` in `model.js` (the progress bar missed this and undo broke in testing).
2. **One render path.** Preview and export both go through the engine. New drawing registers in an ordered list (`EdEngine.passes`: clip, frame, overlay) instead of wrapping `_layer`/`_draw`.
3. **One tool registry.** `EdTools.add({id,label,icon,group,when,panel})` feeds the toolbar, context bar and command search. Replaces edits to the `ROOT` string.
4. **One job runner** for long work (analysis, models, export): progress, cancel, resume, one heavy job at a time.
5. **One capability check.** Each tool declares what it needs (WebGL, WebCodecs, memory, network). Unsupported tools say why; they never fail silently.
6. **Server features** go through one gateway client, with consent, cost shown first, and no keys in the browser.
7. **Modules** are named by feature, not step number; no file over 400 lines; logic is pure and unit tested.
8. **Service worker list is generated** by a script, and CI fails if a script tag is missing from it.

## 3. Screen design
Three zones: preview (never covered by more than a half-height sheet), timeline, one toolbar. Root toolbar has at most 7 groups: Edit, Audio, Text, Effects, Captions, AI, More. Everything else lives inside a group or in search. A selected clip swaps the bar to clip actions. Every sheet has the same header: title, reset, apply to all, done. Targets 44 px or more.

## 4. Build order (strictly in sequence; do not start a phase until the gate passes)
Each task ends with: unit test, phone-width browser test, undo/redo check, preview-equals-export check, commit, one line in PROGRESS.md.

**Phase 0, truth (no new features)**
0.1 Owner opens CapCut on a phone, records every toolbar and sub-menu; merge into section 1.
0.2 Run all editor tests; fix failures; run them all in CI on the `editor` branch (today the editor workflow covers only part of them, to be confirmed).
0.3 Mark each plan box from real evidence.
Gate: one accurate list; CI green.

**Phase 1, reliability on the owner's phone**
1.1 Script a 60 s edit: import, cut, captions, cutout, text, music, export. 1.2 Fix every crash, freeze and wrong export. 1.3 Measure export time, preview fps, memory. 1.4 Resolve P4, P5, P6.
Gate: the script passes 5 times in a row on the phone.

**Phase 2, foundation and screen**
2.1 Tool registry. 2.2 Render passes. 2.3 Job runner and capability check. 2.4 New toolbar grouping (section 3), including Scenes, Punch-in, Progress bar. 2.5 Generated shell list. 2.6 M4, M17, P2.
Gate: every tool reachable in two taps or by search; all tests pass.

**Phase 3, depth on device**
3.1 M2 makeup. 3.2 M3 body reshape (drop if it warps backgrounds). 3.3 P7: licensed content packs, downloaded on demand, licence recorded per item.
Gate: each effect judged on real footage.

**Phase 4, heavier models**
M1, M5, M14, M15, P1, P3, P9. For each: a one-day phone spike first; if too slow or poor, move it to Phase 5 or write it off.

**Phase 5, server AI** (needs a budget decision first)
Gateway, accounts, quotas, then one feature at a time in this order: M15 fallback, M13, M6, M8, M9, M10, M20, M21, M7, M11, M12.

**Phase 6, platform**
P8 media sync, M19, M18, M16, M23.

## 5. Owner decisions needed
Monthly server budget; which of M11, M12, M22 to write off; the test phone; whether sync runs automatically.
