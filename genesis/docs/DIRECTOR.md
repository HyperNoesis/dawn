# Rejuvini Director

Hand over raw photos and videos. Get a finished, editable edit.

This is the plan for the AI phase of Genesis Editor: what it is, how it is built, what exists now, and what comes next.

## Vision

A person with no editing skill gets a good video. A skilled editor gets a fast first cut they can push anywhere.
Rejuvini operates the editor. It does not chat about editing.

## Rules

1. **Quiet.** Shapes and icons first, words only where a picture cannot say it. No questionnaires, no explanations, no counters or price tables on screen.
2. **A timeline, never a locked MP4.** Every decision becomes a normal clip, transition, filter or keyframe.
3. **One Undo** takes back a whole Director pass.
4. **The phone does the work it can.** Footage is measured on the device. Nothing is uploaded without a clear yes.
   With the eye on, small stills of up to 24 chosen moments are sent; the files never are.
   A sentence the phone cannot read is sent as text with the file lengths; notes on what was seen go only with the eye on.
5. **No pretending.** A plan can only contain operations the engine really has. `validate()` drops everything else.
6. **Every shape.** 9:16, 16:9, 1:1 and 4:5 run through analysis, framing, preview and export.
7. **Clean music by default.** The Director only picks the built-in CC0 tracks, so its videos need no credit.

## Two ways in, one engine

**Pieces (everyone).** Tap a feel, a shape, a length, then the wand. Everything is optional.

**One sentence (editors).** "45 second cinematic 16:9, strongest shot first, warm, 'Lagos Days'". Then refine: "faster", "fewer transitions", "warmer", "another song".
Words the phone cannot read go to a model (signed in, online). The three-cards button offers three takes to tap.
A change to colour, transitions or title restyles the timeline in place and keeps hand-made cuts. A change to pace, length, order or feel recuts from the same source footage.

## Architecture

```
footage ─► 1 Media ─► 3 Planner ─► 4 Executor ─► 5 Check ─► editable timeline
                         ▲
words / pieces ─► 2 Creative
```

| # | System | Job | Today | Next |
|---|--------|-----|-------|------|
| 1 | Media intelligence | What is in each file | On device: sharpness, light, contrast, movement, scene cuts, where the detail is, whether clips have sound, what is said. With the eye on: what is shown, how worth watching, unusable shots, where the subject is | Optional full-video model |
| 2 | Creative intelligence | Turn a wish into settings | Local reader for feel, shape, length, pace, colour, order, transitions, music, title; a model for sentences it cannot read | Story arcs |
| 3 | Edit planner | Which moments, what order, how long | Best non-overlapping moments, coverage of every source, strongest first, cuts on music hits, three takes | Story arcs, speech-aware cuts |
| 4 | Executor | Build it | Native clips, transitions, filter, camera moves, title, captions, music with fade and ducking | Speed ramps, sound effects |
| 5 | Check | Catch bad output | Plan clamped to real media; no gaps | Black frames, loudness, caption bounds, before and after render review |

Code: `js/ed/s75-director-logic.js` (no screen, unit tested) and `js/ed/s75-director.js` (screen and measuring).

## The plan: the contract every planner must meet

```json
{ "v": 1, "ratio": "9:16",
  "shots": [ { "src": 0, "in": 2.4, "dur": 1.9, "speed": 1, "motion": "zoomIn", "tr": null } ],
  "look": { "filter": "cine", "k": 70, "te": 0, "br": 0 },
  "title": "Lagos Days" }
```

`src` points into the list of footage. A server model returns this same shape, and it passes the same `validate()` as the local planner. That is the only way a model can touch a project.

## Build sequence

Phase 1, the on-device Director, is shipped. Build the rest in this order. Each numbered step is one commit that works
on its own. Do not start a step until the one before it passes its "done when".

### Every step ships the same way

1. Work on `editor`, never `main`. Pull first; other sessions push here.
2. New script or style: add it to `editor-pro.html` and to `SHELL_ASSETS` in `sw.js`. Bump `SHELL_CACHE` on any js or css change.
3. Run `node --test tools/unit/*.test.js` and, with `python3 -m http.server 8765` running, `python3 tests/editor_s75_director_e2e.py`.
   Already failing before the Director: the `project-v3` unit test, and e2e `filters glfx bundle library freeze clip_tools phaseb s23 s24 s33 s36 s39 s46 s121`.
4. Push. Render `genesis-ultramatte-test` deploys `editor` by itself.
5. **The AI server is separate.** `supabase/functions/genesis-ai-v2` is not deployed by a push. Deploy it on Supabase, and
   only add to it: assume the live app calls the same function.

### Step 1. Prove it on a real phone
- Run 20 real clips on a mid-range Android phone. Note time, memory and three bad choices the edit made.
- Add a cancel button and a progress ring (today it is a bare spinner).
- Save each file's measurements with the project (today they are lost on reload). Files: `s75-director.js`.
- Done when: 20 clips finish in under a minute, the tab survives, and cancel leaves the timeline untouched.
- Status (30 Dec): ring, cancel, saved measurements and a shared frame budget for big batches are built. Cancel is
  tested. 20 synthetic 720p clips took under a minute in headless Chromium at 4x CPU slowdown.
  **Open: the run on a real phone.** The owner asked for Step 2 before it was done.

### Step 2. Better cuts and framing, still free
- Keep a shot inside one scene: a big jump between sampled frames is a boundary (`windows()` must not cross it).
- Choose the crop from where the detail is, per shot, instead of the centre.
- Done when: unit tests show no window crosses a boundary and an off-centre subject stays in a 9:16 frame.
- Status (30 Dec): built and passing those tests. A jump between frames is halved down to 0.15 s to tell a cut from
  movement. The framing is kept on the clip (`aim`) and follows a change of shape, including export in another shape.

### Step 3. Seeing
- Show a model the middle frame of up to 24 candidate moments: every file gets one, then longer files get more,
  spread across their length (`choose()`).
- Eight frames go as numbered tiles in one picture, so an edit costs at most 3 of the 50 requests a user has per day.
- It uses the server's existing `/api/ai/complete` route with `image`. **No server change and no deploy.** (The first
  plan added `mode: "tags"` to the `vision` route, at 8 frames a request.)
- Per tile it answers what, quality 0-10, keep, and the subject's point. `notes()` drops everything else.
- Planner: half local, half model. Dull moments (3 or less) count for less, unusable ones are left out when enough
  else remains, repeats of the same thing count for a little less, and the crop follows the model's subject point.
- Notes are saved on the asset, so a second pass sends nothing.
- Asked once, with an eye icon and one line; the eye in the panel turns it off again. A "no" is shared with Rejuvini
  chat (`genesis.ai.vision.v1`). A "yes" given only in chat asks once more here, because chat names 8 frames.
- Cancel, no sign-in, no network or a used-up day never block the edit.
- Done when: with a stubbed server a tagged "cake" moment beats a sharper empty wall, and "no" sends nothing.
- Status (31 Dec): built. `tools/unit/director-sight.test.js` and `tests/editor_s76_director_sight_e2e.py` pass with a
  stand-in model. **Open: a signed-in run with the real model on a phone**, to judge its picks and subject points.

### Step 4. Listening (free, on device)
- Use `EdCaptions.transcribe` (Whisper already runs in the app; first use downloads about 40 MB).
- Start and end shots between sentences, drop long silences, add captions from the same words.
- Done when: with `EdCaptions.setTranscriber` faking speech, no shot begins or ends inside a word.
- Status (31 Dec): built. Files with sound are listened to on the device with the app's Whisper; nothing is sent, and
  the words are saved on the asset. Talk is cut into whole sentences, long silences are left out, and captions come
  from the same words ("no captions" removes them). `validate()` moves any edge out of the middle of a word, so a
  model's plan is held to it too. Without the speech model the edit still happens. Files over 15 minutes are not
  listened to. `tools/unit/director-listen.test.js` and `tests/editor_s78_director_listen_e2e.py` pass with faked
  speech. **Open: a run with the real speech model on a phone**, for time taken and accuracy.

### Step 5. Say anything
- When `readBrief` understands nothing, send the words and file durations and tags (no pictures) to `/api/ai/complete`.
  It answers with `{ settings }` or `{ plan }`; both go through `validate()`.
- Offer three drafts from the same footage as thumbnails.
- Done when: a nonsense reply is clamped, and with no network the local reader still works.
- Status (31 Dec): built. The model is asked when the local reader understands nothing, or the sentence names
  something seen in the footage. **No server change and no deploy.** `readAnswer()` clamps the settings and
  `modelShots()` keeps each shot inside a real scene, then `validate()` as usual. A model may choose moments, order
  and length; the feel still decides transitions and camera moves. Offline, signed out or a used-up day: a first
  edit uses the pieces, and an existing edit is left alone. A music track that cannot be fetched no longer stops
  the edit. `tools/unit/director-words.test.js` and `tests/editor_s77_director_words_e2e.py` pass with a stand-in
  model. **Open: a signed-in run with the real model on a phone.**

### Step 6. Your style
- Save a set of settings plus font, colour and logo as one more piece beside Film and Pulse.
- Done when: a saved piece gives the same settings in a new project.
- Status (31 Dec): built. The fifth piece, "Mine", keeps how the pieces are set (with what was asked in words, not the
  title) plus a colour, a font and a logo, first filled from the Brand kit. It is kept on the device. Tap it to use it,
  tap again to change or delete it. The title and captions wear the font and colour, and the logo sits over the whole
  video. `tools/unit/director-mine.test.js` and `tests/editor_s79_director_mine_e2e.py` pass.

### Step 7. Generative (blocked on a decision)
- Image-to-video for a missing shot through `s72-aivideo.js`, then object removal and restyling.
- Needs first: a paid provider and a monthly spending cap, chosen by the owner. One confirm before anything paid.
- Status (1 Jan): the owner chose Agnes first (free for a limited time), nothing paid. "Animate this frame" calls
  `supabase/functions/agnes-video` (owner only, 3 a day, one confirm), in the shape of the frame. Checked with a
  stand-in server. **Open: a run with the real Agnes on three photos.**
- Status (1 Jan): object removal is built (`js/ed/s80-erase.js`, **Erase** on a clip, or Repair). OpenCV's LaMa
  (93 MB, Apache-2.0) is fetched once and runs on the device. One frame is filled and the fill stays on every clip
  from that file, so it is for tripod shots. The Director makes new clips when it recuts: erase after directing.
  `tests/editor_s80_erase_e2e.py` passes with the real model (set `ERASE_MODEL`). On a 2-core machine one erase
  takes about 30 s. **Open: time and memory on a real phone.** Moving shots and AI restyling are not built.

## Handoff (1 Jan, night)

- **Follow a moving subject** is built: `follow()` in `s75-director-logic.js`, `track()` in `s75-director.js`,
  `followClip()` in `js/ed/model.js`. It only acts on a still camera with one clear mover.
  `tools/unit/director-follow.test.js` and `tests/editor_s81_director_follow_e2e.py` pass. Not run on a real phone.
- **Fixed:** the `editor_s75_director_e2e.py` "nothing was sent anywhere" failure was not the follow change. An idle
  editor page fetches the wake-word speech model 6 s after load (`prepare()` in `js/one-ai.js`, added 26 Dec), so the
  test failed whenever file setup finished sooner. The test now turns the wake word off; s75 is ALL PASS.
- **Owner to decide:** that fetch (about 40 MB) starts by itself, without asking, unless data saving is on or the
  connection is reported slower than 4g.
- e2e s76 to s79 exit 0 with the follow change. Unit tests: only `project-v3` fails, as before.
- Waiting on the owner: phone tests of Erase, Animate this frame (Agnes) and Direct.

## Known gaps in phase 1

- With the eye off it judges picture quality, not meaning: it cannot tell a cake from a car, and framing follows fine
  detail, so a busy background can win over a face.
- With the eye on it sees one still per moment, not motion or sound.
- It pans only after one clear mover seen by a still camera; otherwise one framing per shot.
- Two cuts between the same pair of sampled frames can be missed.
- Music hits are found from loudness peaks, so quiet or smooth tracks cut on time, not on the beat.
