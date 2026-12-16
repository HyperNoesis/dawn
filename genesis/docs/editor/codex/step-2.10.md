# Step 2.10 — Captions and transcript

Status: [~] existing implementation found; partial verification only.

## Contract

### F331 — Filler-word detection
- **User action:** Select a clip, open its transcript/Edit by words view, then tap **Pick filler words**. The app marks the detected words so the user can inspect them before removal.
- **Project data:** The transcript word records remain source-time ranges on the asset. `Ed121.findFillers` returns the word indices; the picker selects the corresponding transcript word controls without mutating the media.
- **Preview:** Selection is an editing aid, not an overlay in the rendered frame. The cut operation changes the clip timeline and subsequent preview renders omit the selected time ranges.
- **Export:** Export consumes the edited timeline, so removed ranges are absent from the exported video. No exported bytes/pixels were checked here.

### F333 — Remove all filler words
- **User action:** After selecting the detected filler words, review the highlights and tap the transcript's cut-selected-words action. This is one bulk cut operation for all currently selected words.
- **Project data:** `EdTranscript.ranges` expands each selected word into a source-time range using up to half of the adjacent pause (capped at 0.15 s), merges touching selections, and `EdTranscript.cut` delegates to `EdModel.cutRanges`. Captions are rebuilt for the surviving pieces. The existing editor test exercises a single undo after cutting.
- **Preview:** The edited main-track clip(s) close up around the removed ranges. The word-picker itself does not add visual content to the video.
- **Export:** The same edited project/timeline is fed to the normal render/export path. Export-file bytes/pixels remain unverified.

## Existing implementation and verification

- Detection: `js/ed/s121-logic.js` (`findFillers`); common hesitation tokens are recognised, and `you know` / `I mean` are only treated as fillers when punctuation or a pause supports it.
- UI: `js/ed/s121-ui.js` (`Pick filler words`); candidates are marked for review, then cut by the existing transcript workflow.
- Time-range removal: `js/ed/transcript.js` (`ranges`, `cut`, `recaption`).
- Existing unit test: `tools/unit/s121.test.js` — passed in an isolated fixture using the upstream logic and test: `PASS s121: seeded render, fillers and retakes, shortcuts, safe areas, saver, model sizes`.
- Existing browser test: `tests/editor_s121_e2e.py` checks picker selection, clip duration reduction after cut, and undo; it was not run here.

## Files touched for this audit

- `docs/editor/codex/step-2.10.md` — this contract and verification record.
- `docs/editor/GENESIS_EDITOR_MASTER_PLAN.md` — mark F331/F333 [~], not [x].
- `docs/editor/PROGRESS.md` — record checked behaviour and limitations.

## Known limits

- Detection is heuristic and depends on transcript word accuracy; it is not a semantic guarantee that every filler is found.
- The editor asks the user to review the selected words before cutting. This avoids silently removing words that happen to match a filler pattern.
