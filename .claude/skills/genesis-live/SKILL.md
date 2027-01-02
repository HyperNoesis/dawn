---
name: genesis-live
description: Rules for building Genesis Live (video rooms, presenting, chat) and Genesis Classroom. Use this for ANY work on live calls, meetings, LiveKit, screen or slide sharing, waiting rooms, classes, assignments, grading, or their Supabase tables and functions, even for a small fix.
---

# Building Genesis Live + Classroom

## Start of every session
1. Read `genesis/docs/live-plan/GENESIS_LIVE_MASTER_PLAN.md`.
2. Do one step only, the one named. Read the code it touches first.
3. Run `cd genesis && node tools/unit/run-all.js` before changing anything. Record what already fails (`project-v3.test.js` failed on 2 January 2027).

## Companion skills (install once if your tool supports skills)
- `npx skills add supabase/agent-skills` (load before any table, policy or function)
- `npx skills add livekit/agent-skills` (use `reading-livekit-docs` before writing LiveKit code; the agent-building skills are not needed)
- A frontend design skill, for screens. Genesis tokens (`css/tokens.css`) win over its suggestions.

## Hard rules
- The repo is public. No secret in any file. LiveKit secrets live in Supabase Vault (`public.livekit_config()`, service role only).
- Tokens set `canPublish`, `canSubscribe`, `canPublishData`, `canPublishSources` explicitly. A grant left out is allowed.
- Never trust a client for role, identity, name or time.
- Every table has RLS and a two-user test that tries to break it.
- New SQL and functions go in `genesis/supabase/`, not `/supabase`.
- Remote text is rendered with `textContent`, never `innerHTML`.
- Nothing records without consent from everyone in the room, and a visible banner.
- Do not use `getDisplayMedia` without checking it exists. Android Chrome and iOS Safari lack it.
- Vendored SDKs at pinned versions, loaded on demand. No CDN scripts, no bundler.
- Keep `call.html` working until the plan says to redirect it.
- Changed cached files: bump `SHELL_CACHE` in `sw.js`.
- Pages send COEP `credentialless`; test any cross-origin embed.

## Quality bar
- Phone first: 390 px wide, 4 GB Android. Touch targets 44 px or more.
- Each state has plain words and a next action: joining, waiting, reconnecting, blocked mic, removed, ended, limit reached.
- Audio is the last thing to degrade.
- Tests: pure logic in Node; two real browsers with fake media against `livekit-server --dev`.

## End of every session
Report: done, not done, how checked (VERIFIED / INFERRED / UNVERIFIED), manual steps for John (ask for one phone test at a time), and tick the plan only if "Done when" passed.
