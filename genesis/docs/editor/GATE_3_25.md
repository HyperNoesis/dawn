# Step 3.25: Phase 3 gate (NOT passed)

Written 2026-12-20 from the `editor` branch. The gate needs a scorecard, a low-end Android test and a CapCut re-check. Only the first part can be started without a phone.

## What was run today (headless Chromium, software GL, phone width)
- `npm run test:unit`: all green after two stale tests were fixed.
- `tests/editor_p3_close_e2e.py` (new): steps 3.11, 3.13, 3.20, 3.21 and B17, all checks pass.
- Existing e2e re-run and passing: s31, s35, s36, s39 (earlier steps this phase touched).

## Open before the gate can pass
| Item | Why it is open |
|---|---|
| Phone and desktop checks | Every `[~]` step says so. Nothing here was run on a real phone. |
| Low-end Android test | Needs a device. Not done. |
| B26 hair cutout as a GPU export job | Needs your Modal service and the 30-clip blind test against CapCut. Not built. |
| B33 Nigerian English, Pidgin, Yoruba, Hausa, Igbo captions | Needs recorded samples to measure word error rate first. Not measured. |
| F042 QR import | Needs a real phone and network test. |
| Live services | Audius and ccMixter search (F353), GIF provider (F502), Claude-backed AI replies, AI image (F552) were not exercised from here (outbound network is restricted). |
| Licence decision | phonemizer embeds eSpeak NG (GPL-3.0); see the 3.12 note in PROGRESS.md. |
| CapCut re-check | Must be done on the day, then new features added to Part 6. |

## Scorecard
Not written. It cannot honestly be written until the phone checks above are done.
