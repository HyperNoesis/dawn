# Step 3.11 status: audio (F353, F359, F360, F372, F381, F382)

Built in the live app (`js/ed/s49-audio-ai-logic.js`, `js/ed/s49-audio-ai.js`). Plan box NOT ticked: no phone check yet.

- F353 Music search by mood and length: Audio panel, "Mood and length" chips under the ccMixter search. Mood fills the search; length filters results (unknown lengths are kept; "Fits my video" needs music at least as long as the picture).
- F359 Auto montage to music: select a music clip, Volume panel, "Auto montage to this music". Main-track clips are rebuilt beat to beat (segments of 1 s or more), sources used in rotation; a source shorter than its segment plays slower (not below 0.25x).
- F360 Fit music to video length: same panel. Longer music is trimmed with a fade out; shorter music repeats.
- F372 Echo and room-reverb reduction: late-reverb spectral subtraction, amount slider. Signal processing, not neural.
- F381 Vocal isolation, F382 Remove vocals: stereo centre extraction. Needs stereo with a centred voice; mono or near-mono audio gets a clear message. Not stem separation (that is F383, Phase 4).
- Echo and vocal tools write a new WAV asset and swap it into the clip, keeping its timing, volume and fades. Undo restores the original.
- Tests: `tools/unit/s49-audio-ai.test.js` (filters; fit and montage plans cover the span with no gaps; STFT round trip; echo tail drops at least 3 dB while the direct sound stays above 50%; isolate/remove change a centre vs left-only tone by more than 15 dB). `sw.js` cache v331.

NOT verified: a real phone or desktop, real songs and real rooms, long files (processing runs on the main thread in chunks per channel), export of the processed clip. The montage and fit buttons have no e2e test yet.
Limits: tools run on the whole source file, not just the trimmed part; processing is slow on long songs; results leave audible traces on real mixes.
