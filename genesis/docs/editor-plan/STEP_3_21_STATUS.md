# Step 3.21: Genesis AI chat

Status 2026-12-19: built, unit and smoke tested. Not yet checked on a real phone, with real speech, or with Claude switched on.

What it is: one blue Genesis button in the Editor's top bar (and the "Genesis AI" tool) opens a chat. You say what you want; it shows a plan in plain words; Apply is one edit with one Undo. The five 3.20 tools (Shorts, Rough cut, Post copy, Thumbnails, Backdrops) are opened from it, never faked. The home page has an "Ask Genesis" box that opens the Editor and runs the request once a project is open.

How it decides (cheap by design)
- On this device, instantly and free: shape (vertical, square, widescreen, feed), colour looks, brightness, contrast, colour, warmth, sharpness, vignette, volume, mute, fades, caption restyle, and opening the five tools.
- Claude (task `assist`, text only, after a clear yes) is asked only when nothing above matches. It can only answer with the same checked actions; unknown or out-of-range actions are dropped or clamped. No file names, video, audio or pictures are sent.
- Said plainly, not faked: making new images, video or music from a prompt is not built.

Files: `js/ed/s55-agent-logic.js` (pure), `js/ed/s55-agent.js` (panel, top-bar button, home hand-off), `css/s55-agent.css`, `js/home-agent.js`, `assets/genesis-q-blue.svg` (the Genesis Q in electric blue). Tests: `tests/s55-agent-logic.test.js` (9), `tests/s55-agent-ui.test.js` (10). `sw.js` shell cache v344.

Not checked
- A real phone; the keyboard opening over the chat; the look of the chat sheet with a real project (a headless Chrome load of the Editor and Home showed the button and the box and no page errors; the chat sheet was only seen with a stub project).
- Claude through the real gateway (only a fake gateway was used).
- The home hand-off end to end after sign-in.

Left out on purpose (not ideal yet)
- Speed changes, trims by typed time, and "edit everything for me": each can break timing or captions, so they stay in their own reviewed tools.
- Image, video and music generation: no provider chosen.
