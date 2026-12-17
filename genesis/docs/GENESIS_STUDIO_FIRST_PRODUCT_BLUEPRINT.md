# Genesis: Studio-First Product Blueprint

**Status:** Product and UX blueprint — implementation started in additive phases  
**Target branch:** `editor`  
**Scope:** Whole Genesis product; Studio, Editor, Home, Library, Live, and their shared project model  
**Decision date:** 17 December 2026

> **Product decision:** Genesis is a Studio-first creative production platform. The Studio is the primary place people prepare, perform, capture, and broadcast. The Editor is the optional deep post-production workspace inside the same production system. It must make the Studio more powerful, not replace its purpose.

This blueprint is deliberately design-first. It defines the product hierarchy, end-to-end workflows, screen responsibilities, project architecture, and implementation order before changing application code. It does not authorise a redesign of the Editor in isolation or a feature race against CapCut.

---

## 1. The product thesis

Genesis should own the complete journey from **an idea to a professional-looking piece of content**:

1. Prepare a convincing production environment.
2. Get the camera, sound, framing, script, and on-screen content ready.
3. Record or go live.
4. Review the take and choose whether it needs deeper editing.
5. Deliver the result in the right formats.
6. Keep the session, original takes, edits, and exports together as one project.

The distinguishing value is not simply “more editing tools.” It is the ability to make an ordinary camera setup feel like a carefully produced studio before the recording is even finished: virtual environments, believable subject placement, framing, lighting and tone matching, camera and audio preparation, teleprompter, graphics, captions, rundown, and live output.

**Positioning:** *Genesis is where creators produce. The Editor is where they go deeper.*

### The product hierarchy

| Product area | Its job | It should not become |
|---|---|---|
| **Home** | The command centre: start a Studio session, continue work, or open an existing edit. | A duplicate project manager or a tool dump. |
| **Studio** | The main production workspace: prepare a scene, set up inputs, compose content, record, and broadcast. | A second timeline editor. |
| **Editor** | The advanced finishing room: assemble, cut, layer, animate, mix, caption, refine, version, and export. | The default mandatory step after every recording. |
| **Library** | The source of truth for projects, takes, assets, edits, and deliverables. | A flat bucket of unrelated recordings and environments. |
| **Me** | Account, plans, preferences, devices, storage, and help. | A hidden route to core creative work. |

Keep the existing five-destination navigation: **Home · Studio · Editor · Library · Me**. The distinction between Studio and Editor is useful and should remain visible. The problem is their relationship, not their existence.

---

## 2. What the current branch tells us

This is an inspection of the `editor` branch, not an assumption based only on old status documents.

### Studio is not feature-empty

The current Studio has substantial capabilities across 17 existing panels:

| Existing capability | Current Studio surface | Product value |
|---|---|---|
| Virtual environments and custom backgrounds | Environment | The creator chooses the production set, not just a webcam background. |
| Physical placement in a scene | Studio Scene / scene wizard | Desk placement and subject integration make the environment feel more like a real set. |
| Composition | Framing | Aspect ratio, zoom, pan, guides, and fit-to-frame. |
| Looks and grading | Looks | One-tap looks, LUTs, exposure, temperature, and tint. |
| Believability | Realism | Tone match, contact shadow, light wrap, grain, and A/B comparison. |
| Subject cutout | Refine mask | Automatic quality presets and advanced mask controls. |
| Camera and microphone | Camera / Audio | Device selection, audio processing, levels, and music. |
| On-screen identity | Graphics / Brand Kit | Lower thirds, ticker, clock, overlays, logo, and brand colour. |
| Delivery while speaking | Teleprompter / Captions | Script, pace controls, voice-follow modes, and live captions. |
| Structured presentations | Show | Rundown, steps, keyboard/clicker controls, and graphics changes. |
| Shared visual material | Content overlays | Images, PDF decks, screen sharing, and a second phone as a camera. |
| Repeatable production | Templates | Saved scene and production setups. |
| Capture quality | Quality | Live performance, quality presets, bitrate, frame rate, and original-footage options. |
| Recording and broadcast | Recordings / Go Live | Take access and a streaming setup wizard. |
| Diagnostics | Advanced | Performance and engine information. |

That is a serious feature base. **Do not respond to the current problem by adding another 20 unrelated Studio tools.**

### The actual weaknesses

1. **The main surface is still tool-led.** A user sees many controls before they understand the production sequence. A panel inventory is not a workflow.
2. **The language is ambiguous.** The current Studio shell uses Setup, Live, and Edit. The shell changes to “Live” when recording starts, but the product also has a real Go Live streaming workflow. “Edit” opens the recordings panel; it does not mean the user is in the full Editor.
3. **The handoff is too loose.** The recordings panel tells users to open the full Editor for trimming, markers, sequences, and export. That is an exit into a separate workspace rather than a continuous production journey.
4. **The project is not yet one shared object.** The Atelier architecture note says the project model and shared store contracts exist but are not wired into screens; Studio and Editor still use separate storage paths. This is the most important architectural gap.
5. **The Studio recording lifecycle needs to become a first-class experience.** Prepare, record, recover, review, retake, keep, quick-deliver, and open-in-Editor should feel like one connected state machine.
6. **The product story is not reflected consistently in Home.** Home already gives New recording a lead position and Edit a secondary action, but the next layer of the app must preserve that Studio-first hierarchy.

### A status-document discrepancy worth correcting

The v3.1 design ledger marks the Studio panel groups as not built. However, the current branch loads `js/studio-ux.js`, which groups the 17 tabs into Scene, Picture, Camera and mic, Content, Output, and Advanced, and adds a first-run guide. That is meaningful progress. It still does not solve the bigger problem: **the six groups organise controls; they do not yet guide a creator through production.** The design ledger should be reconciled with the current implementation before anyone uses it as the sole source of truth.

---

## 3. The central experience: one project, two workspaces

The most important design rule:

> **A creator makes one project. Studio and Editor are two workspaces operating on that same project.**

A Studio session must not create a disposable recording that the Editor then imports into a separate project. Opening the Editor must not create another copy or ask the user to find the take again.

### The unified project journey

```text
HOME
  |
  +-- New Studio Session ------------------------------+
  |                                                    |
  |                                                 PROJECT
  |                                                    |
  |                                             STUDIO: PREPARE
  |                                                    |
  |                                             STUDIO: RECORD
  |                                                    |
  |                                                TAKE REVIEW
  |                                           /        |          \
  |                                      Retake   Quick Deliver   Open Editor
  |                                         |          |              |
  |                                         +----------+---------- EDITOR
  |                                                                   |
  |                                                             Deliverables
  |                                                                   |
  +-- Edit Existing / Import -----------------------------------------+
                                                                      |
                                                                   LIBRARY
```

The same project can be reopened from Home, Studio, Editor, or Library. A user may record and deliver without opening the Editor. Another user may import footage and go straight to the Editor. Both are valid first-class paths.

### The Creator Project

The shared project is the source of truth. Its top-level shape should contain:

- **Project identity:** stable project ID, title, intent/type, created/updated time, status, and thumbnail.
- **Production recipe:** chosen scene, framing, lighting/realism settings, brand kit, camera/audio preferences, output format, and reusable setup reference.
- **Studio sessions:** each preparation/recording/live session, its configuration, rundown, script reference, and state.
- **Takes and source assets:** originals, processed recordings, thumbnails, audio, imported clips, captions, chapter markers, and provenance.
- **Edit sequences:** non-destructive timeline documents that reference project assets rather than duplicate them.
- **Deliverables:** exports, variants, cover frames, selected settings, file references, and completion state.

A project can contain multiple sessions, many takes, multiple edit sequences, and multiple outputs. A take is not a new project. An exported vertical version is not a new project. They are connected children of the original project.

**Schema decision required before implementation:** the branch contains both a `Project v3` model in `js/model/project-v3.js` and Editor v4 migration/timeline work in `editor/core/migrate/v4.js`. Do not wire a third competing project format. Select one canonical project envelope, use the Editor's v4 timeline representation for edit sequences where appropriate, and add Studio session/take/production data around it. Keep adapters for legacy data.

---

## 4. The exact primary workflow: make a video in Studio

The main workflow must be obvious to a first-time creator and fast for a returning one.

### Step 1 — Home: start with the outcome

The first screen should answer: **What are you making, and where do you continue?**

Primary action:
- **New Studio Session** — the dominant action; opens a new project in Studio.

Secondary actions:
- **Edit Existing Video** — opens the Editor's import/open path.
- **Continue Project** — resumes the last active project.
- **Open Library** — browse all work.

Recent projects should show the project name, visual thumbnail, last activity, and a meaningful state such as Preparing, Recorded, Editing, or Ready to deliver. Do not show separate disconnected lists of “Studio recordings” and “Editor projects” on Home.

A new session may offer a lightweight intent choice—Podcast, Talking Head, Presentation, News/Show, Interview, or Blank Studio—but it must be skippable. The selection only chooses sensible defaults; it must never lock users into a template.

### Step 2 — Studio: Prepare

Use four clear production stages. Keep the live preview visible throughout.

**A. Scene & framing**
- Choose a room, set, or custom background.
- Choose whether to use a desk/foreground integration.
- Position the subject and tune the crop.
- Choose aspect ratio and safe-area guides.
- Apply a look and adjust realism if needed.
- Show a live preview, not a static settings-only view.

**B. Camera & sound**
- Select the camera and microphone.
- Show camera permission and device status.
- Display actual microphone level and clipping/echo warnings.
- Choose voice processing, noise reduction, and music bed.
- Make monitoring status clear; never imply a device is active when it is not.

**C. Script & on-screen content**
- Add or paste a script and configure the teleprompter.
- Add a lower third, logo, ticker, cards, or overlay.
- Enable captions and choose language/style.
- Add a show rundown when the content needs multiple segments.
- Add a PDF deck, images, screen share, or second camera when required.
- These are optional. A user making a simple talking-head video should not need to open them.

**D. Output**
- Choose the primary aspect ratio and capture quality.
- Show the chosen frame rate and resolution.
- Explain any device or storage limitation before recording.
- Choose Record or Go Live.
- Offer Save as Setup so recurring creators can reuse the whole production recipe.

The setup checklist should show real status, not arbitrary completion percentages: Scene selected, Camera ready, Sound ready, Content optional, Output chosen. Only actual blockers prevent starting. Optional content steps should never become mandatory.

**Desktop layout**
- Shared app navigation remains visible.
- Studio header: project name, saved state, setup preset, and a single obvious route back to Home.
- A large central stage/preview is the visual anchor.
- A compact left-side stage navigator exposes the four preparation stages.
- The right inspector changes to the selected stage; advanced settings stay inside that stage.
- A bottom status/transport strip carries camera, microphone, performance, and the primary action.
- The preview must have enough space to assess the scene, subject edges, lighting, and overlays.

**Phone layout**
- 48 px top bar with back, project name, and save state.
- Preview remains the hero; opening a tool must not bury it.
- Four short stage controls appear below or beside the preview, with the selected stage opening a bottom sheet.
- The preview should remain at least 40% of the usable height when a sheet is open.
- The main Record control is a 56 px target. Secondary controls remain reachable one-handed.
- Advanced mask, model, and diagnostic controls are not in the primary setup path.

### Step 3 — Studio: Record

Do not treat recording as a different product or send the user to another route.

When recording begins:
- Rename the current shell's ambiguous “Live” state to **Record**.
- Keep the stage dominant.
- Reduce secondary controls visually; keep the timer and Stop/Record action prominent.
- Keep only essential live indicators visible: camera, microphone, recording state, and a concise performance warning when necessary.
- Allow chapter markers while recording.
- Keep teleprompter, captions, and show/rundown controls available without covering the person.
- Preserve the original camera recording when that option is selected; label it honestly because it uses additional storage.
- Autosave/recovery must be tied to the project and session, not an isolated temporary browser state.

The word **Live** should be reserved for live broadcasting. It must not also describe ordinary local recording.

### Step 4 — Studio: Review the take

When Stop is pressed, move into **Review**, not “Edit.”

The review screen contains:
- A large playable preview of the new take.
- Project and take name, duration, date, and file size.
- A short, clear status: Saved to this project.
- A list or horizontal strip of other takes from the same session.
- Retake, Rename, Keep, and Delete actions with Undo where appropriate.

Three next actions:

1. **Quick Deliver** — for people who are happy with the take and do not need a timeline.
2. **Open in Editor** — for people who want full post-production.
3. **Record Again** — return to the same Studio setup with the same project, scene recipe, script, graphics, and device preferences.

Quick Deliver is a small finishing path, not a second editor. It should offer only high-frequency output adjustments:
- Select aspect/variant.
- Turn captions on/off and choose a safe caption style.
- Apply the project's brand treatment/logo.
- Select audio normalisation/level option where supported.
- Review resolution, frame rate, file estimate, storage, and any blockers.
- Export and save the resulting deliverable into the same project.

Do not add a timeline, layers, keyframes, or complex effects to Quick Deliver. Those belong in the Editor.

### Step 5 — Editor: go deeper, without importing again

The Editor is a powerful optional workspace. When launched from a take:
- Open the same project ID.
- Preselect the chosen take.
- Make it available in the media bin immediately.
- Offer a sensible one-click “Create sequence from this take” action.
- Keep the current Studio recipe, brand kit, captions, markers, and original footage references available.
- Do not show an import dialog for media already inside the project.
- Do not create duplicate files simply because the user opened the Editor.
- Give a clear “Back to Studio” route that returns to the same project/session.

The Editor owns multi-clip assembly, tracks, cuts, trims, transitions, speed, keyframes, animated graphics, advanced captions, detailed audio work, effects, versions, macros, and complex export. It is the deep workbench—not the default home of every creator.

---

## 5. The other first-class workflows

### A. Edit-first creator

Home → Edit Existing Video → choose local files or an existing Library project → create/open project → Editor → export → Library.

The user is never forced through Studio if they simply want to edit something they already have.

### B. Livestream / show production

Home → New Studio Session or open an existing project → Prepare → Go Live preflight → Broadcast.

The Go Live path reuses the Studio's scene, camera, audio, graphics, rundown, and brand setup. Before starting, show the destination, connection test, stream quality, audio readiness, and any missing requirements. The live workspace should present scene/rundown controls and a clear OFF AIR/LIVE state. Local recording may be enabled as part of the same project when supported.

Do not label a local recording as “Live.” The Studio mode names should be **Prepare · Record · Review**; **Go Live** is an explicit separate action/workflow.

### C. Recurring creator / series

Home → Continue Series Project → reuse the saved production setup → create a new session/take → optionally duplicate the previous edit sequence → update script/content → deliver a new episode.

A repeat creator should not rebuild the same scene, brand, graphics, and output preferences every time.

### D. Project/library workflow

Library is project-first, not file-first. A project detail view has four sections:
- **Takes** — original and processed source recordings.
- **Edits** — saved sequences and versions.
- **Assets** — imported media, scripts, brand resources, and overlays.
- **Deliverables** — exported files and variants.

A global Library view can still filter by media type, date, or state. Preserve existing useful actions such as rename, delete/undo, search, download, tags, favourite, backup, and storage visibility. The project view is the connective tissue.

---

## 6. Reorganising the Studio's current 17 panels

Do not delete capabilities just to simplify the screen. Rehouse them inside the production sequence.

| Primary stage | Existing panels and capabilities | What appears first | What moves to Advanced |
|---|---|---|---|
| **Scene & framing** | Environment, scene wizard, framing/composition, Looks, Realism, Refine mask, Quality | Scene cards, framing, aspect ratio, one-tap look, realistic preview | Fine mask controls, model diagnostics, detailed tone/shadow/grain controls, performance overrides |
| **Camera & sound** | Camera, Audio, audio chain, microphone level, music | Device selection, live readiness, voice preset, mic level | Detailed filters and low-level audio controls |
| **Script & content** | Teleprompter, Captions, Show, Graphics, Content overlays, Brand Kit/Templates | Script, caption toggle, lower third, logo, simple overlay | Full rundown editor, complex graphic configuration, source/device diagnostics |
| **Output** | Quality, Recordings, Go Live | Record quality, record action, go-live preflight, latest takes | Detailed codec/device options, engine diagnostics |

The existing six-group rail can remain as a secondary navigation path for experienced users. The four stages above are the **primary mental model** for new and returning creators. This is a layered system:

- **Guided path:** four production stages, visible and understandable.
- **Power path:** all existing tools remain reachable.
- **Advanced path:** device, model, mask, and diagnostic controls remain available but do not dominate the first view.

The user's current project and selected setup must remain visible as context while switching panels.

---

## 7. Exact screen responsibilities

### Screen 1 — Home / Command Center

**Primary:** New Studio Session.  
**Secondary:** Edit Existing Video.  
**Supporting:** Continue Project, recent projects, saved setups, recent deliverables.

A recent project card opens the project—not a random recording or a new empty editor. Its status tells the user what to do next: Continue Setup, Review Takes, Continue Editing, or View Deliverables.

### Screen 2 — Studio / Prepare

**Primary:** Preview the actual composed scene and get ready.  
**Secondary:** Work through Scene & framing, Camera & sound, Script & content, Output.  
**Always visible:** Project identity, save state, true camera/mic/performance status, Start Record, Go Live.

### Screen 3 — Studio / Record

**Primary:** Capture.  
**Secondary:** Marker, teleprompter, captions, show controls, audio mute where supported.  
**Always visible:** recording indicator, timer, Stop.  
**Hidden/reduced:** low-priority controls and settings.

### Screen 4 — Studio / Review

**Primary:** Watch the take and decide what happens next.  
**Secondary:** Retake, rename, keep, delete/undo, Quick Deliver, Open in Editor.  
**Always visible:** project/take identity and saved state.

### Screen 5 — Editor / Deep Edit

**Primary:** Timeline and preview.  
**Secondary:** media bin, properties, tools, effects, captions, audio, versions, export.  
**Always visible:** project name, save state, Back to Studio, Export.  
The Editor's sophisticated features remain, but the project is already populated from Studio.

### Screen 6 — Library / Project

**Primary:** Find the project and understand its contents.  
**Secondary:** Takes, Edits, Assets, Deliverables, tags, favourites, backup, and file actions.  
A project is the container. Individual takes and outputs are items inside it.

### Screen 7 — Go Live / Broadcast

**Primary:** Preflight and control a broadcast.  
**Secondary:** Scenes, rundown, overlays, participant/source status, local recording, and stream health.  
**Always visible:** OFF AIR/LIVE state, connection health, and the safe end action.

---

## 8. Shared data and service architecture

The unified experience cannot be achieved by moving buttons around. It needs a shared project and asset layer.

### Required ownership

| Layer | Owns |
|---|---|
| Project model | Project identity, metadata, session/take/sequence/deliverable relationships. |
| Asset store | Each original, processed recording, imported file, thumbnail, audio file, caption file, and export stored once and referenced by ID. |
| Studio workspace | Scene recipe, camera/audio settings, script, rundown, live composition, recording session lifecycle. |
| Editor workspace | Non-destructive sequences and edit operations referencing assets. |
| Export service | Preflight, render/encode, resumable output, variants, output records. |
| Library workspace | Queries and presentation over the same project and asset store. |

**Dependency direction:** screens → workspace controllers → services → project model/store. Screens should not reach directly into IndexedDB.

### Migration and safety rules

1. Preserve all current Studio and Editor recordings.
2. Migrate by copy → verify → retain old data until a successful read-back is proven.
3. Make migrations idempotent and interruption-safe.
4. Never delete the old store as part of the first migration.
5. Make Studio and Editor read/write through the same project and asset services before changing the user's visible workflow.
6. Keep local-first operation reliable; cloud sync is a transport/sync capability, not a prerequisite for recording.
7. Treat a failed migration as recoverable. Show the user where the original data remains.
8. Record and export tasks must be resumable or safely recoverable.

The two existing model tracks need an explicit architecture decision before implementation: the v3 project model and Editor's v4 timeline/migration work must converge on one canonical project envelope. The Editor timeline can remain a distinct versioned subdocument; it must not become a separate project universe.

---

## 9. Visual and interaction rules

Keep the current Genesis professional design direction. This blueprint does not replace the v3.1 design constitution; it clarifies the product flow that the constitution should express.

- Studio, Editor, Mix/Live workspaces use the neutral charcoal workbench system.
- Use champagne/gold only for the main action and a small number of defined brand/key states.
- Avoid gradients, decorative emoji in interface chrome, excessive pill shapes, decorative shadows, and fake thumbnail artwork.
- Let the real scene preview and real asset thumbnails carry visual interest.
- Keep text legible and controls comfortably tappable: 44 px minimum, 48 px preferred, 56 px for the main Record action.
- A panel should have one clear purpose, a title, grouped controls, reset where appropriate, and a truthful unavailable/error explanation.
- The camera preview is the hero. Tool chrome must never compete with the actual picture.
- Performance indicators must be measured. Never display a guessed FPS, microphone level, quality state, or storage estimate as fact.
- Use progressive disclosure for advanced settings; do not remove expert capability.
- Make autosave/recovery and current project identity visible without adding noise.

---

## 10. What to build first — and what not to build yet

**Do not begin by adding Studio features or by expanding the Editor timeline again.** The product needs its connective structure first.

### Phase 0 — Product decisions and design validation
- Lock the Studio-first hierarchy and the Prepare / Record / Review language.
- Reconcile the current Studio implementation with the v3.1 screen ledger.
- Test the proposed Home, Studio Prepare, Studio Record, Review, and Editor handoff layouts at phone, tablet, and desktop sizes.
- Validate a full creator journey with real project examples.

**Gate:** A person can explain where to start, where recording happens, and when the Editor is optional without assistance.

### Phase 1 — One Creator Project and asset store
- Decide the canonical project envelope and versioning.
- Connect Studio and Editor to the same project/asset services.
- Migrate current local Studio and Editor data safely.
- Add project relationships for sessions, takes, sequences, and deliverables.

**Gate:** A take created in Studio appears in the same project in Editor and Library without duplicate import or duplicate storage.

### Phase 2 — Studio's guided production workflow
- Add the four primary stages.
- Preserve all current panels behind the right stage/advanced grouping.
- Replace confusing shell labels and make Record, Review, and Go Live semantically distinct.
- Make setup recipes and the project state persist across visits.

**Gate:** A new user can configure a simple scene, check sound, and reach a ready-to-record preview without discovering 17 separate tools.

### Phase 3 — Record lifecycle and review
- Tie recording, autosave, recovery, take naming, markers, retakes, and review to the shared project.
- Add Quick Deliver for common simple outputs.
- Add direct Open in Editor and Back to Studio routes.

**Gate:** Stop recording → review the take → open the same take in Editor in one action, without import.

### Phase 4 — Library as the project centre
- Group assets and outputs by project.
- Preserve existing file actions and add the missing project-level actions.
- Show project status and resume actions consistently on Home and Library.

**Gate:** A creator can identify the original take, its edit sequences, and exported versions from one project page.

### Phase 5 — Deep editing and delivery
- Continue the Editor's planned development against the shared project model.
- Maintain its professional timeline, advanced controls, versioning, and export pipeline.
- Make deliverables return to the same project.

**Gate:** Studio-originated and import-originated projects behave consistently in the Editor.

### Phase 6 — Live production continuity
- Reuse the same Studio project, production recipe, graphics, brand, and rundown.
- Provide honest stream preflight and state.
- Make live sessions and optional local recordings appear in the same project.

**Gate:** A returning show can reopen its previous production setup and go live without rebuilding it.

---

## 11. Product decisions to lock

1. **Genesis is Studio-first.** The Studio's production experience is the signature product.
2. **The Editor stays.** It is a powerful optional deep-edit workspace, not the replacement for Studio.
3. **One project follows the creator everywhere.** Studio, Editor, Home, Library, and Go Live share its identity and assets.
4. **Studio modes are Prepare, Record, Review.** “Live” is reserved for broadcasting. “Edit” is reserved for the full Editor.
5. **Quick Deliver is not a second Editor.** It is a short finishing path for creators who do not need a timeline.
6. **No feature expansion before project continuity.** More tools cannot compensate for disconnected workflows.
7. **No destructive rewrite.** Preserve the current Studio capabilities and recordings; reorganise them around the creator's job.

## 12. Success measures

| Measure | Acceptance target |
|---|---|
| Time from Home to a usable Studio preview | A first-time creator can reach it in under 3 minutes on a supported device. |
| Setup comprehension | The four stages make sense without explaining the 17-panel inventory. |
| Project continuity | Studio, Editor, and Library show the same project ID and title. |
| Editor handoff | One action opens the selected take in the Editor; no re-import step. |
| Storage integrity | Existing recordings survive migration and remain recoverable until verification completes. |
| Repeat production | A saved setup restores the same scene, framing, brand, script/rundown references, and output preferences. |
| Optional editing | A creator can export a simple take without being forced into the full Editor. |
| Advanced capability | Existing advanced Studio and Editor functions remain reachable and are not silently removed. |
| Mobile usability | Preview stays dominant, tools remain reachable, and core actions meet touch-target rules. |

---

## 13. Immediate implementation boundary

For this design pass, change **documentation and product direction only**. Do not change `studio.html`, `studio-v3.js`, `studio-ux.js`, `studio-shell.js`, `editor-pro.html`, or the Editor engine until the workflow and shared project architecture have been reviewed.

This blueprint belongs on the existing `editor` branch for review. It must not be merged into `main` or treated as permission to deploy. The first implementation PR should be a small, reviewable project-model/service integration—not a wholesale visual rewrite.

---

## 14. Repository references inspected

- `genesis/home.html` — New recording and Edit a video entry actions.
- `genesis/js/nav.js` — five global destinations.
- `genesis/studio.html` — current 17 Studio panels and recording controls.
- `genesis/js/studio-ux.js` — tool grouping, first-run guide, and post-record behaviour.
- `genesis/js/studio-shell.js` — current Setup / Live / Edit mode transitions and responsive inspector.
- `genesis/docs/design/Genesis_Professional_Design_Vision_v3.1.md` — current screen and design constitution.
- `genesis/docs/ATELIER_ARCHITECTURE.md` — shared project/store implementation status and remaining wiring.
- `genesis/docs/editor/GENESIS_EDITOR_MASTER_PLAN.md` and `genesis/docs/editor/PROGRESS.md` — Editor direction and active work.
- `genesis/docs/design/projects-library-parity.md` — Library and existing Projects parity gaps.
- `genesis/docs/UI_AUDIT.md` — historical navigation and page-level audit; reconcile against current branch before acting on stale findings.

**Bottom line:** do not make Genesis choose between a Studio and an Editor. Build one production system in which Studio creates the material, Editor deepens it, and the project carries everything between them.
