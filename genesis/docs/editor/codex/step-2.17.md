# Step 2.17 — AI creation and assistants

Status: [~] F543 and F548 have partial implementations; browser/device verification outstanding.

## F543 — Scene-change detection
- Implemented in `js/ed/s44-scene-changes.js` with video sampling from `EdStore.sceneSamples`.
- Select a video clip, choose **Scene changes**, and the editor adds candidate boundaries as project markers. They are review points only; no automatic cuts occur.
- Unit test: `tools/unit/s44-scene-changes.test.js`. Browser test: `tests/editor_s543_e2e.py` (authored, not run here).

## F548 — Script writer and teleprompter link
- **User action:** Open the editor's **Script** tool, enter a topic, audience, tone, target length, talking points and CTA, then choose **Build script draft**. The result remains editable.
- **Handoff:** **Send to teleprompter** stores the text in the existing local `vs_prompter` setting and opens `studio.html?panel=prompter`. Studio's existing panel deep-link selects the teleprompter; its current implementation keeps the text as a private overlay, not recorded or streamed.
- **Project data:** The editor does not add a media clip or caption layer. The handoff persists the text in the Studio's existing localStorage setting.
- **Limit:** This first implementation is template-based and offline. It is not an AI text-generation service, it does not browse/research facts, and it cannot verify examples. The user must review the draft and supply accurate details.
- Unit test: `tools/unit/s45-script-writer.test.js`. Browser test: `tests/editor_s548_e2e.py` (authored, not run here).

## Remaining verification
- Run both browser suites in a complete checkout; confirm marker behaviour on real-world footage and confirm the script arrives in the existing teleprompter on desktop and Android.
- F543/F548 remain `[~]`; do not mark Step 2.17 complete until browser/device checks pass and F548 has a genuine generation provider if the roadmap's AI requirement is retained.
