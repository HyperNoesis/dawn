# Step 3.12 status: text to speech and voice

Found already built (`js/ed/s47-tts-logic.js`, `js/ed/s47-tts.js`, `js/ed/tts-worker.js`, `tools/unit/s47-tts.test.js`, `tests/editor_s47_e2e.py`). Checked 2026-12-19: unit test passes, scripts are in `editor-pro.html` and `sw.js`. Plan box NOT ticked.

- F386 text to speech (Kokoro-82M, Apache-2.0, on device): built.
- F388 voice list with preview, grouped by accent and gender: built (24 English voices; the two weakest are left out on purpose).
- F389 speed and pitch: built.
- F391 turn all captions into speech, fitted into their caption slots: built.
- F387 multiple languages: NOT done. The voices are English only because the phoneme step in use was only set up for English. Languages need extra voices plus a phonemizer check for each language, and each language's output has to be heard by a speaker of it before it is offered.

NOT verified here: the e2e file was not run (this checkout has no browser assets or models), a real phone or desktop, model download size and speed on a low-end phone, real-phoneme checks (the unit test skips them when `phonemizer` is not installed).
