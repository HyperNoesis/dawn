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

## Before a paid release
- [ ] 39 room photos in assets/manifest.json have licence "unreviewed". Find the source and licence of each, or replace them.
- [ ] Decide premium (design doc section 19). Every pro and metered flag is false until you do.
