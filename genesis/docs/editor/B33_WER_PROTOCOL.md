# B33: caption accuracy for Nigerian English, Pidgin, Yoruba, Hausa and Igbo

Plan text: "Measure word error rate on recorded samples first; fine-tune if poor."
Status: **harness built and unit-tested; no samples recorded, so no accuracy number exists yet.** B33 stays `[~]` until section 5 is filled in.

## 1. What is needed from you (nothing here can be done without people and a phone)

| Language | Minimum | Notes |
|---|---|---|
| Nigerian English | 20 clips, 300+ words | Mix of accents (southwest, southeast, north, south-south) |
| Nigerian Pidgin | 20 clips, 300+ words | |
| Yoruba | 20 clips, 300+ words | Reference text must carry tone marks and under-dots |
| Hausa | 20 clips, 300+ words | |
| Igbo | 20 clips, 300+ words | Reference text with under-dots where the speaker would write them |

Per language: at least 5 different speakers, both men and women, at least 2 of them not young adults. Clips of 10 to 40 seconds. Record on a normal phone microphone, in the way your users will: about a third quiet room, a third street or market noise, a third phone held at arm's length. Speak naturally; do not read slowly. Real spoken content (a story, a product pitch, a recipe) beats reading a script.

Each speaker gives written consent for the recording and for the text to be used for testing. **The repository is public: do not commit audio, and do not commit transcripts unless every speaker has agreed.** Keep the files in private storage.

## 2. References

A native speaker types what was actually said, word for word, including fillers and code-switching. Do not correct grammar. One reference per clip. Check a sample of 10% with a second speaker.

## 3. Get the editor's output

1. In the editor, import the clip, open Captions, choose the language, and create captions.
2. Export SRT, or copy the caption text.
3. Paste the text as the `hyp` field.

Note (verify before relying on it): to my knowledge Whisper has Yoruba and Hausa but no Igbo and no Pidgin. Pidgin is likely to be heard as English and Igbo may fail outright. That is a result worth recording, not hiding.

## 4. Score it

Build `samples.json`:

```json
[
  { "id": "yo-01", "language": "yoruba", "ref": "what the speaker said", "hyp": "what the editor wrote" }
]
```

Run:

```sh
node tools/wer/cli.js samples.json
```

Output is one row per language plus an `ALL` row:

- **strict WER**: tone marks and under-dots must match.
- **folded WER**: those marks ignored on both sides. If folded is much better than strict, the model hears the words and only loses the marks, which is a smaller fix than a failed model.
- **CER**: character error rate. For Yoruba, Hausa and Igbo it is often more informative than WER.
- **verdict**: `NOT ENOUGH DATA` under 300 reference words (never a pass), `WITHIN TARGET` at or below the threshold, otherwise `POOR: consider fine-tuning`.

Rates are pooled (total errors over total words), so long clips count for more.

## 5. Decisions and results (fill in)

- Target strict WER per language: **proposed 25%, not in the plan. Your call.**
- Result per language: _not measured_
- Decision (ship as is / label as beta / fine-tune / drop the language): _open_

If any language is poor, the plan allows fine-tuning. That needs a labelled training set separate from this test set, a GPU run, and a licence check on the base model and data. Do not reuse the test clips for training.
