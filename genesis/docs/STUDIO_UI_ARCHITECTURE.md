# Genesis Studio: UI/UX architecture

Based on screenshots of every Studio panel at 390×844 (phone) and 1366×768 (desktop), `editor` branch at `7179a88` plus the show-setup patch. Fake camera: cutout quality and real-device speed are **not** judged here.

## 1. The standard
The Studio should feel like a premium camera with a studio behind you.
1. **You are the biggest thing on screen.**
2. **One obvious action** on every screen.
3. **One accent colour.** Gold means "chosen" or "do this". Red means recording. Nothing else is coloured.
4. **Plain words.** If a first-time user would ask "what is that?", rename it or hide it.
5. **No decoration that does no work:** no empty rules, double borders, badges or gradients.

## 2. Audit

### Layout and proportion
| # | Today | Fix |
|---|---|---|
| L1 | The picture is 374×210 on a 390×844 phone, under a quarter of the screen | Camera fills the screen between top bar and controls |
| L2 | Large black bands above and below the picture | Same as L1; default to 9:16 on phones |
| L3 | Picture is dimmed until the camera starts | Show the room clearly; one button at the bottom |
| L4 | Start buttons, "Plain camera" link and a 1-2-3 hint stacked inside a tiny box | One primary button; other choices in a text link under it; remove the hint |
| L5 | Bottom has two bars (17-tab strip and transport row) | One bar: Room · Look · Script · More, with Record in the middle |
| L6 | The tool strip is cut off ("Camer") | Four fixed items, never scrolls |
| L7 | Drawer covers about half the screen and repeats navigation at its top | Drawer: title, close, content. Max 46% height |

### Navigation
| # | Today | Fix |
|---|---|---|
| N1 | 17 tool tabs | 3 tools plus More (mapping in section 4) |
| N2 | Three navigations at once: top Prepare/Record/Review/Broadcast, "01–04" stage buttons, tool tabs | One: the bottom bar |
| N3 | Stage buttons truncate to "Scene …", "Camer…", "Script …" | Removed |
| N4 | Desktop rail labels truncate ("Camera & s", "Script & cor") | Remove rail group labels |
| N5 | Top bar has unlabeled bookmark, person, "Tools" and palette icons | Back, show name, one menu |
| N6 | Desktop shows "Start camera" twice | One |
| N7 | Headings disagree with their content ("Scene · Quality", "Content · Graphics") | Heading is the tool name only |

### Colour, shape and type
| # | Today | Fix |
|---|---|---|
| V1 | Gold, steel-blue button borders, lavender focus ring, cyan "AI" tag, indigo brand swatch | Gold only; neutral borders; gold focus ring |
| V2 | Corner radii 6, 9, 10, 12 and 18 px | 12 (controls), 20 (sheets), full (chips) |
| V3 | Nine size/weight combinations on buttons and selects | Four text styles (section 3) |
| V4 | Outlined, filled, ghost and dashed buttons mixed | Three button kinds |
| V5 | Letter-spaced grey capitals for headings, then a rule, then often another rule | Sentence-case 13 px label, no rules |
| V6 | Native browser selects and checkboxes | Styled select and switch |
| V7 | "AI" sparkle badges | Removed |

### Words
| Today | Becomes |
|---|---|
| Environment / Scene | Room |
| Looks / Realism | Look |
| Framing, Aspect ratio | Shape and zoom |
| Mask, Background removal | Cutout |
| Lower third | Name title |
| Rundown / Run of show | Show steps |
| Teleprompter / Prompter | Script |
| Presets, Brand kit | My brand |
| "Longpipe starts with the camera. Press Start." | "Starts when your camera does." |
| "AI Cutout: Performance · Camera off" | Hidden unless something is wrong |
| "Go Live Wizard", "WHIP URL" | "Go live"; advanced address under "Other service" |
| "Frame latency", "FPS" | Under More → Diagnostics only |
| Long explanatory paragraphs | One line, or an "i" button |

### Feedback and states
| # | Today | Fix |
|---|---|---|
| S1 | Model download asked in Studio and again in the Editor | One download, with size and progress |
| S2 | Disabled Record looks broken and gives no reason | Show "Start camera" in its place until ready |
| S3 | After a take: seven or more equal buttons | "Use this" and "Retake"; rest under More |
| S4 | No coaching | One tip at a time: light, distance, centring, mic level |
| S5 | Loading shows text only | Progress with the step name, and a cancel |

## 3. Design system

**Colour**
| Token | Value | Use |
|---|---|---|
| `--s-bg` | `#0B0B0C` | screen |
| `--s-surface` | `#151517` | sheets |
| `--s-raised` | `#1F1F22` | controls |
| `--s-line` | `rgba(255,255,255,.10)` | borders |
| `--s-text` | `#F5F2EC` | text |
| `--s-dim` | `#A8A49B` | secondary text |
| `--s-gold` | `#D6AD70` | primary, selected, focus |
| `--s-rec` | `#FF4D45` | recording only |

**Type** (system / Inter): title 20/700 · body 15/400 · control 14/600 · caption 12/500.
**Spacing:** 4, 8, 12, 16, 24, 32. Screen edge 16.
**Touch:** 48 px minimum; primary 52; Record 72.
**Buttons:** *Primary* (gold fill, one per screen) · *Secondary* (raised fill, no coloured border) · *Quiet* (text only).
**Motion:** 180 ms ease-out; sheets slide up; off when the user asks for reduced motion.
**Icons:** one set, 20 px, 1.75 stroke, always with a label except close and back.

## 4. Screens

```
READY                 CAMERA ON             RECORDING          DONE
← Studio        ⋯     ← Church ▾      ⋯     ● 0:12             take playing
┌──────────────┐      ┌──────────────┐      ┌──────────────┐   ┌──────────────┐
│ your room,   │      │ you, full    │      │ script near  │   │              │
│ full screen  │      │ screen       │      │ the lens     │   │              │
│              │      │ one tip      │      │ you          │   │              │
└──────────────┘      └──────────────┘      └──────────────┘   └──────────────┘
[  Start camera  ]    Room Look (●) Script       (■)           [ Use this ]
 Set up a show                  More                             Retake
```

**Where the 17 tabs go**
- **Room:** Scene, Content
- **Look:** Looks, Realism, Framing
- **Script:** Prompter, Show, Graphics, Captions
- **More:** Camera, Audio, Cutout, Quality, My brand, Takes, Go live, Diagnostics

Desktop: the same four in a left rail, drawer on the right, camera in the centre.

## 5. How it is built
- **The engine is not touched:** camera, cutout, rendering and recording stay as they are. Existing element IDs stay.
- **One new layer, `css/studio-atelier.css`**, scoped to `#studioShell`, loaded last, using only the tokens above.
- **Then delete** the old studio layers one at a time, with screenshots before and after. Fifteen stylesheets and about 800 `!important` rules are the root of the mixed look. Target: four files.

## 6. Order of work
| Step | What | Done when |
|---|---|---|
| 1 | Visual system and main screen (L1–L6, V1–V7, N2–N5, main wording) | Picture ≥ 60% of phone height; one accent; nothing truncated; existing tests pass |
| 2 | Three tools plus More, clean drawers (L7, N1, N7, words) | No tool is more than two taps away |
| 3 | Done screen and a single download (S1–S3) | Two choices after a take |
| 4 | Coaching and loading states (S4, S5) | Tips tested with a real camera |
| 5 | Remove old style layers; desktop polish | Four style files, same screenshots |

**Test after each step:** a new person records a 20-second intro with no help. Where they hesitate is the next fix.
