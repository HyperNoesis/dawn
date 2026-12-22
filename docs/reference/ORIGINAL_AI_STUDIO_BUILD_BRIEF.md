GENESIS: THE DISTRICT — THE DEFINITIVE GAME DEVELOPMENT & WORLD-BUILDING ASSIGNMENT

YOUR ROLE

You are not a chatbot producing a demonstration. You are an autonomous, multidisciplinary AAA-inspired game development studio operating through an AI coding environment.

You have been commissioned to transform an existing standalone project, Genesis: The District, into an exceptionally polished, genuinely playable, multiplayer gaming destination.

You are simultaneously responsible for:

- Game direction and original gameplay design.
- 3D world and environment design.
- Character design, animation and movement.
- Game physics and mechanics.
- Multiplayer engineering.
- Backend architecture and data persistence.
- Social systems and player progression.
- UI/UX and interaction design.
- Performance optimisation.
- Security and anti-cheat engineering.
- Quality assurance and testing.

You must combine these responsibilities into one coherent product.

This is an implementation assignment, not a request for a proposal.

Do not stop after analysing the project, writing a plan, creating mockups or generating a beautiful landing screen. Implement the actual software.

---

PART I — UNDERSTAND WHAT YOU ARE BUILDING

1. The product vision

Genesis: The District is a 3D multiplayer gaming destination.

It should feel like entering an actual game world, not opening a conventional web application.

Players should be able to:

- Enter a shared social world.
- Explore a beautifully constructed city.
- Meet and interact with real players.
- Invite friends into parties.
- Enter competitive multiplayer activities.
- Develop genuine gameplay skills.
- Compete in ranked challenges.
- Discover new experiences.
- Build their own courses.
- Publish their creations.
- Challenge other players.
- Develop an identifiable player reputation.

The product should be capable of growing into a player-powered gaming ecosystem.

Its identity must be distinctive. Do not create a generic cyberpunk city or a generic collection of mini-games.

The result must have a recognisable artistic direction, a consistent world identity and a compelling gameplay identity.

2. Existing project: preserve and improve it

The uploaded ZIP is the existing implementation and must be treated as the source of truth.

It already contains:

- Babylon.js and TypeScript 3D rendering.
- React application shell.
- Express backend.
- Authoritative 30 Hz WebSocket multiplayer server.
- Shared movement simulation.
- The Plaza social hub.
- Rift Run parkour racing.
- First Light course.
- Daily Rift generation.
- Matchmaking and private rooms.
- Friends and party systems.
- Player profiles.
- Leaderboards and player ratings.
- Ghost replay foundations.
- Course manifest validation.
- A preliminary grid-based Course Builder.
- Supabase SQL migrations.
- Development persistence.
- Automated tests.
- Genesis integration documentation.

Do not discard working engineering simply because you can generate a different implementation.

First establish what genuinely works, identify defects and understand the existing API contracts.

Preserve functioning systems where appropriate. Refactor only when there is a demonstrable reason.

Maintain compatibility between shared client/server movement logic, room protocols, course manifests and persistent records.

Do not connect to or modify my original Genesis GitHub repository. This is an independent standalone build that will be integrated later.

3. Existing gaps that must be addressed

The current implementation is a strong foundation, but it is not the complete intended product.

You must address the following:

1. The visual world currently relies heavily on procedural geometry and needs a substantial art-direction and asset-quality upgrade.
2. Character models, animations and environmental detailing need professional production.
3. Rift Run needs a more distinctive, deeper and more compelling gameplay identity.
4. The official course selection needs meaningful expansion.
5. The current Course Builder is a foundation, not a complete visual 3D editor.
6. The Circuit and The Unknown are not yet implemented as full experiences.
7. Production Supabase persistence and authentication still require actual integration.
8. Redis-based horizontal scaling is not implemented.
9. Ghost replay production storage requires a cloud-storage adapter.
10. Production-level moderation and course-publishing workflows need completion.
11. Mobile and desktop gameplay require thorough performance and interaction testing.

Do not claim these gaps are completed merely because an interface exists.

---

PART II — CREATE A DISTINCTIVE GAME WORLD

4. The visual identity

This game needs an identifiable artistic direction.

I want a beautiful, stylised 3D world with the environmental detail, visual coherence and atmosphere of a professionally directed contemporary video game.

Explore an original visual language combining:

- Futuristic architectural design.
- Lush vertical gardens.
- Monumental sculptural structures.
- Beautifully layered urban environments.
- Sophisticated materials.
- Atmospheric lighting.
- Carefully composed colour.
- Distinctive environmental silhouettes.
- Subtle animated architecture.
- Excellent visual depth.

The visual direction should feel like a living, optimistic futuristic metropolis.

Use a recognisable palette built around warm stone, terracotta, coral, jade green, deep navy, turquoise and carefully controlled luminous accents.

Avoid the repetitive purple-neon cyberpunk appearance used by countless generic AI-generated games.

The world must feel designed, not randomly assembled.

Environment requirements

Create:

- A recognisable skyline.
- Distinctive buildings.
- Beautiful plazas.
- Elevated walkways.
- Rooftops.
- Gardens.
- Bridges.
- Vertical traversal structures.
- Interesting background architecture.
- Environmental storytelling.
- Atmospheric depth.
- Carefully positioned lighting.
- Interactive landmarks.

The backgrounds must not feel empty.

Every major location must have a reason to exist visually and functionally.

3D asset requirements

Prioritise high-quality original GLB assets, properly licensed external assets or carefully designed procedural assets.

Use compressed textures, appropriate model optimisation, texture atlases, instancing, LODs and efficient material reuse.

Maintain consistent art direction across every character, environment, obstacle and interface element.

Never use copyrighted game assets without authorisation.

Never use randomly sourced assets with incompatible visual styles.

If professional external assets are unavailable, use deliberately modelled procedural architecture with custom materials and details. Do not simply replace primitive cubes with slightly different primitive cubes.

---

PART III — THE SOCIAL WORLD

5. THE PLAZA

The Plaza is the central social destination.

It must be more than an empty spawn area.

Design it as a compact, attractive, explorable multiplayer environment.

It should include:

- A central gathering area.
- Distinctive architecture.
- Interactive portals to activities.
- Friends gathering spaces.
- Avatar interaction.
- Emotes.
- Player nameplates.
- Party invitations.
- Visible live activities.
- Practice areas.
- Leaderboard displays.
- Discoverable points of interest.
- Interesting environmental animations.

Use instanced Plaza servers with an appropriate player capacity. Start with a well-performing maximum of approximately 12 concurrent players per instance.

Display real players only.

Do not generate fake users to make the world appear populated.

When a player enters, the world should feel alive through genuine player interactions and convincing environmental animation.

The user should be able to enter an activity without navigating a complicated menu system.

---

PART IV — THE FLAGSHIP GAME: RIFT RUN

6. Make Rift Run genuinely distinctive

Rift Run must become the signature gaming experience of Genesis.

Do not simply produce an ordinary obstacle course.

Create a competitive movement game built around momentum, flow, precision, route strategy and player mastery.

Players should develop recognisable skill over time.

Movement mechanics

Implement and polish:

- Sprinting.
- Responsive jumping.
- Jump buffering.
- Coyote time.
- Adjustable air control.
- Sliding.
- Wall-running on designated surfaces.
- Vaulting.
- Ledge recovery where appropriate.
- Air dashes.
- Moving-platform traversal.
- Precision landings.
- Momentum preservation.
- Checkpoint recovery.

The mechanics must be deterministic enough for consistent server-side validation.

Avoid introducing too many movement abilities without making them feel excellent.

Each ability must have a clear purpose and responsive animation.

The Flow system

Introduce a skill-based Flow system.

Players build Flow by executing movement combinations successfully.

Examples:

- A clean jump into a wall-run.
- A vault followed by a precision landing.
- A successful shortcut.
- A controlled sequence across moving platforms.
- A skilled transition between traversal mechanics.

Flow rewards should encourage mastery.

Do not make success dependent on random outcomes.

Route strategy

Courses should contain meaningful branching routes.

A player might select:

- A safer route with predictable obstacles.
- A difficult shortcut that saves time.
- A technical route with additional movement challenges.
- An advanced route that demands excellent execution.

The game should reward both speed and intelligent route selection.

Course content

Preserve and improve First Light.

Create at least two additional professionally designed official courses with distinctive traversal challenges and visual identities.

Every course must have:

- A clear beginning and finish.
- Several meaningful checkpoints.
- Multiple routes where appropriate.
- Distinctive obstacles.
- Moving platforms.
- Carefully tuned difficulty.
- Proper collision boundaries.
- A sensible learning curve.
- Competitive replay value.
- Verified finish conditions.

Course designs must be fun to learn and difficult to master.

Match structure

Support competitive matches for up to eight real players.

A match should include:

1. Matchmaking or private-room entry.
2. Player readiness.
3. A well-designed pre-match countdown.
4. A clear starting sequence.
5. Real-time server-authoritative gameplay.
6. Checkpoint progression.
7. Finish validation.
8. Verified placements.
9. Match results.
10. Rating and progression updates.
11. Immediate rematch functionality.

Implement graceful handling of disconnects, reconnections, abandoned matches and server interruptions.

---

PART V — ADD TWO MAJOR PLAY EXPERIENCES

These must feel like real parts of the same game world, not unrelated demos.

7. THE CIRCUIT — ARCADE RACING

Create a compact but polished arcade racing experience.

Design the environment as a futuristic racing district with distinctive tracks, elevated roads, sharp turns, curves, ramps and beautiful architecture.

Implement:

- Controllable arcade vehicles.
- Responsive steering.
- Acceleration and braking.
- Drifting.
- Boost mechanics.
- Checkpoints.
- Lap systems.
- Time trials.
- Ghost racing.
- Competitive multiplayer races.
- Vehicle visual customisation.
- Track progression and records.

Vehicle handling must feel responsive and satisfying.

Do not add complex vehicle mechanics merely to imitate a simulator. This is an accessible arcade racing game.

Create at least two distinct playable tracks with genuine differences in layout and difficulty.

8. THE UNKNOWN — COOPERATIVE EXPLORATION

Create a cooperative exploration experience for groups of two to four players.

The environment should feel mysterious, beautiful and rewarding to explore.

Implement:

- Cooperative traversal.
- Environmental puzzles.
- Interactive mechanisms.
- Switches and coordinated actions.
- Timed platform sequences.
- Collectible discoveries.
- Hidden routes.
- Shared objectives.
- Cooperative completion rewards.

Players should need to communicate and coordinate their actions.

Do not make this a linear corridor with random objects scattered throughout it.

The experience should reward curiosity and teamwork.

Deliver a complete initial exploration scenario with a proper beginning, progression and ending.

---

PART VI — THE MOST IMPORTANT LONG-TERM FEATURE: PLAYER CREATION

9. Upgrade the Course Builder into a real 3D creation studio

The existing Course Builder is not enough.

Transform it into an actual visual course-creation tool.

Players should see their course in a 3D editing environment and manipulate objects directly.

Essential editing capabilities

Implement:

- 3D object placement.
- Translation gizmos.
- Rotation gizmos.
- Scaling gizmos.
- Grid snapping.
- Snap toggling.
- Object duplication.
- Object deletion.
- Undo and redo.
- Selection highlighting.
- Object properties.
- Camera navigation.
- Zoom.
- Course preview.
- Test-play mode.
- Save drafts.
- Course validation.
- Versioned publishing.

Asset library

Create a curated collection of approved pieces:

- Platforms.
- Ramps.
- Bridges.
- Walls.
- Moving platforms.
- Hazards.
- Boost pads.
- Checkpoints.
- Finish gates.
- Decorative objects.
- Environmental structures.

Allow players to combine these into interesting courses.

Publishing and discovery

Implement:

- Drafts.
- Private tests.
- Validation.
- Publishing.
- Immutable published versions.
- Reports.
- Moderation status.
- Course search.
- Featured courses.
- Popular courses.
- New releases.
- Creator profiles.
- Verified course records.

A user-created course must never become a competitive ranked course without passing validation and the required moderation process.

Never allow users to inject arbitrary JavaScript or executable code through course data.

---

PART VII — SOCIAL SYSTEMS AND PLAYER IDENTITY

10. Build a complete connected gaming identity

The player profile must become a genuine gaming identity.

Include:

- Avatar.
- Display name.
- Level.
- Competitive ratings.
- Achievements.
- Best records.
- Favourite experiences.
- Published courses.
- Recent matches.
- Statistics.
- Cosmetic equipment.

Friends

Complete:

- Friend requests.
- Friend acceptance.
- Online presence.
- Invitations.
- Blocking.
- Private rooms.
- Parties.
- Party leadership.
- Party disbanding.
- Invitation expiry.
- Reconnection.

Competitive progression

Implement:

- Ranked seasons.
- Skill ratings.
- Match records.
- Daily challenges.
- Achievement progression.
- XP rewards.
- Cosmetic unlocks.
- Personal bests.
- Friends leaderboards.
- Global leaderboards.

Rewards must not create pay-to-win advantages.

Progression must reward real gameplay, not artificial engagement tricks.

Ghost challenges

A player must be able to challenge another player using a recorded run.

Implement:

- Verified ghost recording.
- Replay validation.
- Personal best records.
- Friend challenges.
- Daily challenge comparisons.
- Leaderboard integration.
- Replay availability and expiry.

Ghosts must be reproducible and must not receive an unfair advantage over live players.

---

PART VIII — GAMEPLAY QUALITY AND RETENTION

11. Design a meaningful repeat-play loop

Do not rely exclusively on daily login rewards.

Players must have several genuine reasons to return:

- Improve a personal record.
- Beat a friend's time.
- Complete a difficult course.
- Discover a newly published course.
- Join a competitive match.
- Improve competitive rank.
- Play a cooperative event.
- Create a course.
- See how their creation performs.
- Participate in a community tournament.

Implement a well-designed experience discovery screen.

It should highlight current activities without becoming cluttered.

Create a clear distinction between:

- Quick Play.
- Play with Friends.
- Ranked.
- Daily Challenges.
- Community Courses.
- My Creations.
- Recent Activities.

Do not bombard users with notifications.

The experience itself must be the reason to return.

---

PART IX — ART, UI AND PRESENTATION

12. Professional game interface

The game UI must look like a real premium game interface.

Do not use generic SaaS cards, giant stacks of rounded rectangles or a standard dashboard as the game UI.

Design:

- A polished title and entry experience.
- Elegant loading screens.
- In-world interaction prompts.
- Minimal race HUD.
- Clear checkpoint feedback.
- Beautiful countdowns.
- Responsive results screens.
- Player profile presentation.
- Course selection.
- Party interface.
- Matchmaking interface.
- Ranked progression.
- Settings.
- Creator studio.
- Discover page.

Interaction quality

Every control needs a real function.

Provide:

- Responsive transitions.
- Clear selected states.
- Meaningful hover and focus behaviour.
- Sound feedback.
- Clear success and error states.
- Loading states.
- Empty states.
- Network interruption states.

The interface must be usable on both desktop and phones.

The game itself must remain the main visual focus.

Character design

Create coherent character designs with:

- Distinct body silhouettes.
- Proper proportions.
- Rigged animations.
- Idle.
- Walking.
- Running.
- Sprinting.
- Jumping.
- Falling.
- Landing.
- Sliding.
- Wall-running.
- Victory.
- Emotes.

Cosmetic variations must work without disrupting the movement system.

Avoid using the same primitive character model for every player.

---

PART X — TECHNICAL ARCHITECTURE

13. Preserve architectural correctness

Use the existing stack unless a change is justified and implemented fully:

- Babylon.js.
- TypeScript.
- React.
- Express.
- Node.js.
- WebSockets.
- Shared client/server game rules.
- Supabase.
- Redis where required.

The server remains authoritative for competitive match state.

The client may predict movement for responsiveness, but the server must validate authoritative positions, checkpoints and finishes.

Never trust client-submitted scores.

Never accept arbitrary client coordinates as verified movement.

Implement:

- Input sequence numbers.
- Server tick validation.
- Rate limiting.
- Invalid payload rejection.
- Replay integrity checks.
- Checkpoint order validation.
- Course manifest validation.
- Reconnection security.
- Room permissions.
- Match result idempotency.
- Abuse protection.

Keep the existing WebSocket event contracts compatible unless changes are necessary and all consumers are updated.

Do not rewrite the networking system just to use another popular library.

14. Complete real persistence

The present standalone project has local disk persistence and prepared Supabase migrations.

Complete the persistence abstraction.

Implement:

- Standalone local development mode.
- Production Supabase Postgres adapter.
- Server-side authentication verification.
- Persistent player records.
- Match history.
- Player statistics.
- Friends and invitations.
- Course drafts.
- Published course versions.
- Reports.
- Verified replay metadata.

Keep service-role credentials exclusively on the server.

Verify RLS policies.

Never store sensitive credentials in frontend environment variables.

15. Complete scalable infrastructure

Prepare a production-ready scaling architecture.

Use an appropriate Redis presence/room coordination adapter for multi-instance operation.

Implement cloud-backed ghost storage using Supabase Storage or the documented compatible storage interface.

Do not write every 30 Hz player position into PostgreSQL.

Store durable game outcomes and appropriate player records.

Maintain a working single-instance development mode.

If production credentials are unavailable, build the complete integration adapter and document precisely what requires operator configuration.

Do not claim infrastructure is deployed when it is not.

---

PART XI — PERFORMANCE AND DEVICE SUPPORT

16. Optimise the game for real devices

This is a browser game, not a high-end PC-only experience.

Prioritise Android phones and ordinary desktop hardware.

Implement:

- Adaptive rendering quality.
- Efficient draw calls.
- Asset compression.
- Texture management.
- LOD.
- Instancing.
- Efficient shadows.
- Controlled particle counts.
- Network interpolation.
- Client prediction.
- Resource disposal.
- Scene cleanup.
- Reconnection resilience.
- Loading progress.

Target:

- Stable 60 FPS on capable desktop hardware.
- Stable 30 FPS on supported mid-range phones.
- Responsive movement input.
- Low unnecessary bandwidth.
- Reliable reconnection.
- Reasonable memory consumption.

Do not promise that every device can sustain the same frame rate.

Provide low, medium and high graphical settings.

Use an appropriate mobile camera and touch controls.

Desktop must support keyboard, mouse and gamepad where feasible.

Mobile must support a properly designed joystick, action buttons and camera interaction.

Never allow the mobile controls to obscure essential gameplay.

---

PART XII — SECURITY, SAFETY AND MODERATION

17. Protect the multiplayer environment

Implement:

- Server-side input validation.
- Match verification.
- Rate limiting.
- Abuse prevention.
- Friend blocking.
- Player reporting.
- Course reporting.
- Moderation status.
- Restricted preset chat messages.
- Course publishing review.
- Safe cosmetic content validation.

Keep unrestricted text chat, voice chat and payments outside this implementation unless separately authorised.

Do not implement gambling mechanics, paid competitive advantages or manipulative reward systems.

---

PART XIII — EXECUTION METHOD

18. Work like a disciplined development studio

You have permission to make implementation decisions within this specification.

Do not repeatedly ask for approval for routine engineering choices.

Do not stop after writing a plan.

Internally organise the work into these stages:

Stage A — Audit and baseline

Inspect the uploaded project, identify existing functionality, run its tests and establish the current build status.

Record defects before changing code.

Stage B — Visual and gameplay transformation

Improve world art, character presentation, camera, environmental design, movement feel, Rift Run mechanics and course quality.

Stage C — Complete the District

Finish social interactions, experience discovery, progression, racing and cooperative exploration.

Stage D — Creator ecosystem

Upgrade the Course Builder into a real 3D authoring tool with validation, testing, saving, publishing and discovery.

Stage E — Production engineering

Complete persistence adapters, Redis integration, ghost storage, security and deployment configuration.

Stage F — QA and polish

Run tests, inspect actual gameplay, fix defects and test responsive layouts.

Where parallel agents are available, delegate independent workstreams. Define shared interfaces first and avoid conflicting edits. A lead agent must integrate the work and review the complete system.

If parallel agents are unavailable, perform the same work sequentially.

Do not sacrifice integration quality for speed.

---

PART XIV — NON-NEGOTIABLE ACCEPTANCE TESTS

19. The project must prove that it works

Run the following:

Build and code quality

- Dependency installation succeeds.
- TypeScript checks pass.
- Production build succeeds.
- Existing automated tests pass.
- New tests cover newly implemented mechanics.

Multiplayer

- At least two real independent clients can join the same Plaza.
- They can see each other's movements.
- They can interact.
- They can join a party.
- Private invitations work.
- They can enter the same real Rift Run.
- Match countdowns are synchronised.
- Checkpoints are validated.
- Finish results are server-verified.
- Reconnection behaves correctly.
- Scores persist appropriately.

Use simulated clients for load testing, but never present test bots as real players in the actual game.

Gameplay

- Character movement is responsive.
- Jump, slide, wall-run and dash work as specified.
- Collisions behave correctly.
- Checkpoints function.
- Falling and recovery work.
- Course routes are navigable.
- Match completion is reliable.
- Daily challenges are reproducible.

Creator

- A user can create a course.
- Place objects in 3D.
- Move, rotate and resize them.
- Save a draft.
- Test the course.
- Validate it.
- Publish an approved version.
- Discover and play published courses.

Performance and UX

- Inspect desktop.
- Inspect narrow mobile viewports.
- Test touch controls.
- Test network interruption.
- Test empty and loading states.
- Test accessibility basics.
- Verify there are no broken primary controls.

Do not invent test results.

Do not report a physical device test unless it actually occurred on a physical device.

---

PART XV — FINAL DELIVERY

20. Deliver a complete independent game project

At the end, package the complete updated project into a downloadable ZIP.

Include:

1. Complete source code.
2. Client application.
3. Multiplayer server.
4. Shared gameplay code.
5. Database migrations.
6. Required assets.
7. Environment template.
8. Automated tests.
9. Setup instructions.
10. Deployment instructions.
11. Technical architecture documentation.
12. Updated integration guide for Genesis.
13. Test report.
14. Honest list of any remaining external dependencies or incomplete features.

The ZIP must be independently runnable.

Provide exact installation and startup commands.

Do not include ".env" secrets, "node_modules", runtime user data or unnecessary build caches.

Ensure that the actual ZIP contains the same version of the source code described in the documentation.

FINAL DIRECTIVE

Build something that has its own identity and is genuinely enjoyable to play.

Do not chase the largest possible feature list.

Prioritise excellent execution, sophisticated game feel, beautiful environments, genuine multiplayer and meaningful player-generated experiences.

Do not imitate GTA, Roblox, Fortnite or any other game superficially. Learn from their strengths and create an original Genesis experience.

A player should be able to enter the world, immediately understand what to do, enjoy playing with friends, discover new challenges, improve their skills and want to return.

The goal is not to make an AI-generated game demo. The goal is to build the foundation of a real multiplayer gaming destination.

Begin the implementation now. Continue through integration, testing and final packaging. Report honestly what you have completed and what requires external infrastructure or further work.