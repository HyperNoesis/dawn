# W0 Genesis automated baseline report

Issue: [HyperNoesis/dawn#34](https://github.com/HyperNoesis/dawn/issues/34)  
Baseline source commit: `e2ea85177757b262ab81d8efa3f2c2a2c1b2b6f2`  
Implementation branch: `w0-baseline-issue-34`  
Status: **INCOMPLETE — automated commands and real-device checks have not been executed in this authoring environment.**

## Scope and evidence boundaries

This report separates prior information in the supplied Genesis Master Build Specification from tests actually executed for this W0 work. The supplied specification reports that, at the baseline commit, unit tests passed with one model test skipped; of 24 browser tests, 19 passed, one voice-changer echo-tail test failed, and four lacked test media. Those are inherited baseline notes, not a fresh run or independently verified result here.

No local checkout or command-execution environment was available during this task. Therefore this branch's test outcomes are `UNVERIFIED`; no tests are claimed to pass. The exact underlying cause of the echo-tail failure cannot be diagnosed without reproducing it and collecting its output. The known test contract and missing fixture are documented below.

## Commands to run

Run from the `genesis/` directory. The helper script creates disposable synthetic fixtures under `/tmp/media`, runs the unit suite, runs each `tests/*.test.js` and each `tests/*_e2e.py`, and starts/stops a local HTTP server on port 8765 for browser E2E tests.

```sh
cd genesis
bash tests/run-w0-baseline.sh
```

Manual equivalents, if a test needs isolation:

```sh
node tools/unit/run-all.js
for test in tests/*.test.js; do node "$test"; done
python3 -m http.server 8765
# In another terminal, with the server running:
for test in tests/*_e2e.py; do python3 "$test"; done
```

Prerequisites: Node.js, Python 3, `ffmpeg` with `libvpx`, `libvorbis`, and lavfi support; Playwright's Python package and its Chromium browser for E2E tests. See `tests/README.md` for existing media and local-server notes. The helper writes its combined output to `/tmp/genesis-w0-baseline.log` by default (override with `W0_LOG`). It does not delete media or project data.

## Test media

`tests/prepare-w0-media.sh` reproducibly creates lightweight, synthetic files under `/tmp/media` (or `MEDIA_DIR`): landscape and portrait video, music, a green-screen clip, a tone-then-silence voice fixture, and a moving-object/silence-gap fixture. These are generated test assets, not user footage. Existing specialized tests may require additional fixtures documented in `tests/README.md`; if a test reports another missing path, add its deterministic generation command there or in the helper and rerun.

## Echo-tail failure: known facts and next diagnostic

`tests/editor_voice_e2e.py` expects `/tmp/media/sil.webm`, opens the Editor audio voice-changer panel, exports unprocessed and Echo versions, then uses `ffmpeg` `volumedetect` to compare a post-signal window. Its current assertions require baseline silence below -60 dB, Echo tail above -45 dB, and the processed tone above -40 dB, with no browser page errors. The test can fail due to missing/incorrect fixture, unsupported browser/export audio path, timing/trim mismatch, or an actual effect regression; the reported historical failure alone does not distinguish these causes.

The new fixture generator supplies `sil.webm`, but that does not prove the test passes or that its thresholds are correct. To diagnose, run the isolated test after the helper setup and preserve its console output and `/tmp/voice_none.mp4` and `/tmp/voice_echo.mp4` when produced. Check fixture duration/audio stream with `ffprobe`, check the selected clip's effective duration and exported audio timing, inspect page errors, then compare measured windows against the test thresholds. Change implementation or assertions only after identifying the specific cause; do not weaken thresholds merely to get a green result.

## Current execution ledger

| Check | Result in this task | Notes |
| --- | --- | --- |
| `node tools/unit/run-all.js` | UNVERIFIED | Not executed; no command runner/local checkout available. Script skips model-store test if `GENESIS_MODELS_DIR` is absent, per its source comment. |
| Every `tests/*.test.js` | UNVERIFIED | Not executed in this task. |
| Every `tests/*_e2e.py` | UNVERIFIED | Not executed in this task; requires Python Playwright, Chromium, local server, and fixtures. |
| Echo-tail E2E | UNVERIFIED | Prior supplied specification reports one failure; exact cause requires reproduction and artifacts. |
| Real phone/camera/microphone | UNVERIFIED | Requires owner-run device checklist. |
| 4 GB Android 10-minute heat run | UNVERIFIED | Requires a qualifying physical device. |
| Second-device call | UNVERIFIED | Not part of W0 automated baseline; if attempted, requires a second physical device. |

## Changed files in W0 implementation

- `genesis/tests/prepare-w0-media.sh` — synthetic fixture generator.
- `genesis/tests/run-w0-baseline.sh` — repeatable unit, JS, and browser test runner with log and local server lifecycle.
- `genesis/tests/W0_PHONE_CHECKLIST.md` — owner-facing real-device test steps and result fields.
- `genesis/reports/W0_BASELINE.md` — this evidence-bounded report.

## What remains

1. Run the helper in a checkout of this branch and record environment/tool versions and full results.
2. Resolve any fixture-generation or prerequisite failures, without deleting personal data.
3. Reproduce the echo-tail failure and document a verified root cause and fix or environment limitation.
4. Have the owner complete the phone checklist; keep hardware-only checks `UNVERIFIED` until then.
5. Update this report with commit SHA, exact test names/statuses, failures, skips, and untested items.
