# Phase 3 status (2 January 2027)

3.1 document stage built (`js/live/present.js`): host or co-host shows a PDF or picture (15 MB cap), viewers follow or look back, late joiners get the current page. The file travels through the call (LiveKit byte stream); nothing is stored.
VERIFIED: `tests/live_present_e2e.py` (two browsers, local LiveKit 1.14.1).
UNVERIFIED: LiveKit Cloud, real phones, large files, the full `live.html` screen around the stage.
Known gap: if the presenter drops and rejoins, they must choose the file again.
3.2 pointer and drawing built (tap points, drag draws); tested in the two-browser test.
3.3 desktop screen share built for host and co-host, one at a time, host can stop it. UNVERIFIED in any browser.
3.5 layouts built (More, Layout): presenter picks, a viewer can override. UNVERIFIED in a browser.
3.6 recording built (`js/live/record.js`): host only, every person must say yes, newcomers pause it, saved to the host Library. VERIFIED consent flow in `tests/live_record_e2e.py`; the recorded picture and sound are UNVERIFIED. Held in memory until stopped: closing the page loses it.
Not built: 3.4 Studio presenter. 3.7 rehearsal not run.

Deployed 2 January: migrations `20270103` to `20270105` were found applied; `live-token` v3 deployed with JWT check on.
