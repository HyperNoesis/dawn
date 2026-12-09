# v1.11 White & Gold (token theme)
- White & Gold is now a real theme in css/atelier-tokens.css (gold fill #C99A36, gold text #85600D). Dark still works (Settings > Appearance).
- Default mode is light; saved choices are respected. nav.js / design-system.js no longer force dark.
- css/ui.css shell colours (--u-*) now read the shared tokens. css/app-light.css and the JS theme injection are removed.
- Home rebuilt in home.html + css/home-v2.css: New recording / Edit a video, line-icon tools, takes, room preview with a clean bar under the picture.
- Page titles use one sans font (gx.css). Logo sits on a small ink tile.
- Guests: recordings now use this device (storage.js); fixes "could not load your recordings" and the Audio error.
- Editor: css/editor-light.css linked directly in editor-pro.html.
- sw.js cache bumped to v223. DELETE css/app-light.css from the repo if it is still there.
- Studio: preview frame now takes the exact shape of the output (no black bars, centred on the soft canvas); phone tool sheets take the lower half so the picture stays visible while adjusting; gold selected states; light slider and level tracks; iris/orb now gold. sw.js cache v224.
