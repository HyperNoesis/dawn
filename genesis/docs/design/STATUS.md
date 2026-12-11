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

## Not done or not verified
- Nothing tested on a real phone (see DEVICE_CHECKLIST.md).
- Live Remote-to-Studio session, the low-storage sheet and the generator Cancel were not exercised end to end.
- Camera has no Mic mute: the phone camera sends video only.
- Settings rows are 56 px high but have no chevrons.
- door.css (auth scene art) and the landing hero still use gradients; they are out of lint scope on purpose.
- 39 room photos have an unreviewed licence.
- The doc's claim that the selection ring is 3.3:1 on every clip fill is wrong; see contrast.md.
