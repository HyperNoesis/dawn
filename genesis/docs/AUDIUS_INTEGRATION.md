# Genesis Music Library

Genesis Editor's Audio panel includes a provider-backed music library. Audius is the first catalogue provider; the library UI is deliberately independent of Audius so additional catalogues can implement the same provider contract.

## User workflow

1. Open a Genesis Editor project and choose **Audio**.
2. Browse Discover, Tracks, Playlists, Artists, Saved or Recent.
3. Search the Audius catalogue or filter tracks by genre.
4. Preview a track in the persistent library player.
5. Save tracks locally as metadata references, or add eligible tracks to the editor timeline.
6. Edit the resulting native audio clip with Genesis timeline controls: position, trim, fades, gain, EQ and ducking.
7. Export using Genesis' audio mix and media encoder pipeline.

## Architecture

- `js/ed/audius.js` implements the Audius read-only catalogue and stream provider.
- `js/ed/music-library.js` implements the provider registry, local saved/recent collections, player dock and library experience.
- `js/ed/engine.js` owns timeline preview playback.
- `js/ed/export.js` resolves Audius track references again at export time and decodes/mixes stream data in memory.
- Project data persists track IDs and attribution metadata, not catalogue audio bytes.

A future catalogue provider can be registered with `EdMusicLibrary.registerProvider(id, provider)`. A provider must supply `searchTracks`, `getStreamUrl` and `addToTimeline`; the UI uses optional discovery methods for playlists and artists.

## Access and rights

The library previews only publicly streamable tracks. Full video export is deliberately more restrictive: the current automated path accepts the default Audius Open Music License and blocks gated tracks, API-key-restricted tracks and alternative licences that require separate review. It retains artist/source/copyright metadata and provides copyable attribution after export.

This is an implementation guard, not a legal determination that every track may be used in every commercial or distribution scenario. Do not download or persist Audius catalogue audio. Stream resolution and export must succeed at runtime; failures must stop export rather than silently omit selected music.

## Validation

The unit suite covers provider route wiring, track/playlist/artist normalisation, preview availability, export eligibility and credit generation. Live Audius service availability, CDN CORS and Android-device encoder support still require real-device validation.
