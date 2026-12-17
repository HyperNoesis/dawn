# Genesis open project file (version 1)

A `.genesis.json` file is plain JSON. Any tool can read it, and Genesis opens it again as a new project.

```
{
  "format": "genesis-open-project",
  "version": 1,
  "generator": "Genesis editor",
  "exported": "<ISO date>",
  "project": { ... the timeline ... },
  "media": [ { "id", "name", "kind", "duration", "width", "height", "path": "media/<file name>" } ]
}
```

- `project` has `ratio`, `fps`, `bg`, `markers`, `assets` (descriptions only) and `tracks`. A track has `kind` (`main`, `overlay`, `audio`, `text`, `sticker`, `fx`) and `clips`.
- A clip has `id`, `type`, `start`, `dur`, `in` (seconds into the media), `speed`, `vol`, `tf` (position `x` `y` as a fraction of the frame, `s` size, `r` degrees, `o` opacity), `adj`, `filter`, `fit`, `assetId`, and, for text, `text`.
- Media files are not inside the file. `media[].path` is where the clip expects the file. Opening the file in Genesis shows those clips as offline until the media is added again.
- A reader must ignore fields it does not know. Genesis refuses a file whose `version` is higher than it knows.

OpenTimelineIO (`.otio`) and Final Cut Pro XML 1.9 (`.fcpxml`) carry only the cut: media, in and out points, speed, lanes, text and its words. Looks, effects, keyframes, masks and cutouts are only in the open project file.
