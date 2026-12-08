# Genesis UI audit (Phase D, step 1)

Measured on 2026-12-08 with Playwright in Guest mode: phone 390x844 and desktop 1280x800, all 33 pages. Script: `tools/ui_audit/audit.py`. Screenshots are not committed. "Small" = visible tap targets under 40 px on phone.

## Headline numbers
- 31 HTML pages, 11 stylesheets (369 KB), 243 `!important` in genesis-system.css alone, 7 separate `:root` token blocks. atelier-tokens.css, gx.css and others are loaded AFTER genesis-system.css as override layers.
- Zero console errors on every page (phone and desktop). The app is stable; the problems are structure and flow.
- 10 pages are not part of the product (dev labs, tests, old landing/editor copies, an empty stub). They ship to production.
- landing.html and index.html are the same page (7 differing lines, 112 KB each).
- Studio is 87 script tags, 297 KB app.js, 213 inline style attributes. Not touched until the shell and design system are in.

## Flow findings (taps counted on phone, from Home)
| Goal | Before | After this change |
|---|---|---|
| Record | Record here > Start camera > Record = 3 | 3 (unchanged) |
| Edit a past recording | More > Editor > New > Create > pick > Add = 6 | Library > card menu > Edit this = 3 |
| Open the Editor | More > Editor = 2 | Editor tab = 1 |
| Switch theme / sign out | avatar > item = 2 | Me > item = 2 |
- After sign-in the app forgot where you came from: protected pages redirected to plain auth.html (no `next`), and the allow-list rejected editor-pro.html, call, profile, plans. Fixed in this change.
- Library empty state is covered by the bottom tab bar on phone (content did not clear the bar). Fixed by the new shell layout.
- Navigation had 10 destinations: 4 tabs + a More sheet on phone, a grouped 9-item sidebar on desktop. Editor (a main product) was hidden in More.
- First visit to Home opens a 3-step modal over the content. Left for the Home migration.

## Page by page
| Page | User goal | Result | Small targets | Console errors | Notes |
|---|---|---|---|---|---|
| admin.html | Admin: users | loads | 1/1 | 0 | Not referenced from the app |
| audio.html | Clean up and mix audio | loads | 1/10 | 0 | Reached only via More; loads gx.css override layer |
| auth.html | Sign in / create account / guest | loads | 4/12 | 0 | Good phone layout. After sign-in only 7 page names are allowed in ?next=, editor-pro.html is not one of them |
| benchmark.html | Dev: realism benchmark | redirects to home.html | 3/28 | 0 | Dev tool shipped in the app |
| blindtest.html | Dev: blind test | redirects to home.html | 3/28 | 0 | Dev tool shipped in the app |
| call.html | Live call with the studio look | loads | 1/10 | 0 | Reached only via More; loads gx.css override layer |
| cam.html | Phone as second camera | loads | 0/3 | 0 | Pairing target page, own UI |
| components.html | Dev: old component gallery | redirects to home.html | 3/28 | 0 | Replaced by ui-kit.html |
| design.html | Dev: old design reference | redirects to home.html | 3/28 | 0 | Replaced by ui-kit.html |
| desklabel.html | Dev: labelling tool | redirects to home.html | 3/28 | 0 | Dev tool shipped in the app |
| direct.html | Direct capture | loads | 1/2 | 0 | No shared shell |
| editor-classic.html | Old editor, kept one release | loads | 1/10 | 0 | Delete after one release (still referenced by 2 files) |
| editor-pro.html | Edit videos | loads | 1/3 | 0 | Own CSS (clean). Not in the tab bar: 2 taps deep on phone. Own home/back instead of the shared shell |
| environments.html | Choose a room/background | loads | 1/42 | 0 | Duplicates the Environments tab on Projects; top-level tab for what is a Library subset |
| home.html | Start a recording fast, see recent takes | loads | 3/28 | 0 | Studio is 1 tap, but a 3-step onboarding modal covers the first view (screenshot); Editor needs More > Editor |
| index-classic.html | Old landing | loads | 6/10 | 0 | Not referenced anywhere. Delete |
| index.html | Public entry (same as landing) | loads | 5/27 | 0 | See landing.html. 34 !important |
| landing-classic.html | Old landing | loads | 5/25 | 0 | Not referenced anywhere. Delete |
| landing.html | Convince and start free | loads | 5/27 | 0 | Near-duplicate of index.html (7 diff lines, 112 KB each), 37 !important, 2 inline style blocks, 5 small tap targets on phone |
| longpipe-lab.html | Dev: lab | loads | 4/8 | 0 | Dev tool shipped in the app; 4 of 8 tap targets small |
| ppmatting-lab.html | Dev: lab | loads | 14/15 | 0 | Dev tool shipped in the app; 14 of 15 tap targets small |
| privacy.html | Legal | loads | 7/11 | 0 | 7 of 11 tap targets under 40 px (text links) |
| profile.html | Account details | loads | 2/14 | 0 | 14 inline style attributes; guests are redirected nowhere useful (menu hides Profile for guests) |
| projects.html | Find, play, rename, download, edit a recording | loads | 1/16 | 0 | Empty-state button hidden behind the bottom tab bar on phone (main content does not clear the bar); no way to edit a take before this change |
| record.html | Plain camera + edit (older flow) | loads | 1/3 | 0 | 23 scripts, no shared shell; overlaps Studio "Plain camera" and Editor |
| remote.html | Phone as teleprompter remote | loads | 0/10 | 0 | Pairing target page, own UI |
| reset-password.html | Reset password | loads | 3/6 | 0 | 3 of 6 tap targets under 40 px |
| settings.html | Preferences | loads | 1/19 | 0 | Reached via avatar menu on phone and More; gx.css override layer |
| studio.html | Pick a room, start camera, record | loads | 2/30 | 0 | Own chrome (topbar, tool rail, transport); 87 script tags, 213 inline style attributes, 297 KB app.js; shell hidden by an inline style |
| subscription.html | Plans | loads | 1/12 | 0 | Icon shared with Editor in the old nav (both used "layers") |
| terms.html | Legal | loads | 10/14 | 0 | 10 of 14 tap targets under 40 px (text links) |
| tests.html | Dev: test runner | redirects to home.html | 3/28 | 0 | Dev tool shipped in the app |

## Decisions taken from the audit
1. Shell first: five destinations (Home, Studio, Editor, Library, Me). Bottom tab bar on phone, side rail on desktop. Library = Projects (recordings, environments). Me = profile, plans, settings, appearance, audio, live call, sign out.
2. One stylesheet for new work: `css/ui.css`, built on the editor's tokens (dark base, champagne key), 8-pt spacing, one type scale, 48 px controls, safe-area padding, reduced motion.
3. Old shell CSS is deleted (not overridden): sidebar, bottom tab bar, top bars, more sheet, profile menu, command palette, app-shell grid.
4. Remaining migration order: Home, Library (projects + environments), Settings/Profile/Plans, landing/auth/door, Studio last.
5. Delete candidates once nothing references them: landing-classic, index-classic, landing-new, editor-classic (after one release), components, design. Dev labs move behind the existing dev gate and out of the precache.
