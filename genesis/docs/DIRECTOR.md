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
5. **No pretending.** A plan can only contain operations the engine really has. `validate()` drops everything else.
6. **Every shape.** 9:16, 16:9, 1:1 and 4:5 run through analysis, framing, preview and export.
7. **Clean music by default.** The Director only picks the built-in CC0 tracks, so its videos need no credit.

## Two ways in, one engine

**Pieces (everyone).** Tap a feel, a shape, a length, then the wand. Everything is optional.

**One sentence (editors).** "45 second cinematic 16:9, strongest shot first, warm, 'Lagos Days'". Then refine: "faster", "fewer transitions", "warmer", "another song".
A change to colour, transitions or title restyles the timeline in place and keeps hand-made cuts. A change to pace, length, order or feel recuts from the same source footage.

## Architecture

```
footage ─► 1 Media ─► 3 Planner ─► 4 Executor ─► 5 Check ─► editable timeline
                         ▲
words / pieces ─► 2 Creative
```

| # | System | Job | Today | Next |
|---|--------|-----|-------|------|
| 1 | Media intelligence | What is in each file | On device: sharpness, light, contrast, movement, whether clips have sound | Shot boundaries, faces, speech to text; optional full-video model |
| 2 | Creative intelligence | Turn a wish into settings | Local reader for feel, shape, length, pace, colour, order, transitions, music, title | Multimodal model for story and anything the local reader misses |
| 3 | Edit planner | Which moments, what order, how long | Best non-overlapping moments, coverage of every source, strongest first, cuts on music hits | Story arcs, speech-aware cuts, several drafts |
| 4 | Executor | Build it | Native clips, transitions, filter, camera moves, title, music with fade and ducking | Captions, speed ramps, sound effects |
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

## Phases

1. **Auto Director (shipped).** Everything in the "Today" column. Free, offline, instant.
2. **Seeing.** With permission, send a few frames per shot and get back tags and a ranking that feed planner step 3. Cache by file so a new style never re-analyses.
3. **Listening.** Speech to text on device or server: keep sentences whole, cut silences, add captions.
4. **Prompt Director with a model.** Briefs the local reader cannot handle go to the model, which answers with settings or a plan. Several drafts to choose from.
5. **Generative.** Object removal, restyle, image-to-video for missing shots. Only when a normal edit cannot do it, and only after one clear confirm.
6. **Your style.** Saved looks and brand kits.

## Cost and limits

| Work | Where | Cost |
|------|-------|------|
| Measuring, planning, cutting, colour, motion, music | Phone | Free |
| Understanding frames, speech, long briefs | Server model | Metered |
| Generating or repainting video | Server model | Expensive |

Limits are enforced by the server, quietly: per-user daily budget, one heavy job at a time, maximum media length, cached analysis. The screen says something only when a person must decide or a limit is reached.

## Known gaps in phase 1

- It judges picture quality, not meaning: it cannot tell a cake from a car.
- Framing is a centre crop. Subject-aware reframing comes with Seeing.
- Music hits are found from loudness peaks, so quiet or smooth tracks cut on time, not on the beat.
