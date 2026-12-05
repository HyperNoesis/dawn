# v1.10 splash and smart entry

- New splash: the Q-mark is drawn in as a lens, a champagne key light sweeps across it, three honest status lines (device, camera support, who you are) resolve, then the ring opens like an iris onto the page. About 2 s on a first-ever visit, about 1 s after, a still 0.35 s fade under reduced motion, cheap fade instead of the full-screen iris on lite phones. Tap or any key skips. Hard ceiling 3.5 s.
- Smart entry: js/splash-route.js runs first in the landing page head. A device with an account or a returning guest studio goes straight to Home (replace, so Back does not bounce), and the splash plays on Home. `?stay=1` or arriving from inside the app keeps the landing page. `?nosplash=1` turns it all off.
- Installed app cold start (display-mode standalone) gets the short splash on Home.
- Never starts the camera, asks for a permission, or downloads a model. Automated browsers (CI audits) skip it unless `?splash=force`.
- Files: js/splash-core.js (pure logic), js/splash-route.js, js/splash.js, css/splash.css, tools/unit/splash-core.test.js. SW cache v200.
- VERIFIED: unit test passes; real Chromium run (new visitor, redirect to Home, stay, blocked storage, heavy landing) passed. UNVERIFIED: real phone, Safari, Firefox. Known: landing preloads can start before the redirect on a slow link (a window.stop() fix was tried and left out, untested). Skip-tap and reduced-motion timings were only checked on a slow software-GL box.
