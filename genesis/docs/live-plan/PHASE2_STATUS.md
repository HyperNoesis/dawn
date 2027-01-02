# Phase 2 status (2 January 2027)

2.1-2.3 built: classes, stream (posts, comments, links, 20 MB files, who can post), class call (members only, schedule, `.ics`). 2.4: privacy text, no-recording note, 18+ only.
VERIFIED: live unit tests; migrations on Postgres 16 with stub `storage` schema; `tests/sql/class_rls.sql`; both screens at 390 px with sample data.
UNVERIFIED: real Supabase (including file upload and download), a real class call, phones.
**Not deployed:** apply `20270103`, `20270104`, `20270105` in order, then deploy `live-token` (`index.ts`, `core.mjs`, `db.mjs`, JWT check on).
Open: lawyer check and guardian consent before any under-18 use.
