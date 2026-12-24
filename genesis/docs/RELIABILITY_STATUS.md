# Genesis Reliability Status

## Verified working

- Full local unit suite passed.
- Bundle export/import round trip passed with media.
- Room environment replacement and undo passed.
- S21 project management and orphan cleanup passed.
- Music catalogue mock, local download, Blob URL, credits, mixer, and preview passed.
- GLFX suite passed after fixing the Flicker shader.
- S60 sync integration browser suite passed.
- Phase B browser suite passed, including version save/restore, templates, captions, and a resumed MP4 with all 168 frames.
- S40 batch export passed with the preview canvas sized according to the adaptive saver policy.
- S22 alpha/GIF fixture checks and all five S52 enhancement cases passed.
- Export output/cancel checks passed; measured 540p performance was 2.46× the 5-second project duration, within the 8× regression budget.

## Fixed and retested

- Mobile top action controls are explicitly visible inside the top-action strip.
- S21 browser screenshot output is runner-independent.
- Music range mock returns a complete readable WAV.
- The lint inventory documents `video.html`.
- CI now runs pull-request and full-unit coverage.

## Implemented but not independently tested

- No additional runtime implementation was added for external GPU, live payment, Supabase, or real provider failures.

## External configuration / blocked

- Real Supabase RLS behavior and credentials.
- Real payment/provider entitlements.
- Live AI, image, video, music, and GPU service contracts.
- Real camera/microphone permissions and MediaStream behavior.
- Physical mobile thermal, battery, and WebGL behavior.

## Remaining browser verification

- GitHub CI has not yet run on the updated PR head.
- B26 and S51 were not run locally because FastAPI/scikit-image are absent; CI installs them, generates fixtures, and starts GPU stand-ins on ports `8801`-`8803`.
