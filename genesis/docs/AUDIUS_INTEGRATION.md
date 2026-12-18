# Audius music in Editor Pro

## What it does

- Searches Audius tracks and loads trending results in the Editor's Audio panel.
- Previews tracks using Audius' stream endpoint.
- Adds eligible tracks as ordinary audio clips on the editor timeline. Existing timeline controls provide positioning, trimming, fades, volume and sync.
- Re-resolves the streaming URL when a project reopens and again when MP4 export starts.
- Uses the existing offline audio mixer and WebCodecs MP4 muxer, so selected Audius music is mixed into the rendered MP4 rather than only played in the preview.
- Does not write an Audius audio file to Genesis' media store. The export mix is decoded transiently in memory.
- Shows copyable music credits after export: artist, copyright information when supplied, source link and the Audius Open Music License link.

## Licence handling

The Audius Open Music License Section 1.2 provides Music Players a broad licence, including rights to reproduce, publicly perform, distribute, digitally transmit and stream Licensed Material in connection with the Music Player service, with a right to sublicense. Section 1.3 describes Alternative Licenses and requires a URI in the human-readable licence field. Section 1.5 sets attribution requirements for commercial use. See the [Open Music License](https://openaudiofoundation.org/open-music-license).

Genesis treats an absent licence field or an explicit OML reference as the default OML path. It does not silently treat a declared alternative licence as OML. Tracks marked gated, unavailable or non-streamable are not inserted as full-timeline tracks.

## API configuration

The integration uses the public read-only Audius REST API at `https://api.audius.co/v1`. The API documents read-only access without credentials for most endpoints; a public API key may be supplied at runtime as `window.GENESIS_AUDIUS_API_KEY` for higher rate limits or API-key-gated tracks. Do not place an API secret or bearer token in browser code.

Official API reference: [Audius API](https://docs.audius.co/api/).

## Test

Run from the `genesis` directory:

    node tools/unit/audius-integration.test.js

The unit test uses a mocked streaming response; it does not require an Audius account or download catalog audio.

## Device and browser validation still required

The implementation must be checked against the actual Audius API/CORS response and on Android Chrome. MP4 export requires WebCodecs `VideoEncoder` and `AudioEncoder` support plus the bundled `mp4-muxer`. If stream CORS or audio decoding fails, MP4 export stops with an explicit error rather than silently exporting without the selected Audius music.