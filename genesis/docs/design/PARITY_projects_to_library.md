# Projects to Library parity (screen 8, step 1; ledger L-02, S08)

`projects.html` redirects to `library.html?filter=rooms`. Every control that Projects had must exist in Library before the redirect is trusted.
Checked by reading `js/projects-page.js` against `js/library-page.js` (11 December 2026). Not exercised on a device.

| Projects control | Library control | Where | Found |
| --- | --- | --- | --- |
| Open a recording | Tap the tile | `library-page.js` card click | yes |
| Rename a recording | Title field on the tile (`rename(it, name)`) | line ~111 and 118 | yes |
| Delete a recording, undo for a few seconds | Delete with 6 s Undo toast, bulk bar Delete | `bDel`, `commit` | yes |
| Duplicate a recording | Duplicate icon (`duplicate(it)`) | line ~112 and 124 | yes |
| Tags edit | not in Library | | **missing**, open item |
| Rename a room (custom environment) | Same rename, `kind === 'room'` branch | line 121 | yes |
| Delete a room | Delete, `kind === 'room'` branch | line 165 | yes |
| Confirm "Delete this environment?" naming the room | Library deletes with Undo; the typed-name dialog lives in `environments.html` ("Remove environment?") | | **differs**, the spec wording is not in Library |

Result: parity is not complete. Two open items: tag editing, and the room delete confirmation wording. `projects.html` stays a redirect; do not remove `projects-page.js` until both are closed.
