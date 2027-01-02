# Genesis Live + Classroom: Master Plan

Repo path: `genesis/docs/live-plan/GENESIS_LIVE_MASTER_PLAN.md`
Based on branch `editor` at commit `c1a9850a` and research on 2 January 2027.
Rivals: Zoom Meetings (live) and Google Classroom (class work). Neither was tested by hand for this plan.

Labels: **VERIFIED** (read in the code or a cited page, or run), **INFERRED** (reasoned), **UNVERIFIED** (needs a real test).

| Part | Contents |
|---|---|
| 1 | How to execute |
| 2 | Goal and Lecturer Day |
| 3 | What exists today |
| 4 | Decisions |
| 5 | Architecture |
| 6 | Phases, step by step |
| 7 | Parity catalogue |
| 8 | Where Genesis can beat them |
| 9 | Limits, cost, risks |
| 10 | Sources |

---

# 1. How to execute

1. Phases in order, steps in order. One step per session: build, test, check on a real device, commit, tick.
2. A step is **done** only when its "Done when" passes, tests are added, and nothing half-built is visible to users (hide behind `flags.json`).
3. Reuse before writing. Read the files named in the step first.
4. Never report a measurement you did not take. Use the labels.
5. SDK calls in this plan are from research and memory. Check them against current docs before coding.

**Prompt to paste into a coding AI:**
> Read `.claude/skills/genesis-live/SKILL.md` and `genesis/docs/live-plan/GENESIS_LIVE_MASTER_PLAN.md`. Execute only step X.Y. Inspect the named code first. Add tests, run them, and report what is done, what is not, how you checked, and what I must do by hand. Stop after this step.

---

# 2. Goal and Lecturer Day

One Genesis account gives: a class, its work, and a live room where the presenter appears through Studio.

**Lecturer Day** is the first release gate (end of Phase 3). All must pass, rehearsed twice with a second person on mobile data:

- [ ] Lecturer opens an invite link, creates an account, confirms email, and lands **in the class**, not Home.
- [ ] He sees a welcome post and a "Join live" button.
- [ ] John admits him from the waiting room.
- [ ] Both see and hear each other; audio survives a 30-second network drop.
- [ ] Chat works both ways and is still there after rejoining.
- [ ] John presents slides; the text is readable on the lecturer's phone.
- [ ] John switches to his Studio look (or falls back to plain camera) without leaving the call.
- [ ] John shares the Genesis app screen (laptop), or walks through prepared slides/recording (phone).
- [ ] A 45-minute session runs with no reload.
- [ ] Recording asks consent first.

---

# 3. What exists today (VERIFIED in code)

| Piece | File | State |
|---|---|---|
| Call page | `genesis/call.html`, `js/call.js`, `js/meet-core.js` | Peer-to-peer mesh, 4 people, invite link, reconnect, consented recording |
| Signalling | `genesis/server/signaling-server.js` | WebSocket relay; also hosts music, image and AI gateways |
| Captions | `js/call-captions.js` | Only the speaker sees them |
| Studio output | `js/app.js` (`els.canvas.captureStream`, `outAudioTrack()`) | Already used for recording and WHIP live |
| Accounts | Supabase, `js/auth.js`, `auth.html`, `js/guard.js` | Every app page needs sign-in; `?next=` return |
| Social data | `genesis/supabase/migrations/` | teams, roles, friends, blocks, DMs, greenroom chat, review links |
| Design | `css/tokens.css`, `css/atelier-tokens.css`, editor plan Part 4 | Use as is |
| Android | `genesis/android` (Capacitor 8) | Camera and mic permissions; no screen capture |
| Hosting | `render.yaml` | Website deploys from `main` |

### Problems to fix first

| # | Problem | Evidence | Effect |
|---|---|---|---|
| P1 | No TURN relay: `turn.urls` is empty in `js/config.js` | VERIFIED | Calls can fail on mobile data |
| P2 | `auth.signUp` sets no `emailRedirectTo`; Google and magic-link redirects drop `?next=` | VERIFIED in code; flow UNVERIFIED | A new lecturer can lose the invite |
| P3 | Server needs a 6 to 64 character room code; the page accepts shorter (`bio`) | VERIFIED | Join just disconnects |
| P4 | Client caps 4 people, server caps 6 | VERIFIED | Confusing limit |
| P5 | `editor` is 45 commits ahead of `main` | VERIFIED | Work on `editor` is not on the site `render.yaml` describes |
| P6 | `tools/unit/project-v3.test.js` already fails (`'color'` vs `'blur'`) | VERIFIED by running | Record as baseline; do not blame new work |
| P7 | Two Supabase folders: `/supabase` and `/genesis/supabase` | VERIFIED | New work goes in `genesis/supabase` only |
| P8 | `ALLOWED_ORIGINS` default lists `hypernoesis.github.io` and app origins only | VERIFIED default; deployed value UNVERIFIED | Any other site domain is refused |

---

# 4. Decisions

| ID | Decision | Why | Cost of it |
|---|---|---|---|
| D1 | **SFU (LiveKit Cloud), not mesh** | Mesh makes each phone upload once per person; a class needs a server that forwards. LiveKit is open source, has web and Android SDKs, and brings TURN | Monthly minute cap (Part 9) |
| D2 | Hide LiveKit behind a `RoomTransport` interface | Can move to self-hosted LiveKit or Cloudflare later | A little more code |
| D3 | Room tokens issued by a Supabase Edge Function | Accounts already there; secrets stay server-side; no cold-starting Render server in the join path | One function to deploy |
| D4 | The room is a **mountable module**, used by `live.html` and inside `studio.html` | A video track cannot be handed from one page to another; Studio must publish from its own page | Module must not assume it owns the page |
| D5 | Slides and PDF are **synced documents**, not screen video | Each device draws the page itself: sharp text, little data, works from a phone | Needs `pdf.js` |
| D6 | Phone screen share is a **native Android** feature | Chrome for Android and iOS Safari do not support `getDisplayMedia` | Phase 6 |
| D7 | Keep vanilla JS, no build step, SDKs vendored at pinned versions | Your existing rule | Manual updates |
| D8 | Keep `call.html` working until the new room passes parity, then redirect it | No broken feature in between | Two paths for a while |

Pins: `livekit-client@2.26.3` (UMD file, global `LivekitClient`, about 640 KB); `livekit-server-sdk@2.20.2` in the function.

---

# 5. Architecture

```
 live.html            studio.html ("Present")        class.html
     \                     /                             |
      LiveRoom.mount(el, { programSource })          Classroom UI
        |        |           |                           |
      stage    panels     controls                   class store
        |
   room store (pure JS, Node-tested)
        |
   RoomTransport  ->  LiveKitTransport   |  FakeTransport (tests)
        |                    |
   media sources        LiveKit Cloud (audio, video, data)
   camera | studio | screen | document
        |
   Supabase: Auth | Postgres + RLS | Realtime (waiting room) | Storage
             Edge Functions: live-token, live-admin
```

## 5.1 Folders

```
genesis/
  live.html  class.html  classes.html
  js/live/    transport.js  livekit-transport.js  fake-transport.js
              store.js  protocol.js  permissions.js  mount.js
              sources/ (camera.js studio.js screen.js document.js)
              ui/ (lobby, stage, tiles, controls, chat, people, polls, board)
  js/class/   api.js  store.js  ui/
  css/live.css  css/class.css
  vendor/livekit/  vendor/pdfjs/
  supabase/migrations/2027MMDD_live.sql, _classroom.sql, _work.sql
  supabase/functions/live-token/  live-admin/
  tools/unit/live-*.test.js   tests/live_*_e2e.py   tests/sql/
```

Load SDK files only when a room or document opens. Do not add them to the precached shell. Confirm `scripts/build-site.sh` copies them.

## 5.2 Transport interface

```js
connect({url, token}) / disconnect()
publish(track, {source}) / unpublish(source)   // camera | microphone | screen | screen_audio
send(topic, object, {reliable, to})
setLayers(participantId, quality)              // high | low | off
on(event, fn)  // joined, left, track, trackGone, data, speakers, quality, reconnecting, disconnected
```

Room options: adaptive stream on, dynacast on, simulcast on.

## 5.3 Roles

| Action | Host | Co-host | Presenter | Attendee |
|---|---|---|---|---|
| Admit, remove, lock | yes | yes | no | no |
| Mute others, stop a share | yes | yes | no | no |
| Share screen or document | yes | yes | yes | only if allowed |
| Chat, react, raise hand | yes | yes | yes | yes (host can turn chat off) |
| End for everyone, record | yes | no | no | no |

Roles live in the database and are copied into the token. Client messages never grant a role. "Unmute" is always a request the person accepts.

## 5.4 Token function

`POST /functions/v1/live-token { code }` with the user's Supabase session.

1. Verify the user. Find the session by `code`.
2. Reject: ended, removed, blocked, locked, over capacity.
3. Let in directly: host, co-host, or enrolled class member when the waiting room is off. Otherwise upsert a `waiting` row and return `202`.
4. Return `{url, token, role}`. Identity = user id. Name from `profiles`, read server-side. Lifetime 10 minutes (expiry affects only the first connection).
5. Grants set **explicitly**: `roomJoin`, `room`, `canSubscribe`, `canPublish`, `canPublishData`, `canPublishSources`, `canUpdateOwnMetadata: false`. LiveKit grants publish rights that a token leaves out.
6. Rate-limit per user.

`live-admin` does admit, remove, mute, change permission and end, using the server SDK after checking the caller's role. Removing someone does not cancel their token, so also mark them `removed` and keep lifetimes short.

Secrets: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` in Supabase Vault only, read by server code with `public.livekit_config()`. This repo is public: never commit them.

## 5.5 Data messages

Envelope `{v:1, type, id, at, ...}`. Topics: `chat`, `react`, `doc`, `board`, `poll`, `cap`, `ui`.
Treat every message as untrusted: size limit, schema check, text rendered with `textContent`. Accept host-only types (`doc.page`, `poll.open`, `ui.spotlight`) only from a sender whose **token metadata** says host, co-host or presenter.
Anything a late joiner needs (chat, raised hands, current page, open poll) is saved in Postgres, then announced over data.

## 5.6 Database

```sql
-- Phase 1
live_sessions(id uuid pk, code text unique, title text, host uuid, class_id uuid null,
  starts_at timestamptz, status text check (status in ('scheduled','live','ended')),
  waiting_room bool default true, locked bool default false, state jsonb default '{}')
live_participants(session_id, user_id, role, state check (state in ('waiting','admitted','removed')),
  hand_raised_at, joined_at, left_at, primary key (session_id, user_id))
live_messages(id, session_id, sender, recipient null, body check (char_length(body) between 1 and 2000), created_at)

-- Phase 2
classes(id, name, section, owner, join_code text unique, archived bool)
class_members(class_id, user_id, role check (role in ('teacher','student')), primary key (class_id, user_id))
posts(id, class_id, author, kind check (kind in ('announcement','material','assignment','question')),
  topic, title, body, due_at, points, state check (state in ('draft','scheduled','published')), publish_at)
post_comments(id, post_id, author, body, private_to uuid null)
attachments(id, post_id null, submission_id null, path, url, name, bytes)

-- Phase 4
submissions(id, post_id, student, state check (state in ('assigned','turned_in','returned')),
  answer text, turned_in_at, late bool, unique (post_id, student))
grades(submission_id pk, score numeric, feedback, rubric jsonb, returned_at)
rubrics(id, post_id, criteria jsonb)
```

RLS rules, following the pattern in `20261224_teams.sql`:

- RLS on every table. Membership checked by `security definer` functions with `set search_path = public`.
- The server stamps sender, author and time. Grant insert on named columns only.
- Students never read another student's submission, grade or private comment. A grade is visible to its student only after `returned_at`.
- `profiles` is owner-readable only, so rosters come from a function that returns names and avatars to fellow members.
- Class codes: 10 random characters, server-made, rate-limited, resettable.
- Each policy has a test with at least two users, including the attacker case.

## 5.7 Studio as the camera

- `app.js` exposes `VS.programFeed()` returning `{video: canvas.captureStream(24).getVideoTracks()[0], audio: outAudioTrack()}`.
- The room opens as a sheet or side panel in `studio.html`; the preview canvas stays visible. A hidden page can stop drawing (UNVERIFIED on your phone): show a warning and send a "presenter paused" state.
- On a weak phone, start with plain camera at 360p. Offer Studio only after a 10-second test holds 20 fps or better. Your phone once delivered 10.2 fps with cutout work, so this matters.
- Never stop the Studio's own tracks when leaving the room.

## 5.8 Other ways in and out

| From / to | How |
|---|---|
| Studio → live room | `programFeed()` |
| Studio → YouTube, Twitch | Existing WHIP + MediaMTX path |
| Studio → Zoom, Meet (laptop) | OBS virtual camera, `docs/VIRTUAL_CAMERA_SETUP.md` |
| Editor, Library → class | Attach an export or recording to a post |
| Room recording → Library → Editor | Existing `storage.saveRecording` |
| Images, PDF → stage | Document source |

## 5.9 When things go wrong

Order of sacrifice: others' video quality → own video resolution → own video → shared video frame rate. **Audio goes last.**
Every state has words and a button: joining, waiting, reconnecting, mic blocked, removed, ended, monthly minutes used up.
Low-data mode: publish 360p or less, receive only the speaker and the document, show estimated MB used.

---

# 6. Phases, step by step

## Phase 0: Unblock

Progress, corrections and John's steps: [PHASE0_STATUS.md](PHASE0_STATUS.md).

- [x] **0.1 Branch and deploy.** John decides: merge `editor` into `main`, or deploy a preview with `render.preview.yaml`. Done when the chosen URL serves the current call page.
- [ ] **0.2 Invite survives sign-up (P2).** Save the wanted page in `localStorage` before sending to `auth.html`; read it after password, email-confirm, Google and magic-link sign-in; set `emailRedirectTo`; same allow-list, never an external URL. Add `live` and `class` to the list. Add the URLs in Supabase > Auth > URL configuration. Done when all four paths land on the invite.
- [x] **0.3 Fix P3 and P4** while the old page lives. Done when a unit test covers short codes.
- [x] **0.4 Accounts (John).** Create a free LiveKit Cloud project; put the three secrets in Supabase. Done when a test token connects.
- [x] **0.5 Test base.** Local `livekit-server --dev` for CI and two-browser Playwright tests with fake camera and mic. Done when two browsers join in CI with no cloud minutes used.

## Phase 1: Live room

- [ ] **1.1 Core.** `protocol.js`, `permissions.js`, `store.js`, `FakeTransport`. Done when unit tests cover every role and message type.
- [x] **1.2 Tables and `live-token`.** 5.4 and 5.6. Done when refusal cases are tested.
- [ ] **1.3 LiveKit transport and join.** Lobby with preview, mic meter, device picker; create, share link, join. Done when two devices on different networks talk.
- [ ] **1.4 Stage.** Grid and speaker views, pin, active speaker, paging (9 phone, 25 desktop), name and network badges, mirror own view only.
- [ ] **1.5 Controls.** Mute, camera, flip camera, speaker output where supported, leave, end for all, keep screen awake.
- [ ] **1.6 Chat, reactions, raise hand.** Saved history, private message to host, host can disable.
- [ ] **1.7 Host tools.** Waiting room, admit all, remove, mute, lock, co-host (`live-admin`).
- [ ] **1.8 Resilience.** Reconnect, new token on full disconnect, low-data mode, clear errors. Done when a 30-second network drop recovers by itself.

Phase gate: 45 minutes, phone plus laptop, no reload; note minutes and data used.

## Phase 2: Classroom, first slice

- [ ] **2.1 Classes.** Create, join by code or link, roster, leave, remove, archive.
- [ ] **2.2 Stream.** Announcements, comments, material links and files (20 MB cap), teacher controls who posts.
- [ ] **2.3 Class ↔ live.** Schedule, "Join live" on the class, members skip the code, add-to-calendar file (`.ics`).
- [ ] **2.4 Consent and privacy.** Update privacy page; recording notice; age question. Under 18 needs verified parent or guardian consent under Nigeria's Data Protection Act s.31. Get this checked by a lawyer before opening classes to minors.

## Phase 3: Presenting → **Lecturer Day**

- [ ] **3.1 Document stage.** PDF and images, presenter controls page, viewers can look back and "return to presenter". Done when a late joiner lands on the right page.
- [ ] **3.2 Pointer and draw** over the document (reuse Studio's annotation code if it fits).
- [ ] **3.3 Screen share (desktop),** with tab audio where the browser allows; one at a time; host can stop it. Hide the button where unsupported and say why.
- [ ] **3.4 Studio presenter** (5.7). Done when the other side sees the scene and the fps test decides honestly. *Built; needs the phone check in PHASE3_STATUS.md.*
- [ ] **3.5 Layouts.** Speaker only, content + speaker, side by side. The presenter picks; viewers may override.
- [ ] **3.6 Recording.** Move the consented local recorder from `call.js`; include the document; save to Library.
- [ ] **3.7 Rehearsal.** Run Part 2 twice. Fix everything that fails.

## Phase 4: Class work

- [ ] **4.1** Assignments: topics, due date, points, attachments, drafts, schedule, reuse.
- [ ] **4.2** Submissions: turn in, unsubmit, late and missing, resubmit after return.
- [ ] **4.3** Grading: queue per assignment, private comments, comment bank, return.
- [ ] **4.4** Rubrics and grade categories.
- [ ] **4.5** Questions and auto-marked quizzes. Answers stay server-side until closed.
- [ ] **4.6** Gradebook, CSV export, to-do list across classes.
- [ ] **4.7** Attendance from live sessions.

## Phase 5: Zoom-level room

- [ ] **5.1** Polls and Q&A with upvotes.
- [ ] **5.2** Whiteboard: shapes, text, sticky notes, export; saved to the class.
- [ ] **5.3** Breakout rooms: one extra LiveKit room each, assignment table, new token to move, host broadcast, timer, return.
- [ ] **5.4** Captions for everyone: each speaker's browser transcribes and sends `cap`. Web Speech support varies and may send audio to the browser maker: say so. Later, on-device Whisper.
- [ ] **5.5** Files in chat, multi-pin, spotlight, focus mode, timer.
- [ ] **5.6** Background blur and images in the room using the existing cutout, tier-gated.
- [ ] **5.7** Transcript download; saved chat; meeting report.
- [ ] **5.8** Security: passcode, suspend all activity, report a person, respect `blocks`.

## Phase 6: Android app

- [ ] **6.1** Native screen share (MediaProjection with a foreground service). First spike: a Capacitor plugin using the LiveKit Android SDK, and test how it coexists with the web room (a second participant identity is one option).
- [ ] **6.2** Keep audio alive in background; ongoing-call notification.
- [ ] **6.3** App links so invites open the app; class notifications.

## Phase 7: Beyond

- [ ] Server recording (paid), webinar mode (few speakers, many viewers), simulcast the room to YouTube.
- [ ] Meeting summary and action items, quiz drafts from materials (teacher approves).
- [ ] Translated captions, similarity check **between class submissions** (not a web plagiarism check), guardian summaries, end-to-end encryption option, iOS app.

---

# 7. Parity catalogue

"Step" says where it is built.

| ID | Feature | Rival | Step |
|---|---|---|---|
| L01 | Instant and scheduled meetings, invite link | Zoom | 1.3, 2.3 |
| L02 | Preview and device check | Zoom | 1.3 |
| L03 | Gallery, speaker, pin | Zoom | 1.4 |
| L04 | Mute, camera, flip, audio output | Zoom | 1.5 |
| L05 | Chat, private chat, saved chat | Zoom | 1.6, 5.7 |
| L06 | Reactions, raise hand | Zoom | 1.6 |
| L07 | Waiting room, lock, remove, mute others, co-host | Zoom | 1.7 |
| L08 | Screen share and shared audio | Zoom | 3.3, 6.1 |
| L09 | Annotation | Zoom | 3.2 |
| L10 | Recording with consent | Zoom | 3.6 |
| L11 | Polls and Q&A | Zoom | 5.1 |
| L12 | Whiteboard | Zoom | 5.2 |
| L13 | Breakout rooms | Zoom | 5.3 |
| L14 | Captions and translated captions | Zoom | 5.4, 7 |
| L15 | File transfer, spotlight, multi-pin | Zoom | 5.5 |
| L16 | Virtual background | Zoom | 5.6 |
| L17 | Passcode, report, suspend | Zoom | 5.8 |
| L18 | Webinar, summaries, encryption | Zoom | 7 |
| C01 | Classes, codes, roster | Classroom | 2.1 |
| C02 | Stream, announcements, comments, materials | Classroom | 2.2 |
| C03 | Topics, assignments, due dates, scheduling, reuse | Classroom | 4.1 |
| C04 | Submissions and status | Classroom | 4.2 |
| C05 | Grading, private comments, comment bank | Classroom | 4.3 |
| C06 | Rubrics, grade categories | Classroom | 4.4 |
| C07 | Questions and quizzes | Classroom | 4.5 |
| C08 | Gradebook, export, to-do | Classroom | 4.6 |
| C09 | Originality reports | Classroom | 7 (narrower) |
| C10 | Guardian summaries | Classroom | 7 |

Not planned: phone dial-in, room hardware (SIP/H.323), Google Docs-style co-editing, school admin consoles.

---

# 8. Where Genesis can beat them

Aims, each with a test. None is proven until measured beside the rival.

| ID | Aim | Test |
|---|---|---|
| B01 | Present from a studio scene inside the call, free | One tap from Studio; no OBS |
| B02 | Readable slides on weak data | 10-page PDF, measure MB and legibility against screen share |
| B03 | Class and live room are one place | Member joins in one tap from the class |
| B04 | Data is visible | Live MB counter and a low-data switch |
| B05 | Recording goes straight into your editor | Record, open, trim, post to class in under 3 minutes |
| B06 | No 40-minute cut-off (Zoom Basic has one) | 60-minute session; bounded by monthly minutes |

---

# 9. Limits, cost, risks

**Free limits (checked 2 January 2027; recheck before relying):**

| Service | Limit |
|---|---|
| LiveKit Cloud Build | 5,000 participant-minutes and 50 GB a month; stops at the limit |
| Supabase Free | 200 Realtime connections, 5 GB transfer, 1 GB storage, 500,000 function calls; may pause after a quiet week |
| Render free web service | Sleeps after 15 minutes idle; about a minute to wake |

What 5,000 minutes means: 2 people for 1 hour = 120 (about 41 such sessions). 30 people for 1 hour = 1,800 (**two full classes a month**). At an assumed 0.8 Mbit/s per viewer, one such class is about 10.8 GB.

When you outgrow it: LiveKit Ship from $50 a month (150,000 minutes), or a second transport on Cloudflare Realtime (1,000 GB free, then $0.05 a GB, more code to write), or self-hosted LiveKit on a server with open UDP.

| Risk | Response |
|---|---|
| Phone overheats or drops frames | Tiers, plain camera fallback, present from a laptop when possible |
| Demo day: database paused or server asleep | Open the app the day before and 10 minutes before |
| Minutes run out | Show usage; end empty rooms automatically |
| Strangers in class | Sign-in, waiting room, lock, reset code |
| Children's data | Step 2.4 before any minors |
| Too much scope | Nothing past Phase 3 before Lecturer Day |

**Decisions for John:** (1) merge `editor` to `main`? (2) Is a laptop available for Lecturer Day? (3) Will any students be under 18? (4) This makes meetings a main product: update `MASTER_ROADMAP.md`.

---

# 10. Sources

- LiveKit pricing: https://micdrop.dev/blog/livekit-pricing , https://pyai.com/blog/pricing/livekit-pricing (third party)
- LiveKit tokens: https://docs.livekit.io/frontends/reference/tokens-grants/ , https://docs.livekit.io/home/server/generating-tokens/
- LiveKit screen share: https://docs.livekit.io/transport/media/screenshare
- Mobile screen capture support: https://caniuse.com/mdn-api_mediadevices_getdisplaymedia
- Cloudflare Realtime pricing: https://developers.cloudflare.com/realtime/sfu/pricing
- Supabase pausing: https://supabase.com/docs/guides/platform/paused-projects ; limits: https://dev.to/nayankyada/supabase-pricing-2026-free-tier-limits-compute-costs-when-to-upgrade-52af (third party)
- Render free services: https://render.com/articles/do-render-apps-sleep-or-have-cold-starts
- Zoom plans: https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0062404
- Classroom guide: https://services.google.com/fh/files/misc/google_classroom_user_guide.pdf
- NDPA 2023: https://ncc.gov.ng/media/801/view
