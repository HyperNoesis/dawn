# v1.04 UltraMatte install experience

- New `js/ultramatte-install.js` (loaded before `app.js`, precached by `sw.js`, cache bumped to v169).
- Before any download: a consent card ("Genesis UltraMatte is about to be used") with size (models + AI runtime), time estimate,
  connection, free space, mobile-data and low-battery warnings. "Not now" downloads nothing and leaves the camera off; Start re-asks.
- During download: live progress bar, MB done of total, speed, time left, current file, 3-step chips, screen wake lock, persistent storage request.
- Patience copy tied to real progress (25/50/75/90 % milestones, slow-signal reassurance, "loading into memory" stage).
- Already-installed phones skip consent and see a short "Starting UltraMatte, no download" card.
- Automated browsers (`navigator.webdriver`, `?ultramatte=auto`, `vs_ultramatte_autoinstall=1`) skip consent so gates never hang. `?ultramatte=ask` forces it.
- Camera still never starts before UltraMatte is ready; no lower engine is substituted.
