# v1.10 splash and smart entry

- New splash: the Q-mark is drawn in as a lens, a champagne key light sweeps across it, three honest status lines (device, camera support, who you are) resolve, then the ring opens like an iris onto the page. About 2 s on a first-ever visit, about 1 s after, a still 0.35 s fade under reduced motion, cheap fade instead of the full-screen iris on lite phones. Tap or any key skips. Hard ceiling 3.5 s.
- Smart entry: js/splash-route.js runs first in the landing page head. A device with an account or a returning guest studio goes straight to Home (replace, so Back does not bounce), and the splash plays on Home. `?stay=1` or arriving from inside the app keeps the landing page. `?nosplash=1` turns it all off.
- Installed app cold start (display-mode standalone) gets the short splash on Home.
- Never starts the camera, asks for a permission, or downloads a model. Automated browsers (CI audits) skip it unless `?splash=force`.
- Files: js/splash-core.js (pure logic), js/splash-route.js, js/splash.js, css/splash.css, tools/unit/splash-core.test.js. SW cache v200.
- VERIFIED: unit test passes; real Chromium run (new visitor, redirect to Home, stay, blocked storage, heavy landing) passed. UNVERIFIED: real phone, Safari, Firefox. Known: landing preloads can start before the redirect on a slow link (a window.stop() fix was tried and left out, untested). Skip-tap and reduced-motion timings were only checked on a slow software-GL box.

# v1.11 splash polish

- Fixed: the logo sat in a faint dark square (its drop shadow was clipped by the ring-reveal mask). The shadow now follows the logo's shape.
- New: a slow breathing champagne halo behind the ring, very faint film grain, and the iris now opens from the ring's own hole with a soft feathered edge and a thin champagne rim riding it. The logo leaves early with a small push, so no ghost of it is left over the page.
- Fixed (slow links): a returning visitor sent to Home no longer downloads the 3D engine (three.js, ~670 KB) or the landing scene script; the landing page paints plain ink while it leaves, so it never flashes. Heavy preloads and landing3d.js are now injected only when the visitor stays.
- Lite phones skip halo animation, grain and rim. Reduced motion shows a still halo, no rim. SW cache v201.
- VERIFIED: unit test; real Chromium: new visitor, returning guest to Home (no three.js request), ?stay=1, reduced motion, no page errors. UNVERIFIED: real phone, Safari, Firefox. Still known: the two hero images can start loading before the redirect on a cold first redirect (usually served from the offline cache).

# v1.12 splash -> landing for everyone, and the new sign-up screen ("the door")

- Splash now always leads to the landing page. Sending returning visitors straight to Home is kept in the code but switched off (ROUTE_RETURNING = false in js/splash-core.js; ?route=1 tries it for one visit). Unit test covers both.
- auth.html rebuilt in the landing page's look: ink, ivory, champagne, Space Grotesk + Instrument Serif. Own stylesheet css/door.css, so the app theme switcher can never turn it cream again.
- A real presenter (cutout-laugh on the Midnight room) with LIVE and Cutout cards; the lower third shows the name you type, live. No podcast picture, new Q logo.
- "Start free" on the landing page opens auth.html?mode=signup: "Create your studio." Plain auth.html opens on "Welcome back." Sliding switch between the two, reset password has its own title.
- "Try it first, no account" is a clear second choice. Form errors in the page's own voice, spinner + "Creating your studio" while busy, all sign-in / sign-up / reset / guest logic unchanged.
- VERIFIED (real Chromium, phone + desktop): Start free -> sign-up mode, live name, validation messages, tab switch, reset and back, show password, guest -> Home, no page errors. NOT run: a real sign-up against Supabase (did not create test accounts on the live project). SW cache v202.
