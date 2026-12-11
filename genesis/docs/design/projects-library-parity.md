# Projects to Library parity (screen 8, step 1)

Checked 11 December 2026 by reading `js/projects-page.js` (old Projects) against `js/library-page.js` (Library). The four actions the spec names are all present. Seven further Projects actions are not, and the spec says those are added to Library before `projects.html` is removed (the redirect is already in place and nothing is deleted from storage).

## The four required actions

| Action | Projects (old) | Library (now) | Same? |
| --- | --- | --- | --- |
| Open | Tap a recording to open a player; Environments card links to Studio | Tile link "Open <name>" goes to Editor, Take or Environments by kind (`hrefOf`) | Yes |
| Rename | Menu, Rename, inline field, "Renamed" toast | Name field on every tile (`rename`), works for takes, projects and rooms | Yes |
| Delete | Menu, Delete..., soft delete with undo | Delete on the tile (`del`), hidden at once, 6 s undo, then committed | Yes |
| Delete environment | Dialog "Delete this environment?" then "Environment deleted" | Same wording now: `GenesisSystem.confirm('Delete this environment?', ...)` before a room is hidden, then the same 6 s undo | Yes (added with this change) |

## Projects actions that Library does not have yet

| Action | Where it lives today | What to do |
| --- | --- | --- |
| Favourite | Projects menu | Add a favourite toggle and a Favourites chip |
| Tags | Projects menu, "Tags..." | Add tags to the tile menu, and search them |
| Download | Projects menu | Library's Share and Backup cover files; add a plain Download on the tile |
| Transcribe / Re-transcribe | Projects menu (needs a key) | Offer on the tile menu, or remove from product if transcription moves to the Editor only |
| Download captions SRT and VTT | Projects menu | Same as above |
| Use in Studio (rooms) | Projects menu on an environment card | Add to the room tile |
| Edit this | Projects menu | Library tiles already open the Editor, so this is covered |

Until the first six are added, the redirect stays and `projects.html` is not deleted (step 5 needs one release with no hits).
