# Retiring record.html and editor-classic.html (L-03)

The spec says the redirect comes only after a parity table and one release with no hits. This file is the table and the plan. **No redirect has been added**, because parity is not proven yet and hits are not measured yet.

## record.html (screen 17, "Plain camera and edit later")

| What it does | Replacement | Proven? |
| --- | --- | --- |
| Start camera, no background or model | Studio, Start camera, cutout set to Off | Not proven: needs a phone run |
| Record, list saved recordings | Studio Record, Library takes | Studio and Library are built; not run on a device |
| "Add background" on a saved recording | Editor, Cutout and Room on a clip | Built; not compared one to one |
| Linked from `studio.html` line 93 as "Plain camera & edit later" | Remove the link first | Open |

## editor-classic.html (screen 35)

| What it does | Replacement | Proven? |
| --- | --- | --- |
| Older Editor | `editor-pro.html` | Open: no feature list was made of classic; run both on one project and list differences |
| Loads legacy CSS (`genesis-system.css`, `atelier-tokens.css`) and is precached | Unlink legacy CSS after the redirect | Open |

## Hit counting without any server

Each legacy page now adds one to a counter kept on the device (`genesis.legacy.hits`, shown in Settings, Diagnostics, Copy report). The owner asks testers to paste their report; a release with every report at 0 is "one release with no hits".

## Order

1. Run the two tables on a real phone and fill the "Proven?" column.
2. Remove the Studio link to `record.html`.
3. Ship one release with the counter.
4. If every report shows 0 hits, replace each page with a redirect to Studio or the Editor, then remove them from `sw.js`.
