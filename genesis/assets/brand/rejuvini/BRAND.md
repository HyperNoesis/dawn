# Rejuvini identity

**The idea: one centre.** Rejuvini is the central AI, so the whole mark is drawn from one point.
The ring, the core, the cut and the angle of the leg all start there. The R is the name, the round
shoulder is a rising sun, the pillar is what a civilisation stands on, the gold leg is the next step.

## Which file
| Use | File |
|---|---|
| Mark on dark / on light / one colour | `rejuvini-mark.svg` / `-mark-light.svg` / `-mark-mono.svg` |
| Small buttons on any theme (23px and under) | `rejuvini-mark-adaptive.svg` |
| Round AI button (tab bar, chat avatar) | `rejuvini-badge.svg` |
| Name with mark, side by side or stacked | `rejuvini-lockup*.svg`, `rejuvini-lockup-stacked*.svg` |
| Name alone | `rejuvini-wordmark*.svg` |
| App icon, favicon | `rejuvini-app-icon.svg`, `app-icon-*.png`, `favicon*` |
| Living mark for any app | `rejuvini-mark.js` |
| Hero art, one-page overview | `rejuvini-hero-3d.jpg`, `rejuvini-brand-board.jpg` |

The wordmark is custom lettering saved as outlines, so no font is needed.

## Colour (contrast measured, WCAG ratio)
| Pair | Ratio |
|---|---|
| Ivory `#F4EFE6` on ink `#070B16` | 17.2 |
| Spark gold `#E9C27A` on ink | 11.7 |
| Deep ink `#0F1730` on white | 17.7 |
| Deep gold `#9A6A12` on white | 4.7 |
| Small-mark sapphire `#3B6CFF` on ink / white | 4.5 / 4.4 |
| Small-mark gold `#BC842B` on ink / white | 6.1 / 3.2 |

All clear the 3:1 minimum for graphics.

## Rules
- Keep clear space of one pillar-width around the mark.
- Under 48px use the files made for small sizes; keep the name at 16px tall or more.
- One spark per lockup: the gold lives in the mark. The gold dot on the last *i* is for the name alone.
- Don't recolour, rotate, stretch, outline or add effects. Sunrise and 3D are for icons and hero art, not for the flat mark.

## The living mark
```html
<script src="rejuvini-mark.js"></script>
<rejuvini-mark state="idle" size="96"></rejuvini-mark>
<rejuvini-mark badge state="listening" size="64"></rejuvini-mark>
<script>document.querySelector('rejuvini-mark').level = 0.6; // live voice volume, 0 to 1</script>
```
| State | What moves |
|---|---|
| idle | the core breathes |
| listening | waves travel in: it is taking you in |
| thinking | a spark orbits the core |
| speaking | waves travel out: it is giving back |

Reduced-motion settings are respected. It is not wired into the Genesis screens yet.

## Why it is built this way
| Decision | What it is for |
|---|---|
| It is plainly an R | a new name is learned faster when the symbol spells its first letter |
| Three simple shapes | easy to recognise, remember and redraw |
| One centre, one repeated cut | order that people can feel, even before they see the guides |
| A single point inside the ring | the eye goes there first; it reads as attention |
| Round top, flat footing | warm and approachable above, steady below |
| Leg falling forward | movement and a next step |
| No sparkle, brain or robot | stands apart from the usual AI symbols |
| No religious or national symbol | travels across cultures |
| Works in one colour | cheap to print, stamp and stitch |
| Flat vectors, small files | fast on weak phones and slow networks |

These are design intentions, not proven effects. The honest test is showing it to people
and asking what they think it is.

## Before a public launch
Run a trademark search on the name **Rejuvini** and on the mark. That has not been done.
