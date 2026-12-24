# Genesis AI video: architecture and roadmap

## The finished product
A signed-in user opens **AI video**, types a sentence, waits a few minutes, and a 2-second clip appears on their timeline. They install and download nothing.

## Architecture
```mermaid
flowchart LR
  U[User phone: Genesis editor] -->|words + login token| M[Modal web address]
  M -->|allowed today?| S[(Supabase: sign-in + limits)]
  M -->|start job| G[Modal GPU: Wan 2.1]
  G --- V[(Stored model files)]
  G -->|MP4| M
  M -->|MP4| U
  GH[GitHub editor branch] -->|deploy workflow| M
```

| Part | Job | State |
|---|---|---|
| Editor tool (`js/ed/s72-aivideo.js`) | Takes the words, shows progress, adds the clip | Built, tested with stand-ins |
| Supabase `claim_video_slot` | Sign-in check, 3 per person and 20 total per day | Applied to the live project |
| Modal server (`server/video/app.py`) | Runs the model on a GPU, sleeps when idle | Written, never run on Modal |
| Deploy workflow (`.github/workflows/deploy-video.yml`) | Puts the server on Modal | Needs your two secrets |

## One request, step by step
```mermaid
sequenceDiagram
  participant U as User
  participant A as Editor
  participant M as Modal
  participant S as Supabase
  participant G as GPU
  U->>A: types words, taps Make video
  A->>M: POST /start (words, token)
  M->>S: claim_video_slot
  S-->>M: yes, or "limit reached"
  M->>G: start job
  M-->>A: job id
  loop every 5 seconds
    A->>M: GET /result/id
    M-->>A: 202 still working
  end
  G-->>M: MP4
  M-->>A: MP4
  A-->>U: clip on timeline
```

## Roadmap
| Phase | What happens | Who | Done when |
|---|---|---|---|
| 1. Account | Modal account, token, two GitHub secrets | You | Secrets saved |
| 2. Deploy | Re-run "Deploy video server"; send the `.modal.run` address | You | Run is green |
| 3. Connect | Address goes into `js/config.js` | AI | Committed on `editor` |
| 4. First clip | Make one, measure time and cost, fix errors | Both | A real clip on your timeline |
| 5. Release | Update the live app from `editor`; test with a second account | You + AI | Another person makes a clip |
| 6. Tune | Adjust limits and quality from measured cost | AI | Budget lasts the month |
| 7. Own style (optional) | Upload a zip of pictures, auto-caption, train a LoRA | AI builds, you supply pictures | Server loads your LoRA |
| 8. Grow | Longer clips, image to video, paid plan | Later | Only if users want it |

Phases 1 to 4 can fit in one day if the first run works. That is a hope, not a promise: the server has never run.

## Can Modal do it alone?
- **Running the model:** yes. Modal can also run training later, so Kaggle is not needed.
- **The whole app:** no. Supabase (sign-in, limits) and your web hosting stay.
- **Free:** Starter includes $30 of compute a month (https://modal.com/pricing). A third-party guide says no card is needed and work stops at the limit; confirm at sign-up.
- **Capacity:** unmeasured. At an assumed 4 minutes per clip on an L4 ($0.000206 per second) that is about 5 cents a clip, roughly 600 a month before CPU, memory, start-up and idle time.

## What to expect
- One GPU runs one video at a time; others wait in a queue.
- The first request after a quiet spell is slower while the model loads.
- 2-second, 480p clips with no sound.
- Before public release: add a content rule for prompts, keep the "AI-made" notice, and tell users their words go to a server.
- The result address needs only the unguessable job id.
- Waiting stops if the user closes the app; the clip is not saved for later yet.
