# Step 3.20: AI creation and assistants (Genesis AI)

Status 2026-12-19: built and checked in headless Chrome at phone width. Not yet checked on a real phone or with real speech. Plan boxes left at `[ ]` until that check is done.

One tool, **Genesis AI**, in the tool row (and on any selected video). Five parts, each with an on-device path that works offline. Claude (through the AI gateway) only improves a choice or a wording, and only after a clear yes. Only text is sent, never video, audio or pictures.

- **F542 Shorts**: finds moments of about 20 to 60 seconds that open well and end cleanly; each chosen moment becomes its own 9:16 project with captions. The current project is not touched.
- **F544 Rough cut**: groups retakes, keeps the best take of each, removes ums and dead air. The review shows every removal first. Apply is one edit, Undo restores it.
- **F547 Post copy**: titles, caption and hashtags per platform, from the spoken words. A plain draft works without AI.
- **F552 Backdrops** (partial, still a partial): twelve designed backdrops plus colours; AI can choose colours from a description. This is NOT image generation. A real image provider is still to be connected.
- **F558 Thumbnails**: scores sampled frames (sharpness, light, contrast, face position when the browser can find faces), composes a headline over a backdrop, optional cut-out person. Saved as a JPEG under 2 MB (YouTube's limit).

Code: `js/ed/s54-create-logic.js` (pure), `js/ed/s54-create.js` (panel), `css/s54-create.css`. Tests: `tests/s54-create-logic.test.js` (18 checks), `tests/s54-create-ui.test.js` (14 checks).

## Checked in headless Chrome (390 x 844)
A 45 second test clip with words put in by the test (not heard from real speech).
- Shorts built 2 vertical projects (9:16, one main clip and 10 caption clips each, in-points 0.1 s and 19.6 s).
- Rough cut: main track 45 s to 33.3 s on Apply, back to 45 s on Undo.
- Every view opened with no page errors. Screenshots were read, which found and fixed: cards drawn over their own titles, content flush against the screen edge, repeated titles that wasted the short sheet, and made-up numeric scores on clips and frames (removed).

## Not checked
- Real speech and the on-device speech model; real accents and noise.
- Claude through the gateway (offline here; the AI paths were only run against a fake gateway).
- Cut-out person in thumbnails on a real person; face finder on a real phone.
- A real phone, and a YouTube upload of the saved thumbnail.

## Fixed in this pass
- `sw.js`: the new files (`s54-*`, `css/s54-create.css`, `js/services/genesis-ai.js`) were not in the offline list; added, shell cache bumped to v343.
