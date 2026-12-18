# Audius integration in Genesis Editor

## What the user can do

The Audio panel's Audius library provides track discovery, search, genre filtering, playlist browsing, artist browsing, saved tracks, recent listening history and an in-editor preview player.

A track can be added to the Genesis timeline only when the current Audius metadata contains an explicit Audius Open Music License (OML) signal and no stream, API-key or access restriction blocks it. An empty licence field is unknown, not permission. Alternative licences such as CC BY or NC variants may be previewed when publicly streamable, but are not automatically eligible for video synchronisation/export.

## Architecture

- `js/ed/s47-music-logic.js`: Audius API provider, metadata normalization, eligibility checks, waveform retrieval, native timeline insertion, stream refresh, attribution generation and provider registry.
- `js/ed/s47-music.js`: discovery/library UI, preview player, favourites and recent listening metadata.
- `js/ed/ui.js`: restores Audius project references and paints precomputed waveform peaks in the existing timeline.
- `js/ed/engine.js`: sets CORS before assigning provider stream URLs and validates Audius assets before MediaRecorder/WebM export.
- `js/ed/export.js`: revalidates Audius assets before MP4 export and fails closed if the offline audio mix cannot include them.
- `js/ed/panels.js`: displays copyable creator/source/licence credits after export.
- `css/audius-integration.css`: additions for the native library and export-credits UI.

Audius is registered as the first provider in `EdMusicProviders`. The UI currently exposes Audius; future providers can be added through the shared provider contract without creating a second timeline or export engine.

## Project storage and playback

Genesis stores the Audius track ID, creator/source metadata and rights metadata on the project asset. It does not persist an Audius audio blob in the media store. A project reopen resolves a fresh stream URL. Timeline preview uses the normal Genesis audio engine and audio clip tools.

The preview player and timeline transport are coordinated so an independent catalogue preview cannot play over the project mix. The timeline waveform uses Audius' waveform endpoint where available; the source audio is not downloaded for waveform generation.

## Export behaviour

Before MP4 or WebM export, Genesis re-fetches current track metadata and verifies that each audible Audius clip still satisfies the eligibility checks. Stream URLs are refreshed and active audio elements are recreated with CORS enabled.

- MP4 uses the existing offline Web Audio mix and WebCodecs/muxer path. Fetch/decode/mix failures involving Audius audio stop the export rather than silently omitting the track.
- WebM uses the existing MediaRecorder audio destination, after Audius references have been revalidated and refreshed.

The export completion modal provides copyable credits with track title, artist, available copyright lines, source permalink and the OML reference. The credits should accompany the exported video wherever the creator publishes it.

## Validation completed

The editor branch has two relevant GitHub workflows:

1. **Genesis Audius Editor Integration**: syntax checks, focused Audius project/timeline/export tests, and the full Genesis unit suite.
2. **Genesis Audio Panel Regression**: Audius metadata/URL-safety tests plus a Playwright Chromium journey covering discovery, track metadata, preview, genre/search, licence gating, OML timeline insertion, stream refresh and local audio import.

These checks do not replace a real-device release test. MP4/WebM encoding and CORS behaviour should still be exercised on supported Android and desktop browsers before production release.

## Important limits

The implementation is deliberately conservative. Streamability and a download-enabled setting are not video-use permission. Missing licence metadata, alternative licence labels, gated access and API-key restrictions are not automatically cleared. This code does not grant rights beyond the licence and permissions that the creator and platform actually provide.
