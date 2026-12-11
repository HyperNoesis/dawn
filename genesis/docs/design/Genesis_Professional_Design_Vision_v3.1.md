# Genesis: Professional Design Vision

Version 3.1, 11 December 2026. Replaces v1, v2 and v3. v3.1 = v3 plus corrections (marked *v3.1*) and section 20, the completion ledger. For Usen Daniel, and for any person or AI building Genesis.

This file is complete on its own. It extends `Genesis_Master_Build_Spec.md` (v1.0) and says exactly where it overrides it (section 3).

---

## 0. How to use this document

- **Owner:** read sections 1 to 4, then find your screen in section 8.
- **Builder:** read everything. Section 17 is the build order (D1 to D12) with checks you can measure. Work on a branch. **Never push to `main` without the owner's yes.**
- **Words:** **must** is a requirement. **Should** is a strong default. **Later** means do not build now.
- **Numbers:** every contrast ratio was computed with the WCAG formula, not estimated. Where a pair fails, the table says so and gives the rule that makes it safe.
- **Sources:** section 2 lists what was read and where. Anything from the owner's screenshots is marked *(screenshot)*.
- **Honesty:** this is a design direction. No screen has been rebuilt to it yet and nothing has been tested on a phone. Section 18 scores it honestly.

**What changed since v2**

| Area | v2 | v3 |
| --- | --- | --- |
| Screens | 12 summarised | **Every shipped screen specified precisely** (section 8): 36 screens, the 17 Studio panels, every sheet, every system surface |
| Research | Screenshots plus unverified v1 claims | Screenshots plus sources read this round (section 2), including where the research disagrees with us |
| Targets | Said 44 px was WCAG AA | **Corrected:** WCAG 2.2 AA is 24 px; 44 is AAA and Apple; 48 is Material. We use 44 minimum, 48 for primary controls |
| Colours | Dark only | Dark workbench **and** light hub tokens, with computed contrast for both |
| States | Listed | Full state matrix per component, plus exact error and empty copy |
| Fixes | Colour collisions found | Also fixed Pro button hover (it dropped to 4.0:1; now darkens) and flagged low-step lane surfaces |
| Quality gates | Lint idea | Runnable lint, state matrix, test grid, rubric |

---

## 1. The goal

Genesis must feel like an instrument a professional trusts with their work: calm, precise, dense where it needs to be, and so consistent that nothing looks accidental. The word is **professional**. Not elegant, not pretty, not playful. Beauty is what precision looks like.

**The test for every pixel:** *would a studio engineer have put it here, on purpose, and can they say why?*

**The iPhone test (the owner's words):** a person who picks it up should feel they were handed a finished device, not a toy that pushes back and forth. They should respect it, trust it with their work, and be willing to pay for it.

**The anti-toy list.** None of these may appear in Studio, Editor, Mix, Meet or Broadcast, and the first four may not appear in hubs either:

1. Gradient fills on buttons, cards or chips.
2. Pill shapes on anything that is not a status tag.
3. Emoji or decorative illustration in chrome.
4. Thumbnails drawn as CSS gradients or stripes (effects and transitions need live previews).
5. Bounce, overshoot, confetti or celebratory motion.
6. More than three corner radii in one view.
7. Text under 12 px on anything tappable.
8. Colour used because it looks nice rather than because it means something.
9. Drop shadows on controls.
10. Two different greys that mean the same thing.

We learn principles from CapCut, Descript, DaVinci Resolve and Premiere. We never copy a layout pixel for pixel and never copy or scrape an asset.

---

## 2. Research: what was read, and what we took

### 2.1 From the owner's four CapCut screenshots *(screenshot)*

| Screen | What CapCut does | Genesis takes | Genesis does differently |
| --- | --- | --- | --- |
| **Editor, landscape tablet** | Left rail of icon-plus-label tools (Edit, Audio, Text, Effects, Overlay, Captions, Filters, Adjust, Stickers, Generate media, AI avatar, Aspect ratio, Background). Preview at right. One thin white playhead. Ghost rows "+ Add audio", "+ Add text". A small orange tag on a clip. A teal "AI" tag on an AI tool. | Left rail in landscape. Thin playhead. Ghost rows that teach by being empty. Tags that sit on the object. | Labels 12 px, never truncated. Clip tag is violet and means Pro only. AI is a cyan mark, not a fill. |
| **Media picker** | Almost all media. Duration bottom-left of each tile. Circular select ring bottom-right. Underline tabs. Albums menu. Close X. | Media is the hero. Duration inside the tile. Ring select. | Ring fills gold and shows the **order number**. A tray shows picked order and total length. |
| **Home, light** | Blue gradient banner, two large actions, recent projects row, outlined-icon tool grid, five-item bottom bar. | One dominant action. Recent first. Quiet tool grid. Five destinations. | No gradient banner. Existing Genesis Home layout is kept (section 3, rule H). |
| **Export** | Sliders with ticks and named stops (720p, 1080p; 25, 30, 50 fps; bitrate Recommended to High). A small teal "2 uses" chip on a setting. Live "Estimated file size". Teal Export button. "Example" links. | Named stops. Live estimate. A chip that shows what a setting costs. Examples in context. | Number field beside every slider. Cost chip separate from the Pro badge. Estimate also shows time and free space. Pre-flight lists Pro items by name. |

**Three lessons from the screenshots.** (1) Colour is discreet: nearly everything is grey and one thing is coloured. (2) Exceptional things get their own colour: Pro, AI, metered, new. (3) The small things are engineered: duration labels, ticks, ghost rows, the ring.

### 2.2 From sources read this round

| Source | Finding | What we did with it |
| --- | --- | --- |
| Pratt Institute, design critique of CapCut for Mac (ixd.prattsi.org) | Friction around onboarding, visibility, sharing and error recovery; recommends making constraints visible earlier and mapping export outcomes to the person's choices. | Rule 11 (constraints visible early). Export pre-flight list (screen 23). Error copy always names the next step. |
| W3C and WCAG 2.2 (SC 2.5.8 and 2.5.5), Apple HIG, Material, via Shopify and Smashing Magazine summaries | AA minimum target is 24 by 24 CSS px; AAA enhanced is 44 by 44; Apple recommends 44 pt; Material recommends 48 dp; keep about 8 px between adjacent targets. | Our floor is 44; primary and tool-row items are 48; gaps 8 px; a 32 px pointer target is still above the AA minimum. |
| Material dark theme and Toptal / UX Planet dark-UI guides | Avoid pure black; use dark grey (Material suggests `#121212`); express elevation with lighter surfaces; use desaturated, lighter accents because saturated colours vibrate; text at 4.5:1 or better; offer a toggle. | Ramp starts at `#0C0C0D` for the backdrop only and `#141415` for panels; elevation is a lighter surface; every accent is a light, softened value. |
| Same guides (**disagreement**) | Several recommend a subtle blue tint on the dark greys. | **We do not tint.** Genesis is a colour-judgement tool; a tinted surface shifts how skin and footage look. Neutral greys are a deliberate exception to a general-purpose recommendation. Hubs may stay warm. |
| Descript help and reviews | The transcript is the main interface; deleting words cuts the footage. | The Edit-by-words surface (screen 22) is a first-class sheet, not a hidden menu. |
| DaVinci Resolve manual and Blackmagic pages | The Cut page puts media pool, viewer and timeline in three regions; the smart trim tool changes behaviour from pointer position; it exists as a fast, simple mode alongside the full editor. | One spatial model on every device (screens 13 and 18). Trim handles are context aware. Mix is a second view of the same project, as Resolve pages are. |
| CapCut desktop timeline write-ups (Filmora and others) | Toolbar offers Split, Delete left, Delete right, Delete clip, Marker, Crop, Freeze, Reverse, Mirror, Rotate, Transcript; select-leftward and select-rightward. | Clip toolbar (screen 18) includes Delete left and Delete right and Select later/earlier. |
| A usability study of CapCut (Indonesian university journal) | Respondents rated UI and UX good, but some found the editing page too busy. | Colour budget and "one thing coloured" rule. Context toolbars keep the screen quiet. |
| Techinterview mobile editor design note | Pinch-zoom timeline, export progress with cancel, document model separate from GPU work. | Already in the master spec; kept. |

**Not verified this round:** claims about CineOne and Morphic design systems and Resolve's neutral grey viewer background came from v1 and were not re-checked. Nothing depends on them.

---

## 3. How this fits the master spec (compatibility)

Nothing here contradicts the app. Where this file changes a master-spec value it says so, and the change is a token edit, not a rebuild.

| Rule | Decision |
| --- | --- |
| **H. Home** | Home keeps its layout and content. Only tokens, the 12 px floor, icon stroke and the logo are aligned. |
| **Five destinations** | Unchanged: Home, Studio, Editor, Library, Me. Mix, Meet and Broadcast are workspaces on the same data. |
| **Workbench theme** | Studio, Editor, Mix, Meet, Broadcast and the camera pages are always dark, whatever the app theme. (Master spec let the user override; v3 removes it for workbenches. Hubs keep their light or dark choice.) |
| **Surfaces** | Master spec section 8 charcoal (`#0F1114`, `#191C20`, and so on) is **replaced** by the neutral `--wb-*` ramp (5.1). |
| **Function colours** | Master spec function colours are **replaced** by 5.4. Its AI colour `#A9B4FF` was nearly the Pro violet. |
| **Radii** | Master spec 8/12/16/24 is **replaced** by 6/10/16. |
| **Type** | Space Grotesk stays for Home and landing display titles only. Workbenches use the system sans. |
| **Targets** | Master spec said 44 minimum; kept. Corrected rationale: 44 is AAA and Apple, not AA (AA is 24). Primary controls 48. |
| **Gold** | Same value `#D6AD70`; limited to three jobs (rule 2). |
| **Migration** | `css/tokens.css` (W7) is edited in place; old variable names get aliases for one release so nothing breaks. |

---

## 4. Twelve rules

1. **Grey builds structure; colour communicates.** If removing a colour loses no information, remove it.
2. **Gold has three jobs only:** brand, the one primary action on a screen, and selection.
3. **One meaning per colour.** Record red, success green, warning amber, error red text, Pro violet, AI cyan, info blue and the content-type hues are never reused for anything else.
4. **Colour never works alone.** Every coloured state also has a word, an icon or a shape. Four pairs share a hue and are separated only by form and words (5.7).
5. **Surface steps, not shadows.** Elevation is a lighter surface plus a hairline. Shadows only on things that float.
6. **One geometry.** Three radii, a 4 px grid, one icon stroke.
7. **Text floor is 12 px** for anything tappable or readable. 11 px only for ruler ticks.
8. **Every component has every state:** rest, hover, pressed, focus, selected, disabled, loading, empty, error.
9. **Motion explains, never decorates.** 120 ms press, 200 ms sheets, no bounce, reduced motion respected.
10. **The timeline is sacred.** Nothing covers it unless the person asks.
11. **Constraints are visible early.** Limits (Pro, storage, device capability, model downloads) are shown before the person commits, never at the last tap.
12. **One place for a thing.** A tool, setting or asset has one home; other places link to it. No second copy of an engine, a store or a screen.

---

## 5. The system

### 5.1 Workbench surfaces (always dark)

| Role | Token | Value | Step from the one below |
| --- | --- | --- | --- |
| Backdrop behind the viewer | `--wb-0` | `#0C0C0D` | none |
| Panels, timeline | `--wb-1` | `#141415` | 1.06:1 |
| Cards, inputs, lane A | `--wb-2` | `#1B1B1D` | |
| Hover, lane B | `--wb-3` | `#232326` | 1.1:1 between lanes |
| Selected surface | `--wb-4` | `#2C2C30` | |
| Hairline | `--wb-line` | white 8% (strong 14%, about 1.4:1 on panel) | |
| Input border | `--wb-input` | `#6B737C` | 3.8:1 on panel, 3.6:1 on card (meets 3:1 for controls) |

Surface steps are intentionally small. **Safety rule:** nothing depends on the step alone. Lanes also have a hairline between them and a label-and-glyph gutter; panels have a hairline; inputs have the stronger border.

### 5.2 Text (workbench)

| Role | Value | On `--wb-1` | On `--wb-2` |
| --- | --- | --- | --- |
| Primary | `#F2F0EB` | 16.2 | 15.1 |
| Secondary | `#B4B0A8` | 8.5 | 8.0 |
| Tertiary (hints, ruler) | `#8F8B83` | 5.4 | 5.1 |
| Disabled | `#6F737A` | 3.9 | 3.6 (exempt, always with a reason on tap) |

Primary on selected surface (`--wb-4`): 12.2.

### 5.3 The colour language

Each signal has a colour, a **form** (how it may appear) and a **never**.

| Signal | Dark workbench | Form | Appears on | Never |
| --- | --- | --- | --- | --- |
| **Key** (gold) | `#D6AD70` (8.8:1 on panel) | Fill (primary button), 2 px ring (selection), 2 px line (active tab), playhead handle | Brand, the one primary action, selected clip, active tool | Decoration; a second button; warnings |
| **Record / Live** | `#FF6B5E` (6.6) | Dot plus the word | Recording, On air, Meet recording banner | Errors, deletes |
| **Success** | `#4CC38A` (8.3) | Check or dot plus word | Saved, synced, connected, ready, loudness on target | Selection, content type |
| **Warning** | `#F2A93B` (9.2) | Triangle plus word | Heat, low storage, weak network, clipped audio, loudness off target | Selection, brand |
| **Error** | `#FF8A80` (8.1) | Text and icon, never a dot or fill | Failed export, denied permission; always with the next step | Recording, brand |
| **Destructive** | fill `#E5484D`, text `#17130D` | Outlined until the confirm step | Delete, End broadcast (hold) | Anything reversible |
| **Pro** | text `#A99BFF` (7.7); fill `#6B5BE6` with white text (4.9); hover `#6254DC` (5.5); pressed `#5A4BD0` (6.3) | 20 px badge, 3 px clip corner, lock, export row | Premium assets and features only | Any other emphasis; AI |
| **AI** | `#5BC8F0` (9.6) | 12 px sparkle glyph plus the letters "AI". A mark, **never a fill** | Features that use a model: cutout, captions, auto-enhance, generate | Pro; links; audio clips |
| **Metered** | neutral chip (`--wb-3`, secondary text); becomes Warning at 0 left | Chip: "2 uses", "3 left" | Anything with a quota or credit cost | Pro itself (Pro is a plan, Metered is a count) |
| **Info / New** | `#6FA8FF` (7.6) | 6 px dot or link text | New features, sync notices | Selection; video clips |
| **Focus** | `#F2F0EB` | 2 px ring, 2 px offset | Keyboard and switch focus | Selection |

**Fill states darken, never lighten.** A fill with white or dark text must not lose contrast when hovered. Pro hover and pressed prove the rule: v2's lighter hover dropped to 4.0:1; v3 darkens (5.5, 6.3).

**Why Pro is violet and AI is cyan.** Gold is already the action colour, so premium cannot be gold. Violet is also what people learned for premium from CapCut's Pro badge. AI has its own hue and its own form (a mark, not a fill) so it can sit beside Pro without confusion. The metered chip separates "what plan you need" (Pro) from "what it will cost now" (Metered); CapCut's "2 uses" chip blurs those *(screenshot)*.

**Colour budget per screen.** At most one gold fill. At most two signal colours visible at rest. 90 percent or more of chrome pixels neutral.

### 5.4 Content-type colours (clips, tags, library cards)

| Type | Fill | Hue | White label | Glyph |
| --- | --- | --- | --- | --- |
| Video | `#3A5A8C` | 217 | 7.0 | camera |
| Image | `#3F7A5A` | 147 | 5.1 | picture |
| Audio | `#2B7A78` | 178 | 5.1 | wave |
| Text | `#8C5A3C` | 22 | 5.8 | T |
| Effect | `#8A4673` | 320 | 6.6 | spark |
| Sticker | `#8F4A55` | 350 | 6.4 | face |
| Adjustment | `#596273` | 219 | 6.1 | sliders |

Clips need a 1 px inner highlight (white 12%) because the fills sit only 2.65 to 3.65:1 above the panel. *v3.1 correction:* the gold ring is **not** 3.3:1 on every fill. Computed against each fill: Video 3.33, Effect 3.14, Sticker 3.07, Adjustment 2.95, Text 2.76, Image 2.43, Audio 2.42. Rule: the selection ring sits outside the clip, behind a 1 px dark keyline, so it is measured against the keyline and the lane (7.5 to 9.4:1), never against the fill.

### 5.5 Hub theme (Home, Library, Projects, Environments, Plans, Settings, Profile, Auth, Legal)

Hubs keep the Atelier light and dark themes. Light values, all computed:

| Role | Light value | On white | On canvas `#F6F5F2` |
| --- | --- | --- | --- |
| Canvas / shell / panel | `#F6F5F2` / `#FFFFFF` / `#FFFFFF` | | |
| Raised / hover / border | `#F2F0EA` / `#EAE6DC` / `#E6E2D8` | | |
| Input border | `#8C8676` | | |
| Text / secondary / tertiary | `#17150F` / `#5F5A50` / `#6E685C` | 18.3 / 6.9 / 5.5 | 16.7 / 6.3 / 5.1 |
| Gold fill with `#1C1404` text | `#C99A36` | 7.1 | |
| Gold as text, ring, icon | `#85600D` | 5.7 | 5.2 |
| Pro text; fill | `#5B4BD6`; `#6B5BE6` white text | 6.1 | 5.6 |
| AI | `#0B6E96` | 5.7 | 5.2 |
| Success / Warning | `#1E7A46` / `#8A5800` | 5.3 / 6.0 | 4.9 / 5.5 |
| Record / Error | `#C93B3B` / `#B3261E` | 5.0 / 6.5 | 4.6 / 6.0 |
| Info | `#2A5FC0` | 6.0 | 5.5 |

Dark hub values equal the workbench values.

### 5.6 Type

One sans (system UI or Inter). Tabular numerals for every time and number. Monospace for timecode.

| Role | Size / line | Weight |
| --- | --- | --- |
| Display (hubs and landing only, Space Grotesk) | fluid 34 to 66 | 600 |
| Screen title | 22 / 28 | 600 |
| Section | 17 / 24 | 600 |
| Body | 15 / 22 | 500 |
| Control label | 13 / 16 | 600 |
| Tool-row label | 12 / 16 | 500 |
| Smallest (tag, tile duration) | 12 / 16 | 600 |
| Ruler tick | 11 / 12, tabular | 500 |
| Timecode | 13 / 16, mono | 500 |

A tool label never shrinks or truncates; the row scrolls instead. Respect the system font scale up to 130 percent without losing a control.

### 5.7 Geometry, icons, density

- **Radii:** 6 (controls, chips, clips), 10 (cards, inputs), 16 (sheets, dialogs, top corners). 50 percent only for dots and the record button. Pills only for status tags.
- **Grid:** 4 px. Steps 4, 8, 12, 16, 24, 32, 48, 64.
- **Targets:** 44 px minimum on touch; 48 px for primary buttons and tool-row items; 8 px between adjacent targets; 32 px allowed with a mouse or pen (above the 24 px AA minimum).
- **Icons:** 24 px grid, 1.75 px stroke, round caps, outline at rest, filled when active. One set. Every icon button has an accessible name.
- **Fills:** flat. A hairline separates a fill from its neighbour.
- **Density:** Beginner 48 px controls, Creator 44, Professional 42 for pointer-only desktop. Touch never below 44.

### 5.8 The collision table

| Pair | Why close | Separation rule |
| --- | --- | --- |
| Gold `#D6AD70` and Warning `#F2A93B` (hue 36 both) | Both amber | Warning is always a triangle plus a word, used as text and icon. Gold is a fill, ring or line, never a triangle. |
| Record `#FF6B5E` and Error `#FF8A80` (hue 5 both) | Both red | Record is a dot plus REC or LIVE. Error is text and icon, never a dot or fill. |
| Video `#3A5A8C` and Info `#6FA8FF` (217, 216) | Both blue | Video is a dark clip fill. Info is a 6 px dot or link text. Never in one container. |
| Audio `#2B7A78` and AI `#5BC8F0` (178, 196) | Both blue-green | Audio is a dark fill with a wave glyph. AI is a bright 12 px mark. A clip that is both is an audio clip with a small AI mark. |

### 5.9 Motion and haptics

| Event | Duration | Notes |
| --- | --- | --- |
| Press, select | 120 ms | opacity and surface step only |
| Sheet, panel | 200 ms | slide plus fade, `cubic-bezier(.2,.8,.2,1)` |
| Studio to After record | 400 ms | the take grows from the preview |
| Editor to Mix | 200 ms | audio lanes grow in place |
| Toast in / out | 160 / 120 ms | |
| Progress | linear | no easing, no indeterminate bounce |

Never animate over the video canvas or during recording except the record dot. Reduced motion keeps only opacity. Haptics (touch only, off when the system is off): light tick on snap, medium on cut and on record start and stop, none on routine taps.

### 5.10 Ready-to-paste token block

```css
:root[data-surface="workbench"]{
  --wb-0:#0C0C0D; --wb-1:#141415; --wb-2:#1B1B1D; --wb-3:#232326; --wb-4:#2C2C30;
  --wb-line:rgba(255,255,255,.08); --wb-line-strong:rgba(255,255,255,.14); --wb-input:#6B737C;
  --tx:#F2F0EB; --tx-2:#B4B0A8; --tx-3:#8F8B83; --tx-off:#6F737A;
  --key:#D6AD70; --on-key:#17130D;
  --rec:#FF6B5E; --ok:#4CC38A; --warn:#F2A93B; --err:#FF8A80; --info:#6FA8FF;
  --destroy:#E5484D; --on-destroy:#17130D;
  --pro-tx:#A99BFF; --pro:#6B5BE6; --pro-hover:#6254DC; --pro-press:#5A4BD0; --on-pro:#FFFFFF;
  --ai:#5BC8F0; --focus:#F2F0EB;
  --c-video:#3A5A8C; --c-image:#3F7A5A; --c-audio:#2B7A78; --c-text:#8C5A3C;
  --c-effect:#8A4673; --c-sticker:#8F4A55; --c-adjust:#596273;
  --r-1:6px; --r-2:10px; --r-3:16px;
  --t-press:120ms; --t-sheet:200ms; --t-hand:400ms; --ease:cubic-bezier(.2,.8,.2,1);
}
```

---

## 6. Components: the complete set and the state matrix

Every component ships in every state in the Living Kit (screen 36). A missing cell is a defect.

| Component | Rest | Hover (pointer) | Pressed | Focus | Selected | Disabled | Loading | Empty | Error |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Primary button | gold fill | fill darkens 6% | darkens 12% | 2 px ring | n/a | `--tx-off`, tap explains why | spinner replaces label, width kept | n/a | n/a |
| Secondary button | `--wb-2` plus hairline | `--wb-3` | `--wb-4` | ring | gold 2 px ring | as above | as above | n/a | red text under, never red fill |
| Quiet button | text only | `--wb-3` | `--wb-4` | ring | gold label | as above | as above | n/a | n/a |
| Destructive | outlined red | fill 12% | fill 20% | ring | n/a | as above | as above | n/a | n/a |
| Record | ring plus dot | n/a | scale .96 | ring | inner square, REC plus time | n/a | "Starting" with ring | n/a | "Cannot record" with reason |
| Icon button | 24 px glyph in 44 target | `--wb-3` | `--wb-4` | ring | filled glyph, gold | glyph `--tx-off` | n/a | n/a | n/a |
| Tool item | icon over 12 px label | `--wb-3` | `--wb-4` | ring | filled icon, gold label, 2 px gold line | label `--tx-off` | n/a | n/a | n/a |
| Tab | label | label primary | n/a | ring | 2 px gold underline | `--tx-off` | n/a | n/a | n/a |
| Chip / segmented | 6 px radius | `--wb-3` | `--wb-4` | ring | gold ring plus 12% wash | `--tx-off` | n/a | n/a | n/a |
| Slider | track, thumb, number, diamond | thumb grows to 20 | thumb 24 | ring on thumb | n/a | greyed | n/a | n/a | out-of-range value shown amber with triangle |
| Toggle | 44 by 24 | n/a | n/a | ring | gold track | `--tx-off` | n/a | n/a | n/a |
| Text field | `--wb-2`, 1 px input border | border `--tx-3` | n/a | gold 2 px ring | n/a | `--tx-off` | n/a | placeholder `--tx-3` | red text plus icon under field |
| Select / menu | like field plus chevron | | | ring | row gold tick | | skeleton rows | "Nothing to choose" | n/a |
| Clip | type fill, glyph, highlight | n/a | n/a | ring | gold 2 px ring plus handles | n/a | skeleton thumbnails | n/a | red triangle plus "Missing media" |
| Card (project, asset) | `--wb-2` | `--wb-3` | `--wb-4` | ring | gold ring | dimmed with reason | skeleton | empty state | error row |
| Sheet | slide-up, 16 px top radius, 44 px handle | n/a | n/a | focus trapped | n/a | n/a | skeleton | one sentence plus one action | inline error plus retry |
| Toast | `--wb-4`, 6 s, Undo | n/a | n/a | focus on Undo | n/a | n/a | n/a | n/a | stays until dismissed |
| Dialog | only for irreversible actions | | | focus trapped | | | | | |
| Progress | step name, percent, time left, Cancel | n/a | n/a | Cancel focusable | n/a | n/a | the progress itself | n/a | "Stopped at 40%. Nothing was lost. Try a lower setting" |
| Badge (Pro, AI, Metered, New) | per 5.3 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| Meter | ramp ok, warn, rec; number beside | n/a | n/a | n/a | n/a | "No microphone" | n/a | "-60 dB" idle | n/a |

---

## 7. Layout system

| Class | Width | Layout |
| --- | --- | --- |
| Phone portrait | under 600 | One column. Bottom bar for destinations on hubs; hidden inside a project. One sheet at a time, **at most 40 percent of screen height**. |
| Phone landscape | under 900 wide, under 500 tall | Left tool rail (72 px). Sheet becomes a right side panel (320). Preview keeps at least 55 percent of width. |
| Tablet | 600 to 1023 | Preview plus one side panel (320). Rail if landscape, bottom row if portrait. |
| Desktop | 1024 and up | Media (280), preview, inspector (320 to 420), full-width timeline. Side rail replaces the bottom bar. |

Safe areas always respected (`env(safe-area-inset-*)`). Soft keyboard never hides the active field or the primary action. Fixed header height 56 (hub) or 48 (workbench). Page padding 16 phone, 24 tablet, 32 desktop. Test widths: 360, 390, 430, 600, 768, 1024, 1280, in both orientations, with no sideways scroll.

---

## 8. Every screen, precisely

Each entry gives the **kind** (Hub or Workbench), **main object**, **one main action**, the **regions**, the **states** and the **signals it may use**. "Existing content kept" means the current features stay; this spec governs structure, chrome and states.

### 8.A Public and entry

**1. Splash** (`splash.js`) · Hub · object: gold mark · action: none.
- First frame is static: gold mark (96 px) centred on `#0C0C0D`, available before any script. No spinner for 1000 ms; then a 2 px gold progress line along the bottom at 40 px above the safe area. Out in 200 ms (opacity only). Never shown on a warm start.
- Errors: if load exceeds 8 s, one sentence "Still loading. Check your connection." and a Retry quiet button.

**2. Landing** (`landing.html`) · Public · object: the product · action: Open Studio.
- Sections in order: hero (headline, one primary action, a looping real cutout demo clip, not an illustration), the three promises (Room, Edit, Go live) as three equal cards, a feature row for each of the nine items on the page today (Blur, Audio studio, Editor, On-screen name, Second camera, Rooms, Run the show), pricing summary linking to Plans, footer with Privacy and Terms.
- One gold fill (hero action). Display type uses Space Grotesk. 3D hero art stays but must not exceed one animated element on screen; reduced motion shows the still frame.
- States: studio not open shows a disabled button with "Opening soon" (the existing `studioOpen` flag).
- No gradient banners; no stock photos of people.

**3. Sign in and create account** (`auth.html`) · Hub · object: the form · action: Continue.
- One card, 440 px max, centred. Tabs Create account, Sign in (underline tabs). Fields: name (create only), email, password with show toggle and a live rule list. Primary: Continue. Below: Continue as guest (quiet), Forgot password (link).
- States: loading keeps button width; wrong password "That email and password do not match. Try again or reset your password."; offline "You are offline. Guests can still record and edit on this device."; success moves to Home.

**4. Reset password** (`reset-password.html`) · Hub · action: Send link / Set password. Same card. Success "If that email has an account, a link is on its way."

**5. Privacy and Terms** (`privacy.html`, `terms.html`) · Hub · object: text · action: none.
- Reading column 680 px, 17/26 body, table of contents sticky on desktop, a "not ready to publish" banner in warning (triangle plus word) while business fields are empty (existing behaviour kept).

### 8.B Hubs

**6. Home** (`home.html`) · Hub · object: Your takes and the one question "What are you making?" · action: New.
- Layout unchanged. Order: header (logo, account), "What are you making?" with the primary action (gold, one), "Record in a room" row with room thumbnails ("More rooms" link), "Your takes" grid, a quiet row for Meet. Tool shortcuts use the tool-row component, 12 px labels.
- Cards show type glyph and duration; Pro corner marker where used. Skeleton cards while loading.
- Empty: "Make your first recording." and one button "Open Studio".
- Error: "Genesis could not load your recordings." plus Retry (existing copy kept, set in error text with icon).
- Offline: a banner row "Offline. Your saved work is still here." in info style.

**7. Library** (`library.html`) · Hub · object: thumbnails · action: Open.
- Header 56: title, search icon, filter icon, overflow. Filter chips (All, Takes, Projects, Exports, Rooms, Audio, Pro). One grid: 2 columns at 360, 3 at 600, 4 to 6 above; tiles 16:9 for video, square for rooms; duration bottom-left, type glyph top-left, Pro corner top-right.
- Long-press (or Select) enters selection mode: ring becomes numbered, a bulk bar appears (Share, Duplicate, Move to, Delete with 6 s undo). Footer line: storage used with a bar, and Backup.
- Empty: "Nothing here yet. Record or import a video." with two buttons. Loading: skeleton grid. Error: "Could not read your library. Your files are safe." plus Retry.
- Clean-camera copies (`meta.cleanOf`) are hidden.

**8. Projects** (`projects.html`) · **Decided: folded into Library.** One grid with filters (All, Takes, Projects, Exports, Rooms, Audio) replaces the page. Why this is better, not just tidier: rule 12 (one place for a thing); the five destinations stay five; there is one search, one selection mode, one storage meter and one delete-with-undo instead of two that drift apart; and the master spec already makes Library the home of takes, projects and exports (W2).
- **Safe retirement, in order:** (1) parity check: every action on Projects (open, rename, delete, delete environment) exists in Library; (2) move "Delete this environment?" into Library's Rooms filter; (3) `projects.html` becomes a redirect to `library.html` that keeps old links and bookmarks working, with the filter pre-selected (`?filter=rooms`); (4) nothing is deleted from storage; (5) remove the file only after one release with no hits.
- If the parity check finds something Library cannot do, it is added to Library first; Projects is never retired with a feature missing.

**9. Environments** (`environments.html`) · Hub · object: room cards · action: Create environment.
- Grid of rooms with name, kind (Photo, Generated, Mine), size. "Create an environment" opens a sheet: a text box "Describe a space", a ratio picker, a generate button with the AI mark and, if metered, a cost chip. Progress shows steps and Cancel. Removing asks "Remove environment?" naming it.
- Honest note under the generator: what leaves the device, if anything. Generated rooms carry the AI mark.

**10. Plans** (`subscription.html`) · Hub · object: plan comparison · action: Choose.
- Two or three plans side by side (stacked on phone), each listing included Pro items by name, price, billing period, restore. A "Pay by bank transfer" section with account details and a copy button per field, then a "Questions" accordion.
- No countdowns, no strike-through fake prices, no pre-selected upsell. The current plan is marked with a success check and the word "Current".
- Pro is the violet badge here, never gold. One gold fill: the chosen plan's button.

**11. Settings** (`settings.html`) · Hub · object: groups · action: none.
- Grouped list: Profile, Appearance (hub theme: Light, Dark, System; accent is fixed gold; density Beginner, Creator, Professional), Studio defaults (device tier, keep clean camera copy, cutout quality Auto, Fast, Best), Security, Storage (used, persistent storage status, backup, clear cache), Account (sign out, delete account with a typed confirmation), Diagnostics (model names appear only here; build version; copy report).
- Rows 56 px, label left, value right, chevron. Destructive rows use text only until confirmed. "Are you sure?" dialog names the consequence.

**12. Profile** (`profile.html`) · Hub · object: you and your studio · action: Make a recording or Upgrade.
- Header (avatar, name), Plan card, Recent recordings (3), Invite a creator (copy link), More. Empty: "Make your first recording." Upgrade card only when on a free plan, one sentence and one button.

### 8.C Studio

**13. Studio shell and modes** (`studio.html`) · Workbench · object: live picture · action: Record.
- Modes in a segmented control: **Setup, Live, Edit, Broadcast**. Setup shows tools; Live collapses the inspector; Edit opens Recordings; Broadcast opens the dock (screen 25).
- Phone portrait: top bar 48 (back, project name, save state, Setups menu), preview (fills available height), status strip ("Cutout: Auto · 24 fps", cutout shows AI mark), tool row (48 px items, 12 px labels, scrolls), then the record row (flip, **Record 56 px**, focus). A tool opens a sheet of at most 40 percent; the preview keeps at least 40 percent. Tap the active tool again to close.
- Landscape and tablet: left rail 72; preview centre; inspector docked 320.
- Camera not started: preview shows a still with "Start camera" (primary). Camera denied: "Camera is blocked. Allow it in your browser's site settings, then tap Start camera. You can also import a video." Heat: warning triangle "Running warm. Quality lowered to keep recording." (the governor's honest line).
- Saved setups: a menu listing named setups; Save current; each row shows the room thumbnail.

**14. Studio recording state** · Workbench · object: live picture · action: Stop.
- Controls recede to 40 percent opacity except Record and the timer. The only colour: record ring, dot, "REC 0:42" tabular. Chapter marker button stays. No animation except the dot. Storage warning appears only when under 10 minutes of free space, as warning with triangle. Closing the tab recovers the draft ("Recovered your last recording. Open it.").

**15. Studio tool panels.** All 17 tabs share the sheet or inspector pattern (screen 13). Grouped for navigation into six, each with its panels and their one purpose:

| Group | Panel (tab name) | Contains | Signals |
| --- | --- | --- | --- |
| **Scene** | Scene (`env`) | Room picker grid, Scene Wizard, desk, position, light sliders | AI mark on generated rooms |
| | Looks | Colour looks (LUT grid with live previews), exposure, tint, temperature | none |
| | Framing (`composition`) | Size, position, desk edge, auto-frame | none |
| | Realism | Tone match, shadow, light wrap, grain, with a Before/After hold button | AI mark on auto tone |
| | Mask (`refine`) | Edge softness, hair detail, fringe clean, with a matte view toggle | none |
| | Quality | Cutout quality Auto, Fast, Best; resolution; frame rate; live heat and fps readout | warning on heat |
| **Camera and mic** | Camera | Device, resolution, flip, focus, exposure lock | error on denied |
| | Audio | Mic, input level in dB, voice preset, noise removal, duck | meter ramp, AI mark on denoise |
| **Content** | Graphics | Lower third, ticker, clock, banner, card, countdown, scoreboard, social, QR, brand kit (colours feed the Editor) | none |
| | Teleprompter (`prompter`) | Script, speed, size, mirror, remote | none |
| | Captions | Live captions on/off, language, style, **model size shown before download** | AI mark, metered if limited |
| | Show | Rundown of steps; Next, Back; keyboard keys toggle | none |
| | Content | Overlay media and logo | none |
| | Presets (`templates`) | Saved setups and project templates | Pro on premium templates |
| **Output** | Go Live (`live`) | Stream address (WHIP), token, **Check before going live**, Go Live | success, warning, error list |
| | Recordings | List of takes with thumbnails, duration, size; open in Editor | none |
| **Advanced** | Advanced | Engine diagnostics, models, cache, flags. Model names allowed here | none |

Every panel has: a title, grouped controls with Reset per group, an empty state, and "Why unavailable" text when a control is disabled.

**16. After record / Your take** (`take.html`) · Workbench · object: the take · action: Edit.
- Full-bleed playback, auto-plays muted with a tap to unmute, scrubber with timecode. Below: **Edit** (gold, 48), then Share or download and Record again (secondary, side by side). A line: "Saved to your Library · 0:42 · 18 MB". If a clean copy exists: "Room can be changed in Editor."
- Empty ("No takes yet. Record one in Studio.") and error ("This take could not be opened. It is still in your Library.") exist.

**17. Camera pages: Camera, Remote, Direct** (`cam.html`, `remote.html`, `direct.html`, `record.html`) · Workbench.
- *Camera* (phone used as a second camera): full-screen preview, a code and QR to pair, connection badge (connecting, connected, reconnecting, lost), Mic mute, Flip, End. Dark, no tool chrome.
- *Remote* (control Studio from a phone): large Record and Stop (56 px), Next and Back for the Show, teleprompter speed, status mirror. One-hand layout, buttons in the lower third.
- *Direct*: Background and Quality sheets over the preview; same rules as Studio sheets.
- *Record* ("Camera and Edit", legacy): replaced by Studio plus Editor; redirects when parity is proven. Until then it uses workbench tokens and shows "Saved recordings" as a list.

### 8.D Editor family

**18. Editor** (`editor-pro.html`) · Workbench · object: preview and timeline · action: Export.
- Phone: top bar 48 (back, project name, save state, **Export gold**); preview (top third, min 30 percent of height); transport row 44 (undo, redo, play, timecode `0:07 / 0:31`, full-screen); timeline; tool row or sheet. Fixed centre playhead.
- Tool row, nothing selected: **Media, Text, Audio, Effects, Captions, Ratio, Room** (Room appears when the project has a clean take). Clip selected: **Split, Speed, Volume, Cutout, Animation, Adjust, Delete**. Text selected: **Edit, Font, Style, Animate, Delete**. Audio selected: **Volume, Fade, Denoise, Split, Mix, Delete**. Mix is in the bar and opens screen 21.
- *v3.1:* Export sits top-right on every workspace. Mix is in the tool bar (and Mix has its own header with "< Picture"). Save state ("Saved", "Saving", "Offline, saved on device") in the same corner as Library and Studio.
- Layers top to bottom: text, overlay, video, audio. Ghost rows when empty.
- Empty project: the timeline shows one drop zone "Add clips" (primary) over the empty lanes.
- Autosave never rewrites media. A second tab opens read-only with "Open in this tab" action.

**19. Editor sheets** · each opens at most 40 percent height on phone.

| Tool | Sheet contents | Notes |
| --- | --- | --- |
| Media | Picker (screen 20) | |
| Text | Presets grid (live previews), templates, then Style: font, size, colour (brand swatches first), bold, italic, background, animation in, out, loop | Brand kit colours appear first |
| Audio | Add music, sound effects, voiceover record, extract audio | Licence shown per asset; Pro badge |
| Effects | Video effects and transitions as **live-rendered previews**, intensity slider, apply to clip or all | Pro and Metered badges where relevant |
| Captions | Auto captions (**download size shown first**), language, style presets, Edit by words (screen 22), import SRT | AI mark; warning if model not downloaded |
| Ratio | 9:16, 1:1, 4:5, 16:9, custom; background (blur, colour) | |
| Room | Room grid, recipe sliders (tone, shadow, light wrap, grain), Before/After hold | AI mark |
| Clip: Speed | Normal, curve editor; presets; slider plus number | |
| Clip: Volume / Fade | Slider, number, keyframe diamond, fade in/out handles | |
| Clip: Cutout | On/off, quality Auto, Fast, Best, edge softness, refine; progress with Cancel when baking | AI mark; Export re-mattes at 720 px or higher |
| Clip: Animation | In, out, loop presets, duration | |
| Clip: Adjust | Brightness, contrast, saturation, exposure, tint, temperature, hue, vignette, grain, fade, blur, Reset per group | |

**20. Media picker** · Workbench sheet or full page · object: media grid · action: Add.
- As specified in 2.1: 3 columns phone, 4 to 6 tablet, 1 px gaps, duration bottom-left (12 px tabular on 60 percent black scrim, 5.7:1 white), select ring 24 px bottom-right (2 px white ring; picked: gold fill with **order number** in `#17130D`). Header: close, tabs Videos, Photos, All (2 px gold underline), Albums menu. Tray appears at first pick: ordered thumbnails (drag to reorder), total length, gold "Add 3 clips".
- Empty: "No videos on this device." plus Import. Permission denied: "Allow access to your videos in Settings, or pick files." with a Pick files button.
- Very large libraries load by page; scroll position remembered.

**21. Mix** (`mix.html`, `audio.html` redirects) · Workbench · object: audio lanes · action: Back to picture.
- Top bar: "< Picture", "Mix", loudness readout **"-16.0 LUFS"** with success check when within 1 LU of target (warning triangle otherwise). Lanes (one per audio-carrying track): name, M, S, volume slider with number, waveform (fine mirrored lines), live meter with a dB number. Below lanes: Voice chain as a row of toggles (Rumble cut, Compress, Limit, Denoise with AI mark); Match target; Export WAV; Save to Library.
- Same playhead as Editor both ways. Clipped peaks mark the lane with an amber triangle. Empty: "No audio in this project. Add audio" opens the Editor audio sheet.
- *v3.1:* Denoise is built (RNNoise, runs on the device, needs a 48 kHz audio device and says so when it cannot start). A disabled control always says why on tap.

**22. Edit by words** (`transcript.js`) · Workbench sheet · object: transcript · action: Cut.
- Words flow as text, 17/26. Tap selects; drag selects a range (gold wash). Actions along the sheet's bottom: **Cut from video** (primary), Fix word, Play selection, Undo. Playback highlights the current word in gold underline. Low-confidence words get a dotted underline and a tooltip "Check this word".
- Cutting works on normal-speed clips on the main track (current limit, stated in the sheet). Loading: "Listening… 40%" with Cancel. Not downloaded: size and "Download model" first.

**23. Export sheet** · Workbench sheet · object: settings · action: Export.
- As in 2.1, improved: Resolution slider with named stops (480, 720, 1080, 2K, 4K) and number field; Frame rate stops (24, 25, 30, 50, 60); Quality (Smaller, Recommended, Higher); Format (MP4, WebM fallback explained only when used); live **estimate row: size, time, free space**. Pre-flight list: Pro items by name with "Replace with free", missing media, loudness result (success or warning), cutout re-matte note ("Cutout will be rendered at 720 px or higher. About 3 min"). Button **Export** gold.
- During export: progress with step name, percent, time left, Cancel; leaving the page offers to keep going. Finish: "Saved to Library · 1080p · 21 MB" with Share, Download, Edit again. Failure: "Export stopped at 40%. Your project is safe. Try 720p." with a one-tap lower setting.
- Low tier devices default to 720p with 1080p behind a warning.

### 8.E Live

**24. Meet** (`call.html`) · Workbench · object: faces · action: Mute / Leave.
- *Not set up:* an info card ("Live calling is not set up on this deployment") with links to Studio and Library; no fake room.
- *Join:* name, room code, **Check camera and mic** (preview, live level in dB), a one-line honest note "Up to 4 people. Calls connect directly and may fail on strict networks", and **Join** (gold). If no relay is configured: warning with triangle "No relay is set up, so calls may fail on mobile data." The word **Preview** appears until two phones hold 15 minutes on mobile data.
- *Room:* equal tiles (1: full; 2: stacked or side by side; 3 to 4: 2 by 2), name label and connection badge on each (connecting, reconnecting, lost; never colour alone), gold ring on the current speaker. Controls: Mic, Camera, **Record**, Leave (destructive icon, 48 px). Room code and Copy invite link in the top bar.
- *Recording:* Record asks every person; each sees "Maria wants to record this call. Recording includes your camera and voice. Allow it?" with Allow and No. Recording starts only when all say yes. A record-red banner with "Recording" shows on every screen. Saved to Library with the source "call".
- *Drop:* "Reconnecting… (try 2 of 6)", then a Rejoin button; camera stays on.

**25. Broadcast** (a Studio mode) · Workbench · object: program output · action: Go live (hold to end).
- Dock over the Studio preview (max 46 percent height, scrollable): status line (pill "OFF AIR" or "LIVE", timer `04:12`, health text), Scenes row (Show steps, up to 8, numbered), Graphics row (Title, Ticker, Time toggles), Level (meter plus dB number), **Local copy** toggle, **Go live** (gold, 48) which becomes **Hold to end** (destructive, fill grows over 1.5 s; releasing early cancels; Enter or Space held works too).
- The pre-flight gate runs on Go live; warnings need a second tap within 30 s ("Go live anyway").
- Reconnecting: "Reconnecting. Your local copy keeps recording." with warning triangle. Stream address missing: "Set your stream address in Go Live first."

### 8.F System surfaces

**26. Offline and sync banner** · persistent row under the top bar: "Offline. Editing keeps working; sharing needs a connection." Info style, never red.

**27. Permissions** · pre-prompt sheet before the browser prompt: why (one sentence), what is not sent anywhere, Continue and Not now. After denial: the "blocked" copy with steps.

**28. Storage** · warning at under 10 minutes of recording space; "Storage nearly full" sheet with Clean up (lists the biggest items with sizes) and Backup. When storage is full during recording: stop safely, keep what was captured, say so.

**29. Model download** · any model over 5 MB shows its name only in Diagnostics, otherwise its job ("Cutout, high quality") with size, Wi-Fi hint and Download or Not now. Progress with Cancel; resumable.

**30. Update available** · quiet row in Settings and a one-time toast "Update ready. Reload to apply." with Reload. Never reloads mid-edit.

**31. Onboarding / first run** · three cards at most, skippable: Room, Record, Edit. Each is one sentence and a real screenshot. Ends in Studio with the camera prompt. Never repeated after Skip.

**32. Toasts, dialogs, menus** · toast 6 s with Undo, never over the timeline lanes while scrubbing; dialogs only for irreversible actions and always name the thing; menus are lists of 48 px rows with the shortcut at the right on desktop.

**33. Shortcut sheet (desktop)** · `?` opens a list of keys: Space play, S split, Delete remove, M marker, Z undo, Shift+Z redo, J K L shuttle, arrows nudge a frame, Ctrl/Cmd+E export, `+` `-` zoom. Same keys as CapCut and Premiere where they agree.

### 8.G Admin and internal

**34. Admin** (`admin.html`) · table of users with search, filter (plan, active), row actions in an overflow menu, export CSV. Light hub theme, dense rows (40 px, pointer only). Access requires the admin flag; otherwise "Not available".

**35. Internal labs** (`benchmark.html`, `blindtest.html`, `longpipe-lab.html`, `ppmatting-lab.html`, `tests.html`, `components.html`, `design.html`, `desklabel.html`, `editor-classic.html`) · tools for the team. Workbench tokens, a fixed "Internal" label (info, with word), not in navigation, not precached, `noindex`. `editor-classic.html` redirects to the Editor once nothing links to it.

**36. Living Kit** (`kit.html`) · the visible quality bar: every component in section 6 in every state, both themes, at 360, 390, 430, 768 and 1280, plus the colour budget, collision table and contrast results run live. It must pass its own lint.

---

## 9. Pro, AI, Metered and New: one rulebook

- **Pro badge:** 20 px violet, same corner on every card; stays on the clip after use (the v1 research said CapCut's badge does not persist after use; not re-verified); a count shows in the toolbar.
- **Free account:** can preview and place any Pro asset. The lock lands at export, with every Pro item listed and a one-tap "Replace with free".
- **Paywall sheet:** what is included, price, restore, close. It never blocks the preview and never has a countdown.
- **AI mark:** sparkle plus "AI" on any model-backed feature; the real size and job are shown before a model downloads.
- **Metered chip:** only where a quota exists; neutral until 0 left, then warning.
- **New dot:** 6 px info blue, cleared after the first open of that feature.
- The free versus Pro split and watermark policy are the owner's business decision; the design supports either.

---

## 10. Libraries (the packs question)

- **Effects and transitions are code** (shaders we write): no licensing, tiny download, tunable. Thumbnails are live-rendered previews of the real effect.
- **Colour looks:** LUTs we author. **Fonts:** open-licence (OFL) only, bundled. **Music and sound:** CC0 or licensed partner catalogues, licence stored per asset. **Stickers and shapes:** an original vector set; no copied characters or brand marks. **Templates:** a JSON format on the existing project and Show engine; creator submissions with moderation and revenue share are Later.
- **Never copy or scrape CapCut assets.**

*v3.1:* code-rendered effects use `"preview": "live:EdPreviews.fx(name)"` and `sizeKB` of the shader; recorded `.webm` previews are for assets that cannot render live.

```json
{ "id": "fx.glitch.rgb", "type": "effect", "name": "RGB Split",
  "license": "own", "author": "Genesis", "tags": ["glitch","retro"],
  "pro": false, "ai": false, "metered": false,
  "preview": "previews/fx.glitch.rgb.webm", "sizeKB": 6 }
```
Lazy-load by category; cache for offline; show size before any download over 5 MB.

---

## 11. Copy bank (exact wording)

| Situation | Copy |
| --- | --- |
| Camera denied | "Camera is blocked. Allow it in your browser's site settings, then tap Start camera. You can also import a video." |
| Mic denied | "Microphone is blocked. Allow it in your browser's site settings. Recording without sound is possible." |
| Storage full | "Storage is full. Your recording so far is saved. Clean up to continue." |
| Heat | "Running warm. Quality lowered to keep recording." |
| Export failed | "Export stopped at 40%. Your project is safe. Try 720p." |
| Offline | "Offline. Editing keeps working; sharing needs a connection." |
| Call dropped | "Reconnecting… (try 2 of 6)" then "Connection lost. Your camera is still on. Rejoin" |
| Pro at export | "2 Pro items: Glitch, Aurora. Replace with free or upgrade." |
| Model download | "Cutout, high quality. 41 MB. Best on Wi-Fi. Download." |
| Recovered draft | "Recovered your last recording. Open it." |
| Empty library | "Nothing here yet. Record or import a video." |
| Disabled tap | "Not available: start the camera first." |

Rules: sentence case; no exclamation marks, emoji or "oops"; buttons are verbs; numbers carry units and tabular figures (`-16.0 LUFS`, `1080p`, `21 MB`); never name a model outside Diagnostics.

---

## 12. Accessibility (WCAG 2.2 AA, with AAA where stated)

Text 4.5:1; large text and controls 3:1 (inputs 3.6 to 3.8 verified). Targets: 24 px is the AA floor; **we hold 44 px (AAA, Apple) and 48 px for primary controls (Material)**, 8 px between adjacent targets. Visible 2 px focus ring on everything focusable. Skip link on every page, including the Editor. Never colour alone (5.8). The timeline exposes clips as a list with track, start and length; every gesture has a button. Meters also show numbers. Captions on exports and in Meet. Reduced motion and the system font scale (to 130 percent) are honoured. Screen-reader announcements for save state, recording state and progress use polite live regions.

---

## 13. Perceived speed is part of the design

- First frame is static and instant; skeletons, not spinners, for any wait over 200 ms.
- Scrub response under 100 ms on the low tier (cached proxies and low-resolution mattes in preview).
- Thumbnails are cached; lists page in; heavy models load only when used and show size first.
- Optimistic UI for rename, move and delete with Undo.
- Camera visible within 3 s of Start; cutout joins when ready ("Cutout loading").
- Under heat, lower matte size first, then frame rate, and say so.

---

## 14. The roof-edge checklist

Empty state with one action. Skeletons. Undo and redo everywhere plus an autosave indicator in the same corner. Haptics on snap, cut, record. Safe areas and notches. Contrast-passing focus rings. Tooltips with shortcuts on desktop. Error copy that says what happened and what to do. Screen-reader names. Long names truncate with an ellipsis and a tooltip. Offline state for every network feature. Rotation keeps the playhead, selection and open sheet.

---

## 15. Audit list: the tells of an unprofessional app

Any "yes" is a defect:
two greys for one role; two golds; two logos; a gradient, glow or shadow on a control; a pill that is not a status; a radius that is not 6, 10 or 16; text under 12 px (except ruler ticks); a coloured thing that is not a signal in 5.3; more than one gold fill; a label shrunk or abbreviated; a thumbnail that is a gradient instead of the real thing; a sheet over 40 percent height or over the timeline; a state shown by colour alone; a control with no focus, no name, or a missing disabled or error state; a model name outside Diagnostics; a limit revealed only at the last tap.

---

## 16. Quality gates (runnable)

1. **Token lint.** Fail the build if a workbench or hub stylesheet contains a hex colour outside `tokens.css`; a `linear-gradient` or `radial-gradient` on a control; a `border-radius` other than 6, 10, 16, 50% or 999px on a status tag; a `font-size` under 12 px outside `.ruler`; or `box-shadow` on a non-floating element.
2. **Contrast script.** Compute every foreground and background pair in 5.2 to 5.5 and the signal table; fail below 4.5 (text), 3.0 (controls and non-text).
3. **State matrix.** The Kit renders section 6 and a script confirms every cell exists.
4. **Size audit.** In a headless browser at 360 and 390 wide (*v3.1:* and every width in section 7, both orientations, on every screen), assert every interactive element is at least 44 by 44, every text node at least 12 px, no horizontal scroll, and the preview keeps at least 40 percent of height with any sheet open.
5. **Screenshot grid.** 36 screens by 5 widths by 2 orientations, charcoal and light for hubs; stored under `docs/design/shots/`.
6. **Real-device pass (owner).** A phone checklist for anything that cannot be proved headless; items stay **UNVERIFIED** until done.

---

## 17. Build order (D1 to D12)

Each is one reviewable change on a branch. `main` only with the owner's yes.

| ID | Build | Accepted when |
| --- | --- | --- |
| **D1** | One token file with the ramp, signals, content types, radii and type scale; old names aliased | No stray hex in workbench files; contrast script green; Home pixel-identical except shared tokens |
| **D2** | Component library and **Living Kit** (screen 36) with the full state matrix | Every cell of section 6 renders; screenshots at five widths |
| **D3** | Editor chrome and timeline (screen 18): tool row and rail, clip anatomy, waveform, ruler, fixed-centre playhead, snap guide, ghost rows, Pro corner | Labels 12 px never truncated; waveform is 1 px mirrored lines; Pro marker persists |
| **D4** | Media picker (screen 20) and Export sheet (screen 23) | Order numbers; live size, time, free space; pre-flight names Pro items; Metered chip separate from Pro |
| **D5** | Studio phone and landscape layout (screens 13 to 15): sheet at most 40 percent, tap-to-close, recording state | Preview at least 40 percent at 360 by 640 with any sheet open |
| **D6** | Studio panels (17 tabs) regrouped and restyled; AI and Pro marks; model size before download | Every panel has empty, disabled-with-reason and Reset |
| **D7** | Mix, Meet, Broadcast (screens 21, 24, 25) in workbench tokens | dB numbers on every meter; honest badges; record banner with word; hold-to-end |
| **D8** | Hubs: Home (tokens only), Library, Environments, Plans, Settings, Profile, Auth, Legal | Home layout unchanged; one gold logo; 12 px floor |
| **D9** | Take, Camera, Remote, Direct pages | One main action each; workbench tokens |
| **D10** | System surfaces (26 to 33): offline, permissions, storage, model download, update, onboarding, shortcuts | Each has copy from section 11 |
| **D11** | Library pipeline: manifest, live effect previews, authored LUTs, bundled OFL fonts, licence per asset | Every asset has a manifest entry; no gradient thumbnails |
| **D12** | Audit: lint, contrast, state matrix, size audit, screenshot grid, owner device checklist | Gates 1 to 5 green; gate 6 written for the owner |

---

## 18. Honest scoring (the rubric)

*v3.1 note:* the scores below grade the **document**. How much of it is built is in section 20.

The owner asked for 9.9 out of 10. A design document cannot honestly claim 9.9 before screens are built and used on a real phone, so the rubric separates what the document can earn from what only use can prove.

| Criterion | Weight | Score | Why |
| --- | --- | --- | --- |
| Coverage: every shipped screen and state specified | 20 | 9.8 | 36 screens, 17 panels, sheets, system surfaces. Remaining gap: screens added after today |
| Colour system correctness (computed, collisions found and fixed) | 15 | 9.8 | All pairs computed, two collisions and one hover failure fixed. Gap: no on-device colour check of Pro violet beside gold |
| Evidence and research | 10 | 9.2 | Primary screenshots, standards, design critique, tool docs. Gap: no user study with real Genesis users; two v1 claims unverified |
| Compatibility with the app and master spec | 10 | 9.8 | Explicit override table; Home untouched |
| Buildability: tokens, lint, order, acceptance checks | 15 | 9.7 | Paste-ready tokens, runnable gates. Gap: lint scripts not written yet |
| Accessibility correctness | 10 | 9.7 | Corrected target-size claim; keyboard, reduced motion, font scale. Gap: screen-reader pass untested |
| Professional character (anti-toy rules, discipline) | 10 | 9.7 | Rules testable; but taste is only proven in use |
| Honesty about limits | 10 | 10 | Unverified items are labelled |

**Weighted: 9.7 out of 10.** The remaining 0.2 to reach 9.9 cannot be written; it needs (1) the owner's free-versus-Pro and metered decisions, (2) the Kit built and viewed on a real phone beside gold, (3) one round of use by real creators. Anyone claiming 9.9 before that is guessing.

---

## 19. Decisions made, and what is still the owner's

**Decisions I made (overrule any):** Pro violet, AI cyan mark, Metered neutral chip; workbenches always dark and neutral (not tinted); gold limited to three jobs; flat fills; 12 px floor; radii 6/10/16; targets 44 with 48 for primary; Home layout unchanged; Projects folds into Library; internal labs get an "Internal" label.

**Decided by the owner (10 Dec):** Projects folds into Library (see screen 8).

**Still undecided by the owner: premium.** Until it is decided, build with every asset's `pro` flag set to `false` and `metered` set to `false`: the Pro badge, export checklist row, paywall sheet and metered chip are built and shown in the Kit, but nothing is locked and no free export gets a watermark. Deciding later is then one manifest edit, not a redesign.

**Still needed from the owner:** the free versus Pro split and watermark policy; whether anything is metered; confirmation that Pro violet is acceptable beside gold once seen on a screen.

**Sources read:** ixd.prattsi.org (CapCut Mac design critique); W3C WAI target-size notes; Shopify and Smashing Magazine summaries of WCAG 2.2 SC 2.5.8 and 2.5.5; Material Design dark theme (m2.material.io); Toptal and UX Planet dark-UI guides; Descript help (editor interface) and comparison reviews; DaVinci Resolve Cut page manual and Blackmagic edit page; Filmora write-up of CapCut's timeline toolbar; the owner's four screenshots.

---

## 20. Completion ledger (added in v3.1, 11 December 2026)

This section records, line by line, what the v3 design asks for and what the code does today. Every gap is numbered so it can be assigned, built and ticked off. Nothing here is a new design opinion; each line points back to a section above.

### 20.0 How this was audited, and what it cannot prove

- **Code audited:** the GitHub repository `HyperNoesis/dawn` (branch `main`, commit `f1ddb0b`, folder `genesis/`) with the owner's `genesis-our-work-only.zip` laid over it. The zip is the design work (D1 to D12).
- **Key finding (L-01):** `main` on GitHub does **not** contain the design work. 38 files exist only in the zip (kit, token components, audit tools, manifest, LUTs, `system-ui.js`) and 45 more differ from `main`, all newer than `main` (zip files dated 11 December 02:28, `main` commit dated 10 December 20:18), plus 180 screenshots. The zip's own STATUS.md says the push failed with a 401. Until it is pushed to a branch, the design layer exists only on one machine.
- **Run here and passing:** Gate 1 lint (18 stylesheets, 17 pages), Gate 2 contrast (65 pairs), Gate 3 state matrix (21 x 9 = 189 cells), Gate 4 size audit (20 screens at 360 and 390 wide), and the five unit suites.
- **Not run, cannot be run here:** anything needing a real phone, real camera, real network, a signed-in session, or a person. These are marked UNVERIFIED, never assumed done.
- **Status words:** DONE (found in code and matches the spec), PARTIAL (exists, but part of the spec is missing or different), NOT DONE (not found), UNVERIFIED (could not be proven here), OWNER (needs the owner's decision).
- **Honest limit:** "found in code" is a text search plus reading the file. It is stronger than a guess and weaker than using the screen. The Gate 1 to 4 results above are real runs.

### 20.1 Scoreboard

See 20.9 for the counts.

### 20.2 Delivery and repository

| ID | Status | Item | Evidence | Done when |
| --- | --- | --- | --- | --- |
| L-01 | NOT DONE | Design layer D1 to D12 is not on GitHub | `main` is `f1ddb0b`; no `tools/audit/`, `kit.html`, `docs/design/`, `css/*-v3.css`, `assets/manifest.json` | Pushed to a branch (for example `genesis/v3-design`), PR opened, owner says yes before anything reaches `main` |
| L-02 | NOT DONE | No record that the Projects-to-Library parity check (screen 8, step 1) was done | `projects.html` redirects, but no parity note exists in `docs/design/` | A short parity table (open, rename, delete, delete environment) with the Library control for each, committed |
| L-03 | NOT DONE | Retirement plan for `record.html` (screen 17) and `editor-classic.html` (screen 35) has no proof of parity or hit count | `editor-classic.html` still loads legacy CSS and is precached | Redirect added only after parity table and one release with no hits |
| L-04 | NOT DONE | Old variable names were aliased "for one release" (section 3) but no end date or removal task exists | `tokens.css` carries `--a-*`, `--g-*`, `--wb-*` and Editor names together | A dated task to delete aliases, with a lint that fails on any removed name |

### 20.3 Quality gates (section 16)

| ID | Status | Item | Evidence | Done when |
| --- | --- | --- | --- | --- |
| Q-01 | PARTIAL | Gate 1 lint covers 17 pages. These are not linted: `admin`, `audio`, `benchmark`, `blindtest`, `components`, `design`, `desklabel`, `editor-classic`, `home`, `index`, `landing`, `longpipe-lab`, `ppmatting-lab`, `privacy`, `reset-password`, `terms`, `tests` | `HTML` list in `tools/audit/lint.js` | Every hub and workbench page is in the list; labs and landing are listed with a written reason |
| Q-02 | NOT DONE | Lint reads only `.css` files and `<style>` blocks. It does not read inline `style=""` attributes or colours written by JavaScript | `studio.html` has 213 inline style attributes: radii of 7, 8 and 12 px, three `font-size:11.5px`, hex `#5e6ad2`; JS holds hex in `ed/panels.js` (9), `app.js` (5), `genesis-design.js` (7), `ed/previews.js` (3) | Lint extended to inline attributes and JS strings, with a short allow-list for user colour pickers and brand marks |
| Q-03 | PARTIAL | Lint's "floating" shadow exemption matches words like `bar`, `dot`, `thumb`, so a shadow on a control with that word in its class would pass | `FLOAT` regex in `lint.js` | Exemption narrowed to a named list of floating components |
| Q-04 | NOT DONE | Lint does not check "pill only on status tags" or "no emoji in chrome" (anti-toy items 2 and 3) | `lint.js` checks radius, gradient, font size, shadow, hex only | Two more rules added |
| Q-05 | UNVERIFIED | Gate 2 should compute every pair in 5.2 to 5.5 and the signal table. Hub tertiary text `#6E685C` does not appear in `contrast.md` | `grep 6E685C contrast.md` returns nothing | Contrast list generated from the token file itself so no pair can be left out |
| Q-06 | PARTIAL | Gate 4 ran at 360 and 390 only. Section 7 lists seven widths (360, 390, 430, 600, 768, 1024, 1280) in both orientations | `browser-audit.py` `WIDTHS` = 360, 390, 768, 1280 | All seven widths, both orientations, on every screen |
| Q-07 | PARTIAL | Gate 4 covers 20 screens. Not covered: landing, reset-password, admin, labs, Broadcast dock, Meet room, Edit by words, Export sheet open, system sheets | `SCREENS` list | Each screen and each sheet opened by the script, then measured |
| Q-08 | PARTIAL | Gate 5 screenshot grid holds 21 screens (180 images). Spec asks 36 screens x 5 widths x 2 orientations, hubs in both themes | `docs/design/shots/` | Full grid, regenerated by one command |
| Q-09 | NOT DONE | No script checks the colour budget (section 5.3): at most one gold fill, at most two signal colours at rest, 90 percent neutral chrome | none | Script that reads computed styles on each screen and fails over budget |
| Q-10 | NOT DONE | No script checks rules 8 and 12 (every component has every state; one place for a thing) on the real product, only in the Kit | Kit renders its own `gk-*` classes, not the product's `.btn` and `.chip` | See C-01 |
| Q-11 | UNVERIFIED | Gate 6 device checklist is written, not run | `DEVICE_CHECKLIST.md` | Owner ticks it on one Android and one iPhone |
| Q-12 | NOT DONE | The device checklist has no items for: Meet, Broadcast, Mix, Export, Edit by words, desktop Editor, keyboard shortcuts, reduced motion, 130 percent font scale, haptics, TalkBack or VoiceOver on the Editor timeline | `DEVICE_CHECKLIST.md` | Items added for each |

### 20.4 System: tokens, components, Kit

| ID | Status | Item | Evidence | Done when |
| --- | --- | --- | --- | --- |
| C-01 | PARTIAL | The Kit proves its own components, not the product's. Product buttons, chips and sheets use older class names | `kit.js` renders `gk-btn`, `gk-chip`; Editor uses `.btn`, `.chip` from `editor-pro.css` | Product screens use the Kit classes, or the Kit renders the product's real classes |
| C-02 | PARTIAL | Ten hub and camera pages still load legacy CSS (`genesis-system.css`, `atelier-tokens.css`, `ui.css`, `gx.css`). `atelier-tokens.css` still defines the old charcoal `#0F1114`, `#191C20` that section 3 says is replaced | `home`, `settings`, `subscription`, `profile`, `environments`, `privacy`, `terms`, `reset-password`, `call`, `cam`, `remote` link them; `home`, `settings`, `subscription`, `profile`, `environments` do not link `tokens.css` directly | On each hub, the computed canvas, panel and text colours equal section 5.5 values; legacy files unlinked |
| C-03 | NOT DONE | Gradients remain in legacy CSS that the lint skips: `genesis-system.css` 49, `splash.css` 14, `door.css` 29, `landing.html` 69, `gx.css` 5, `prelaunch.css` 2, `atelier-workspace.css` 1, `ui.css` 1, and one each in `design.html`, `editor-classic.html`, `ppmatting-lab.html` | grep for `gradient` | Each is classed as scrim, hero art (allowed on landing only) or removed. Which ones reach a button, card or chip on a hub is UNVERIFIED |
| C-04 | PARTIAL | Light hub tokens lack tertiary text `#6E685C` and a Pro pressed value | `tokens.css` light block | Both added and contrast-checked |
| C-05 | PARTIAL | Icons: spec is a 1.75 px stroke, one set. Editor and Home draw at `stroke-width="1.8"`; Mix, panels and picker use text glyphs (check, warning, sparkle, star, chevron) instead of icons | `editor-pro.html`, `home.html`; `mix.html`, `ed/panels.js` | One icon set at 1.75, with check, warning triangle, sparkle and chevron as icons |
| C-06 | NOT DONE | A user-facing Pro badge component. Pro appears as a clip corner (`procorner`) and a "PRO" text in the export list, each styled separately | `ed/ui.js`, `ed/panels.js`, `kit.js` | One shared Pro badge used on cards, clips, export rows and Plans |
| C-07 | NOT DONE | Paywall sheet (section 9): included items, price, restore, close, no countdown | no file contains "paywall" | Built, shown in the Kit, never blocking preview (nothing is locked until premium is decided) |
| C-08 | PARTIAL | Metered chip and New dot exist in the Kit only; no product screen uses them | `kit.js` | Hook points in Export, Environments generator and captions, switched on by the manifest flag |
| C-09 | NOT DONE | Kit is missing what screen 36 promises: width switcher (360, 390, 430, 768, 1280), orientation, colour budget readout, and the full 65-pair contrast table (it shows 8) | `kit.html`, `kit.js` | All four added |
| C-10 | PARTIAL | The collision table in the Kit is static text, not a live check | `kit.html` | Each rule enforced by Q-04 or Q-09 and linked |
| C-11 | NOT DONE | Tooltips with shortcuts on desktop (section 14) | no tooltip layer found | Title or tooltip on every icon button with its key |

### 20.5 Screens, one by one (section 8)

**A. Public and entry**

| ID | Screen | Status | What is missing or unproven |
| --- | --- | --- | --- |
| S01 | 1 Splash | UNVERIFIED | Files exist (`js/splash.js`, `splash-core.js`, `splash-route.js`, `css/splash.css`). Not confirmed: static first frame before script, 96 px mark on `#0C0C0D`, no spinner for 1000 ms, 2 px gold line 40 px above safe area, the 8 s "Still loading. Check your connection." with Retry, never on warm start. `splash.css` carries 14 gradients |
| S02 | 2 Landing | UNVERIFIED | `landing.html` (same as `index.html`) is outside every gate. 69 gradient references, 46 inline styles. Not confirmed: hero with a real cutout clip, three promises, nine feature items, pricing summary linking to Plans, "Opening soon" state, one animated element, still frame under reduced motion |
| S03 | 3 Sign in | PARTIAL | Guest button, forgot link, live rule list exist. Uses `door.css` with its own palette (`#0F1114`). Wrong-password copy is "That email and password do not match. Check them and try again." The spec copy is "...Try again or reset your password." Offline line "Guests can still record and edit on this device." not found |
| S04 | 4 Reset password | UNVERIFIED | Loads legacy CSS; not linted; success line "If that email has an account, a link is on its way." not confirmed |
| S05 | 5 Privacy and Terms | DONE | 680 px column, 44 px targets, banner with triangle and word (STATUS.md). Pages themselves are not in lint (Q-01) |

**B. Hubs**

| ID | Screen | Status | What is missing or unproven |
| --- | --- | --- | --- |
| S06 | 6 Home | UNVERIFIED | Not linted; does not link `tokens.css`; uses `genesis-system`, `atelier-tokens`, `home-v2`. Not confirmed: tool shortcuts use 12 px labels, Pro corner on cards, skeletons, offline banner row, exact empty and error copy |
| S07 | 7 Library | PARTIAL | Done: filters, search, list view, Move to, bulk bar, 6 s undo, storage bar, backup, error and empty copy, clean-camera copies hidden. Not found: numbered selection ring (spec: ring shows pick order), type glyph top-left and duration bottom-left on every tile not confirmed, filter icon and overflow in header, column counts 2/3/4 to 6 not confirmed |
| S08 | 8 Projects | PARTIAL | Redirect with `?filter=rooms` works. Parity table missing (L-02); "Delete this environment?" inside Library's Rooms filter not confirmed |
| S09 | 9 Environments | PARTIAL | Shape picker, AI mark, steps and Cancel exist but Cancel was never run end to end. Not confirmed: ratio picker, cost chip when metered, "Remove environment?" naming the room |
| S10 | 10 Plans | UNVERIFIED | Bank transfer and Questions exist. Not confirmed: "Current" with success check, Pro violet badge on included items, no countdown or strike-through, one gold fill |
| S11 | 11 Settings | PARTIAL | Storage, Clear cache, Diagnostics, Copy report, typed confirmation done. Missing: row chevrons (STATUS.md). Contradiction: the page offers "accent colour", the spec fixes accent to gold. Security group content is not defined in v3 (G-10) |
| S12 | 12 Profile | UNVERIFIED | Invite a creator exists. Plan card, upgrade card only on free plan not confirmed |

**C. Studio**

| ID | Screen | Status | What is missing or unproven |
| --- | --- | --- | --- |
| S13 | 13 Studio shell | PARTIAL | Mode switch exists in `studio-shell.js` (Setup, Live, Edit, Broadcast). Studio carries 213 inline styles, three 11.5 px texts, 5 legacy stylesheets. Not found: heat line "Running warm. Quality lowered to keep recording." as user-visible text. Not confirmed: status strip "Cutout: Auto · 24 fps" with AI mark, tap-active-tool-again closes sheet, preview at least 40 percent at 360 x 640 with every sheet open (Gate 4 checks 40 percent sheet height only on tested sheets) |
| S14 | 14 Recording state | UNVERIFIED | Controls receding to 40 percent, the only colour being the record ring, dot and "REC 0:42", storage warning under 10 minutes, draft recovery after tab close |
| S15 | 15 Studio panels | NOT DONE | The 17 tabs are a flat strip in the old order (Scene, Looks, Show, Audio, Camera, Framing, Realism, Mask, Graphics, Prompter, Captions, Content, Presets, Quality, Recordings, Go Live, Advanced). The six-group structure (Scene, Camera and mic, Content, Output, Advanced) is not built. Reset per group, empty state, and "Why unavailable" text per panel are not confirmed (D6 acceptance) |
| S16 | 16 Your take | PARTIAL | Auto-play, unmute, Edit exist. Not found: "Saved to your Library · 0:42 · 18 MB", "Room can be changed in Editor.", error "This take could not be opened. It is still in your Library." Empty "No takes yet" is there but not "Record one in Studio." |
| S17 | 17 Camera, Remote, Direct, Record | PARTIAL | Remote Record and Stop done (STATUS.md, not exercised live). Camera page has no Mic mute (spec lists Mic mute, Flip, End). Not confirmed: Remote Next and Back, teleprompter speed, status mirror, lower-third one-hand layout; Direct Background and Quality sheets over the preview |

**D. Editor family**

| ID | Screen | Status | What is missing or unproven |
| --- | --- | --- | --- |
| S18a | 18 Editor, tools | PARTIAL | Tool row for nothing, clip, text, audio selected exists. Not found: Delete left, Delete right, Select later, Select earlier |
| S18b | 18 Editor, desktop | NOT DONE | Section 7 desktop (1024 and up): Media 280, preview, inspector 320 to 420, full-width timeline. `editor-layout.css` only has a 600 px rule and a 72 px rail |
| S18c | 18 Editor, details | UNVERIFIED | "Add clips" drop zone on an empty project, second tab read-only with "Open in this tab", layers order text, overlay, video, audio, haptics on snap and cut |
| S18d | 18 Editor, wording | PARTIAL | The spec says "Mix" and "Export" sit top-right on every workspace, but Mix lives in the tool bar and only Export is top-right. See G-03 |
| S19 | 19 Editor sheets | PARTIAL | Speed curve editor, brand swatches first, SRT import, Ratio exist. Pro and Metered badges on Effects and Audio assets are not shown anywhere (premium off). Room sheet and Before/After hold not confirmed |
| S20 | 20 Media picker | PARTIAL | Videos, Photos, All tabs, order-numbered tray, durations done (D4). Not found: Albums menu. Not confirmed: copy "No videos on this device." with Import, "Allow access to your videos in Settings, or pick files." with Pick files, paged loading and remembered scroll |
| S21 | 21 Mix | PARTIAL | Lanes, M and S, volume with number, waveform, dB meters, LUFS with check or warning, voice chain, Match target, Export WAV, Save to Library, same playhead both ways done. Not done: clipped peak does not show the amber triangle (it only changes meter colour, which breaks rule 4). Empty state says "Nothing to mix yet" and offers no "Add audio" that opens the Editor audio sheet. Denoise is built (RNNoise) so the spec's "Coming soon" is out of date (G-02) |
| S22 | 22 Edit by words | PARTIAL | Exists (`ed/extras.js`, `ed/transcript.js`): tap words, Cut from video, normal-speed limit stated. Not found: low-confidence dotted underline with "Check this word" (the word model has no confidence field). Not confirmed: Fix word, Play selection, gold current-word underline, range drag wash, "Listening… 40%" with Cancel, model size before download |
| S23 | 23 Export | PARTIAL | Resolution stops, quality, estimate (size, time, free space), pre-flight rows (Pro, AI, warnings) done. Not confirmed: number field beside each slider, frame-rate stops, loudness row, cutout re-matte line with minutes, leave-page-keeps-going offer, one-tap lower setting on failure, low-tier 720p default |

**E. Live**

| ID | Screen | Status | What is missing or unproven |
| --- | --- | --- | --- |
| S24 | 24 Meet | PARTIAL | Not-set-up card, join with device check, honest note, no-relay warning, Preview chip, per-person consent, recording banner done. Still loads four legacy stylesheets and 19 inline styles (radii 4, 12, 16 px, off the 6/10/16 scale). Not confirmed: tile layouts for 1 to 4, gold ring on current speaker, "Reconnecting… (try 2 of 6)" then Rejoin, source "call" in Library. "Preview" removal needs two phones on mobile data for 15 minutes (owner) |
| S25 | 25 Broadcast | PARTIAL | `broadcast.js` has OFF AIR and LIVE, Local copy, Hold to end (1.5 s), reconnect line, stream-address line. Dock max 46 percent in CSS. Not confirmed: numbered Scenes up to 8, Graphics row, keyboard hold, "Go live anyway" within 30 s. Copy differs: "set your stream address in Go Live." vs "Set your stream address in Go Live first." |

**F. System surfaces**

| ID | Screen | Status | What is missing or unproven |
| --- | --- | --- | --- |
| S26 | 26 Offline banner | DONE | `system-ui.js`, `net-status.js`, Library. Not confirmed on Studio and Editor |
| S27 | 27 Permissions | DONE | Pre-prompt sheet and blocked copy exist; not run on a device |
| S28 | 28 Storage | PARTIAL | Low-storage sheet exists. Never run (STATUS.md). Biggest-items list with sizes and safe-stop-when-full during recording not confirmed |
| S29 | 29 Model download | PARTIAL | Sheet with size exists. Resumable download and Wi-Fi hint not confirmed; not run on a device |
| S30 | 30 Update | PARTIAL | Reload toast exists. "Never reloads mid-edit" not confirmed |
| S31 | 31 Onboarding | UNVERIFIED | `first-run.js` has Skip. Three cards at most, one sentence plus a real screenshot each, ends in Studio camera prompt not confirmed |
| S32 | 32 Toasts, dialogs, menus | PARTIAL | Toast with Undo exists. Menus as 48 px rows with shortcut at the right on desktop, and toasts never over the timeline while scrubbing, not confirmed |
| S33 | 33 Shortcut sheet | PARTIAL | Sheet exists. It lists keys that do nothing (see K-01) and a second help panel also opens on `?` from `ed/polish.js` (rule 12) |

**G. Admin and internal**

| ID | Screen | Status | What is missing or unproven |
| --- | --- | --- | --- |
| S34 | 34 Admin | NOT DONE | Outside lint and every gate; own radii 12 and 14 px; no tokens. Not confirmed: light hub theme, 40 px dense rows, overflow menu, CSV export, "Not available" without the flag |
| S35 | 35 Internal labs | NOT DONE | Spec: workbench tokens, fixed "Internal" label, `noindex`, not in navigation, not precached. Found: `noindex` only on `admin` and `components`; no "Internal" label on any lab; `sw.js` precaches `benchmark`, `blindtest`, `components`, `design`, `desklabel`, `tests`; `editor-classic` is not redirected |
| S36 | 36 Living Kit | PARTIAL | State matrix, theme toggle, 8-pair contrast, collision text. See C-01, C-09, C-10 |

### 20.6 Cross-cutting rules and sections

| ID | Status | Item | Evidence | Done when |
| --- | --- | --- | --- | --- |
| K-01 | NOT DONE | The shortcut sheet lists J K L shuttle, Ctrl or Cmd+E export, and `+` `-` zoom. The Editor's key handler does not implement them. It also lists Z and Shift+Z while the code uses Ctrl or Cmd+Z | `system-ui.js` KEYS vs `ed/ui.js` `onKey` | Implement the keys, or remove them from the sheet. Never list a key that does nothing |
| K-02 | NOT DONE | Editor to Mix handoff (200 ms, "audio lanes grow in place") and Studio to After-record (400 ms) are page loads, not animations | Mix is `mix.html` | Shared-element transition, or the spec states it is a page change |
| K-03 | NOT DONE | Haptics (section 5.9): light tick on snap, medium on cut and record start or stop. Only `remote.js` vibrates | grep `vibrate` | Added in Editor and Studio, off when the system is off |
| K-04 | UNVERIFIED | Reduced motion, 130 percent font scale, focus ring on every control, skip link on every page | partial grep; `admin` has no skip link | Tested per page |
| K-05 | UNVERIFIED | Screen-reader pass (Library tiles, Studio tabs, Editor timeline, sheets) | Roles and labels exist in `ed/polish.js` | Owner runs VoiceOver and TalkBack |
| K-06 | UNVERIFIED | "Captions on exports and in Meet" (section 12): captions in Meet are not confirmed | none | Built, or struck from the spec |
| K-07 | UNVERIFIED | Performance (section 13): scrub under 100 ms on low tier, camera in 3 s, heat order | no measuring script | Measured on a low-tier device |
| K-08 | PARTIAL | Copy bank (section 11): heat line missing from the UI; Pro-at-export line omits "or upgrade"; sign-in error differs from the spec; stream-address line differs | see S03, S13, S25 | Each of the 12 lines in section 11 found verbatim by a test |
| K-09 | PARTIAL | Libraries (section 10): 114 assets and licence per asset done. Missing: stickers and shapes vector set, template JSON format, music beyond 10 sounds. Manifest `sizeKB` is 0 for all effects, so "size before any download over 5 MB" cannot be checked | `assets/manifest.json` | Sets added, sizes measured |
| K-10 | OWNER | 39 room photos are marked licence `unreviewed` | manifest | Source and licence found for each, or photo replaced, before any paid release |
| K-11 | OWNER | 25 depth maps carry Apache-2.0 (Depth Anything V2 Small): attribution in `LICENSES.md` not confirmed | manifest | Attribution added |
| K-12 | OWNER | Premium: free versus Pro split, watermark policy, whether anything is metered, and whether Pro violet beside gold is acceptable on a phone | section 19 | Decision recorded; flags changed in the manifest only |
| K-13 | PARTIAL | Pro badge "stays on the clip after use" (section 9) is marked unverified against CapCut but is built; the "count in the toolbar" is not found | `ed/ui.js` | Count added |

### 20.7 Corrections to v3 itself

| ID | Section | What v3 said | What is true | Change made in this file |
| --- | --- | --- | --- | --- |
| G-01 | 5.4 | Gold ring is 3.3:1 or better on every clip fill | Computed: Video 3.33, Effect 3.14, Sticker 3.07, Adjustment 2.95, Text 2.76, Image 2.43, Audio 2.42. `contrast.md` already says so | 5.4 now states the real numbers and the keyline rule |
| G-02 | 21 | Denoise is shown disabled with "Coming soon" until built | Denoise is built (RNNoise, needs a 48 kHz device) | Text updated |
| G-03 | 18 | "Mix" and "Export" sit top-right on every workspace | Mix is in the tool bar and in Mix's own header; only Export is top-right | Text updated |
| G-04 | 10 | Manifest example has `preview` as a `.webm` | Built manifest uses `live:EdPreviews.fx(name)` for code-rendered previews | Both forms documented |
| G-05 | 16 | Gate 4 test widths are 360 and 390 | Section 7 asks for seven widths and both orientations | Gate 4 now says so |
| G-06 | 11 | Screen 11 says accent is fixed gold | Settings still says "accent colour" | Listed as S11 defect |
| G-07 | 17 | D2 says every cell renders "in the Kit" | Kit renders the Kit's own classes | Added C-01 as a D2 acceptance line |

### 20.8 Built but missing from v3 (now recognised)

These exist in the code and work, but v3 never described them. They are recognised here as part of the design so a future builder does not remove or duplicate them.

| ID | Feature | Where | Rule it follows |
| --- | --- | --- | --- |
| R-01 | Library list view (cards and list toggle, remembered) | `library-page.js` | One place for a thing |
| R-02 | Library folders and "Move to" (kept on this device; backup does not carry them) | `library-page.js` | Same |
| R-03 | Remote whitelist: remote can Record and Stop only when the camera is already on; never switches the camera on | `remote.js`, `d12-gates.test.js` | Constraints visible early |
| R-04 | Settings Diagnostics with a Copy report that contains no names or email | `settings.html` | Never name a model outside Diagnostics |
| R-05 | Studio model download sheet, camera and microphone explanation sheet, low-storage sheet | `studio-v3.js` | Screens 27 to 29 |
| R-06 | Environments shape picker | `environments.html` | Screen 9 |
| R-07 | Authored colour looks (8 `.cube` LUTs) and live effect and transition previews | `assets/luts`, `ed/previews.js` | Section 10 |
| R-08 | Asset manifest with `pro`, `ai`, `metered` flags all false until premium is decided | `assets/manifest.json` | Section 19 |
| R-09 | The five automated gates and the unit suites | `tools/audit`, `tools/unit` | Section 16 |
| R-10 | Meet on workbench tokens with 48 px controls and a visible Check camera and mic step | `call.html` | Screen 24 |

### 20.9 Scoreboard (filled in)

Ledger lines with a status: **79**.

| Status | Lines |
| --- | --- |
| DONE | 3 |
| PARTIAL | 37 |
| NOT DONE | 21 |
| UNVERIFIED | 15 |
| OWNER decision | 3 |

Screens: three are fully done (S05 Privacy and Terms, S26 Offline banner, S27 Permissions). The large middle is built but incomplete. Admin and the internal labs (S34, S35) are not started on the design. The gates all pass, but they test the Kit and 20 of the 36 screens, so a green gate does not mean the whole app conforms.

### 20.10 Build order to finish (D13 to D20)

Each is one reviewable change on a branch. `main` only with the owner's yes.

| ID | Build | Closes | Accepted when |
| --- | --- | --- | --- |
| D13 | Push the design layer to a branch and open a PR | L-01 | Branch is on GitHub; owner reviews |
| D14 | Real lint: all pages, inline styles, JS colours, pills, glyph icons | Q-01 to Q-04, C-03 | Lint fails on a planted violation of each kind, and passes on the tree |
| D15 | One component set: product uses Kit classes; full Kit (widths, budget, 65 pairs) | C-01, C-02, C-04 to C-10, Q-09, Q-10 | Computed colours on every hub equal section 5.5; legacy CSS unlinked |
| D16 | Studio: six groups, status strip, heat line, Reset per group, why-unavailable | S13 to S15 | Every panel has empty, disabled-with-reason and Reset |
| D17 | Editor: desktop three-region layout, Delete left and right, Select later and earlier, Albums, shortcut keys that match the sheet, haptics | S18a, S18b, S20, K-01, K-03 | Keys and sheet agree in a test |
| D18 | Mix and Edit by words: clipped triangle, Add audio link, confidence underline, Cancel and percent | S21, S22 | Each line of screens 21 and 22 found by a test |
| D19 | Entry and admin: splash, landing, reset, admin, labs on tokens with Internal label, noindex, not precached | S01 to S04, S34, S35 | Gates 1 to 4 include them |
| D20 | Audit round 2: seven widths, both orientations, 36 screens, device checklist extended | Q-05 to Q-08, Q-11, Q-12, K-04 to K-07 | Gates 1 to 5 green; gate 6 handed to the owner |

### 20.11 Gaps in v3's own wording (to decide, not to build)

| ID | Question |
| --- | --- |
| G-08 | Screen 15 groups the 17 tabs into six, but names only five group headings (Scene, Camera and mic, Content, Output, Advanced). Which tabs form the sixth? Suggested: split Scene into Scene and Picture (Looks, Realism, Mask, Quality) |
| G-09 | Screen 31 says "a real screenshot" per card but no source or update process is named |
| G-10 | Screen 11 lists a Security group with no contents |
| G-11 | Screen 34 names no columns beyond "plan, active" and no row actions beyond "overflow menu" |
| G-12 | Share sheet (Share or download) appears on screens 7, 16, 23 but has no spec of its own |
| G-13 | Duplicate (screen 7 bulk bar) has no stated behaviour for projects with media |
| G-14 | No spec says what is shown when two rules collide on a small screen (for example sheet 40 percent against keyboard open) |

### 20.12 Closure update (12 December 2026, `main` after the v3 merge)

Section 20 above was written against an older `main` (`f1ddb0b`). The design layer is now on `main` and the partial, screens, studio, shortcut, components and final code passes have landed (see `docs/design/STATUS.md`). Gates 1 and 2 pass on `main` (31 pages, 69 contrast pairs), the unit suite passes, and the full screenshot grid exists (Q-08, 506 images). This table replaces the status of every line that changed.

| IDs | Now | Note |
| --- | --- | --- |
| L-01 | DONE | Design layer is on `main` |
| L-02 | DONE | `PARITY_projects_to_library.md`, `projects-library-parity.md` |
| Q-01 to Q-06, Q-08, Q-09 | DONE | Lint covers every hub and workbench page; inline styles, pills and emoji checked; seven widths; budget gate passes |
| C-04 to C-07, C-09 to C-11 | DONE | Light tokens, 1.75 px icons, shared Pro badge, paywall example in the Kit, Kit widths and 69 pairs, live look-alike table, desktop tooltips |
| C-08 | DONE (off) | Metered chip and New dot hooks, off until `flags.json` is switched |
| S13 to S16, S18a, S21, S33, S34, S35 | DONE | Studio groups and heat line, take lines, Editor clip tools, Mix clipped triangle and Add audio, one help sheet, Admin on tokens, labs marked Internal and not precached |
| K-01 to K-03, K-06, K-08, K-13 | DONE | Keys match the sheet, 200 ms cross-fade (not a shared-element handoff), haptics on snap, cut, record, copy bank test |
| L-03 | OPEN (owner) | `editor-classic.html` and `record.html` stay until a phone parity run and one release with zero hits |
| L-04 | OPEN | Alias end-date task not written |
| C-01 | OPEN | Product still uses its own button, chip and sheet classes; the Kit renders its own |
| C-02, C-03 | OPEN (owner kept legacy CSS) | 15 pages still link legacy CSS; `door.css` and the landing hero keep gradients on purpose |
| S18b | PARTIAL | Desktop has stage, 400 px side panel and full-width timeline; no separate left Media column |
| S20 | PARTIAL | No Albums menu |
| S22 | PARTIAL | Low-confidence underline is built, but the transcription worker sends no confidence value |
| S17 | OPEN (decision) | Camera page has no Mic mute: the phone camera stream is video only |
| K-09 | PARTIAL | Music beyond the current sounds needs licensed audio |
| Q-07, Q-10 | PARTIAL | Some sheets and the Kit-versus-product class check are not covered |
| S01, S02, S04, S06, S10, S12, S24, S28 to S32 | UNVERIFIED | Built; need a phone, a signed-in session or two devices |
| Q-11, Q-12, K-04, K-05, K-07 | OWNER | Device checklist, screen-reader pass, timing on a low-tier phone |
| K-10, K-11, K-12, G-08 to G-14 | OWNER | Photo licences, attributions, premium split, open wording questions |

Nothing in the OPEN, UNVERIFIED and OWNER rows can be closed by code alone: each needs a real device, a person, a licence or a decision.
