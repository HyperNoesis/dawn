# Genesis W0 phone and responsive acceptance checklist

Use this checklist on a real phone after the automated baseline. It is an owner-run test plan, not evidence that the hardware checks have passed. Record device model, Android/iOS version, browser/version, app commit, date, and available free storage before starting. Use a disposable test project and synthetic or owner-approved media; do not use irreplaceable recordings.

**Status key:** `PASS` = observed and recorded; `FAIL` = reproducible defect with notes; `UNVERIFIED` = unavailable device, permission, second participant, or test evidence. Never convert `UNVERIFIED` to `PASS` based on desktop emulation.

## Setup and safety

- [ ] Record device and browser details: ______________________________
- [ ] Record app commit/branch and test date: __________________________
- [ ] Confirm a disposable project is selected; do not delete personal media.
- [ ] Confirm browser storage permission/available quota and leave enough free space for a short recording and export.
- [ ] Open the Genesis site over HTTPS (camera/microphone permissions require a secure context, except localhost).
- [ ] Keep the device cool, unplugged if practical, and note ambient conditions.
- [ ] Capture screenshots or screen recordings only with consent and without exposing private data.

## Capture, permission failures, and recovery

- [ ] Start Studio and verify the camera picture appears promptly; record time-to-picture: ______ s.
- [ ] Record a 30-second disposable take with microphone audio; stop and confirm it remains available.
- [ ] Deny camera permission. Confirm the app explains how to allow access and offers an import-video path rather than a blank or fake preview.
- [ ] Deny microphone permission. Confirm the app explains the issue and recording behavior honestly.
- [ ] Begin a disposable recording, background/close the tab as safely instructed, return, and check for a recoverable draft. Record exact result; do not use an important take.
- [ ] With low available storage or a supported browser quota override, attempt a short recording. Confirm a warning appears before capacity is exhausted and the app stops safely while preserving recorded data. Do not actually fill personal device storage.
- [ ] Verify a recovered project opens and its media plays; record whether any data was missing or duplicated.

## Cutout and device performance

- [ ] Test Auto, Fast, and Best cutout settings where available; record quality, frame rate, device heat, and any visible quality-drop/fallback message.
- [ ] Test in a bright room and a dim room; include hair, glasses, hands, and more than one person if safely available.
- [ ] Confirm any fallback is disclosed in the UI and diagnostics only show model details.
- [ ] Run a 10-minute sustained cutout/camera session on a device with 4 GB RAM or less. Record start/end temperatures if available, frame rate, memory warnings, quality changes, and crashes.
- [ ] Mark the 4 GB/10-minute test `UNVERIFIED` unless performed on an actual qualifying phone.

## Export and project recovery

- [ ] Export a short 720p video; record duration, output size, and elapsed time: __________________.
- [ ] Cancel an export in progress. Confirm cancellation is visible, the project remains intact, and no partial export is presented as complete.
- [ ] Cause a recoverable export failure (for example, choose an unsupported/high setting only if safe). Confirm a clear error and a lower-setting next step.
- [ ] Close and reopen the project after edits. Confirm the latest saved edits and original media remain available.

## Responsive layout and orientation

Use browser responsive emulation for exact CSS viewport widths; separately test actual device portrait/landscape. At each width verify no horizontal page scroll, no controls obscured by safe areas or keyboard, and primary actions remain reachable.

| Viewport width | Portrait | Landscape | No sideways scroll | Main action reachable | Notes/status |
| --- | --- | --- | --- | --- | --- |
| 360 px | [ ] | [ ] | [ ] | [ ] | |
| 390 px | [ ] | [ ] | [ ] | [ ] | |
| 600 px (tablet boundary) | [ ] | [ ] | [ ] | [ ] | |
| 768 px | [ ] | [ ] | [ ] | [ ] | |
| 1024 px (desktop boundary) | [ ] | [ ] | [ ] | [ ] | |
| 1280 px | [ ] | [ ] | [ ] | [ ] | |

- [ ] Rotate an active editing session both directions; confirm project and playhead are preserved.
- [ ] Open the on-screen keyboard in project naming/search/text entry. Confirm the focused field and required action are not hidden.
- [ ] Verify safe-area insets around bottom/top controls on a notched device.

## Accessibility and touch

- [ ] Check interactive targets are at least 44 × 44 CSS px (measure; do not estimate from screenshots).
- [ ] Navigate the reachable workflow with keyboard where supported; verify visible focus and a skip link on every tested page.
- [ ] Use a screen reader (TalkBack/VoiceOver): verify icon controls have useful names and status/errors are announced.
- [ ] Enable reduced motion in OS/browser settings; confirm nonessential motion is reduced and no required status depends on animation.
- [ ] Verify recording/live/error/success states use text or icons as well as color.
- [ ] Check captions and meters expose readable text/numeric values where applicable.

## Results

| Scenario | Status (PASS / FAIL / UNVERIFIED) | Evidence / steps to reproduce | Follow-up owner |
| --- | --- | --- | --- |
| Camera and microphone capture | | | |
| Permission denial and recovery path | | | |
| Storage warning and safe stop | | | |
| Interrupted recording recovery | | | |
| Cutout quality/fallback | | | |
| 4 GB heat run | | | |
| Export and cancel | | | |
| Responsive widths/orientations | | | |
| Accessibility and touch | | | |
