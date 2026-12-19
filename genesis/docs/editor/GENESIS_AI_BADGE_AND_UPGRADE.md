# Genesis AI: small badge and upgrade (2026-12-19, branch `editor`)

## What changed
- Home: the big "Ask Genesis" card is gone. Genesis AI is now a small round badge with the real Genesis logo (`assets/genesis-logo-atelier.png`, unchanged, on the brand ink tile) beside **Library** in the tab bar and the side rail (`js/nav.js`, `css/ui.css`). Tapping it opens a short ask sheet; what you type waits in `genesis.agent.pending.v1` and runs once the Editor has a project open.
- Editor: no Genesis button in the top bar. The only entry is the small badge in the tool row (and the clip menu). Same badge style, 24px.
- Removed: `js/home-agent.js`, `assets/genesis-q-blue.svg`, the `.ag-fab` and `.hx-ask` styles. Service worker cache is `genesis-shell-v345`.

## AI upgrade (all in `js/ed/s55-agent-logic.js`, `js/ed/s55-agent.js`)
- New actions, each checked before use: speed (`2x`, "slow motion", "speed it up"), reverse, split at the playhead, reset the look, volume to a level.
- Amounts in plain words: "a bit warmer", "a lot", "brighter by 30", "cinematic but subtle" (look strength).
- Plan steps have ticks; Apply does only the ticked ones ("Apply 1 of 2"). Still one edit, one Undo.
- Talk to the chat itself: "undo that", "what can you do?", "thanks" are answered on the device.
- Claude gets the last few chat lines (text only, no names), so follow-ups like "a bit less" work; it can offer up to three next ideas as chips.
- Ideas shown as chips now fit the project (no captions yet, not vertical, long video, no video).

## Tests
`node tests/s55-agent-logic.test.js` (16), `node tests/s55-agent-ui.test.js` (15), `node tools/unit/run-all.js` (all pass).
