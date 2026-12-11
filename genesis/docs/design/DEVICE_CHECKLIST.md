# Device checklist (gate 6): for the owner, on a real phone

Nothing in this build has been checked on a physical phone. Headless Chromium passed every automated gate, but it has no real camera, no touch hardware, no thermal limits and no browser permission UI. Please do this on at least one Android phone (Chrome) and one iPhone (Safari), once on Wi-Fi and once on mobile data. Tick, write the device name, note anything odd.

Device: ____________   Browser and version: ____________   Date: ________

## First run
- [ ] Open the site. First-run guide appears once and Skip works.
- [ ] Studio, tap "Start your camera". A "Download 13 MB" sheet appears the first time; Not now stops cleanly; Download shows a moving bar.
- [ ] Then "Allow the camera and microphone" appears BEFORE the browser prompt. Not now returns to Studio with nothing broken.
- [ ] Allow in the browser prompt. Your picture appears inside the chosen room.
- [ ] Deny in the browser prompt. The blocked message tells you where to fix it.

## Studio
- [ ] Open every tool tab. The sheet never covers more than 40% of the screen and the picture stays visible above it.
- [ ] Rotate to landscape and back. Nothing is cut off. The Record button stays reachable.
- [ ] Record 30 seconds. Stop. The take is in Library.
- [ ] Phone gets warm after 5 minutes? Write what quality mode you used: ________

## Remote (second phone)
- [ ] Studio, Prompter tab, Create remote link. Open it on the second phone.
- [ ] Buttons turn on when connected. Record is dimmed until the camera is on in Studio.
- [ ] With the camera on: Record on the remote starts recording; Stop stops it; the Record label shows "Recording".
- [ ] Remote can never switch the camera on by itself.

## Library
- [ ] Cards and List toggle (the lines icon) switches and is remembered after reload.
- [ ] Select, pick two items, Move to, make a folder. A folder chip appears and filters.
- [ ] Delete shows Undo for 6 seconds and Undo works.

## Editor
- [ ] Effects and Transitions tabs show small live pictures, not flat colour swatches. Each differs from the others.
- [ ] Add a clip, an effect and a transition. Play. Export. Note export time for a 30 s clip: ______

## Settings and Environments
- [ ] Settings: Storage shows used space and whether storage is kept; Clear cache works and recordings are still in Library.
- [ ] Delete account or Clear everything makes you type the word before the button turns on.
- [ ] Copy report copies text with no names or email in it.
- [ ] Environments: Create an environment, pick a shape, Generate (needs internet). Cancel stops it and nothing is added.

## Touch and reading
- [ ] Every button can be hit with a thumb on the first try. Write any that cannot: ________
- [ ] Text readable outdoors in daylight in dark and light themes.
- [ ] Screen reader (VoiceOver or TalkBack): Library tiles, Studio tabs and the sheets are announced with names.

## Meet (two phones)
- [ ] Not set up: the card explains it and offers to set up. Join runs the device check first.
- [ ] Two phones join. Each tile shows a name; the current speaker has a gold ring.
- [ ] Turn Wi-Fi off on one phone for 10 seconds. "Reconnecting… (try N of 6)" appears, then returns or shows Rejoin.
- [ ] Start a recording. Every person sees the recording banner and has to agree.
- [ ] Captions: if you turn them on in Meet, words appear within 2 seconds. If they do not exist yet, note it here: ________

## Broadcast
- [ ] Go Live with no stream address: the line says to set it in Go Live first. Go live anyway works inside 30 seconds.
- [ ] OFF AIR changes to LIVE. Hold to end takes 1.5 seconds and a short tap does nothing.
- [ ] Scenes 1 to 8 switch with a tap; with a keyboard attached, the hold key behaves the same as the button.

## Mix
- [ ] Open Mix from the Editor. The lanes you had are there, in the same order, at the same playhead.
- [ ] Push a lane past 0 dB. The clipped peak shows an amber triangle, not only a colour change.
- [ ] Empty project: Add audio opens the Editor audio sheet.
- [ ] Match target and Export WAV finish; the file plays.

## Export
- [ ] Export a 30 s clip at 1080p: size, time and free space estimates show before you start.
- [ ] Cancel half way. Nothing is left half written. Then pick a lower setting from the failure message.
- [ ] Loudness row reads -16 LUFS or shows a warning triangle and a word.
- [ ] Low-end phone: default is 720p.

## Edit by words
- [ ] Listening shows a percentage and Cancel works.
- [ ] Tap two words, Cut from video. The picture and sound both lose that range.
- [ ] A low-confidence word shows a dotted underline and "Check this word". Write what you see: ________

## Desktop Editor (a laptop or a tablet at 1024 px or wider)
- [ ] Media on the left, preview in the middle, inspector on the right, timeline across the bottom.
- [ ] Resize the window to 900 px: it falls back to the phone layout with nothing cut off.
- [ ] Hover any icon button for half a second: its name and its key appear.

## Keyboard shortcuts (physical keyboard)
- [ ] Press ? once: exactly one help panel opens, and every key listed does what it says.
- [ ] Space, S, Delete, M, F, J, K, L, + and -, Ctrl or Cmd+Z, Ctrl or Cmd+Shift+Z, Ctrl or Cmd+E.

## Reduced motion, font scale and haptics
- [ ] Turn on Reduce motion in the system. No page slides, zooms or loops; the splash and landing show a still frame.
- [ ] Set the system font to 130 percent. Studio, Editor, Library, Settings: nothing is cut off, nothing overlaps.
- [ ] Android: split a clip, snap a clip, start and stop recording. You feel a tick on snap and a stronger pulse on cut and record.
- [ ] Turn vibration off in the system. No haptics at all.

## Screen reader on the Editor timeline
- [ ] TalkBack or VoiceOver: each clip reads its type, name and length; the selected clip says "selected"; Delete left and Delete right are announced.

## Before a paid release
- [ ] 39 room photos in assets/manifest.json have licence "unreviewed". Find the source and licence of each, or replace them.
- [ ] Decide premium (design doc section 19). Every pro and metered flag is false until you do.
