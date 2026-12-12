# Phase 0 status (Genesis Editor Master Plan)

Previous session's work (media/GPU/export/timeline forks) was never pushed, so Phase 0 is being rebuilt in small, tested pushes: one or two steps at a time.

| Step | State | Notes |
|---|---|---|
| 0.1 Make the ground safe | partly done earlier (W0 baseline on main) | 3 failing tests still to explain; scorecard needs a real phone |
| 0.2 Schema v4 + migration | **done in code** (this push) | 5 fixtures built from real `model.js`; swap in 5 real exported projects when available (`editor/tests/fixtures/*.json` are auto-picked up) |
| 0.3 Command bus + history | next | `core/commands` |
| 0.4 Media pipeline | not started | needs a real low-end phone spike |
| 0.5 GPU compositor | not started | needs golden frames on a real GPU |
| 0.6 Export on new engine | not started | depends on 0.4, 0.5 |
| 0.7 Import / VFR (F055) | not started | pure VFR maths can be done in Node; ingest worker needs a browser |
| 0.8 Timeline editing (F133) | timecode maths done (this push) | `core/timeline` editing ops still to do |
| 0.9 Beat-CapCut items | not started | B14 resume exists; B22 test pending |
| 0.10 Phase gate | not started | |

Not ticked in the master plan yet: "done" also requires a check on a real phone.
