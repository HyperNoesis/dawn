'use strict';
const assert = require('assert');

global.VS = { config: { audiusApiKey: 'unit-test-key' } };
const L = require('../../js/ed/s47-music-logic.js');

const defaultTrack = L.fromAudius({
  id: 'track-default', title: 'Default OML track', duration: 92,
  user: { id: 'artist-1', name: 'Test Artist', handle: 'test-artist' },
  is_streamable: true, is_stream_gated: false, license: 'Audius Open Music License',
  permalink: '/test-artist/default-track',
  artwork: { _480x480: 'https://cdn.example.test/cover.jpg' },
  copyright_line: '(C) 2026 Test Artist'
});
assert(defaultTrack, 'a public non-explicit track should normalize');
assert.strictEqual(L.exportEligibility(defaultTrack).allowed, true, 'default OML path should be eligible');
assert.strictEqual(defaultTrack.artist, 'Test Artist');
assert.strictEqual(defaultTrack.cover, 'https://cdn.example.test/cover.jpg');
assert.strictEqual(defaultTrack.videoExportEligible, true);

const alternative = L.fromAudius({
  id: 'track-alt', title: 'Alternative licence', duration: 30,
  user: { name: 'Test Artist' }, is_streamable: true, license: 'CC BY-NC'
});
assert(alternative);
assert.strictEqual(L.exportEligibility(alternative).allowed, false, 'alternative licence must fail closed');

assert.strictEqual(L.fromAudius({
  id: 'track-gated', title: 'Gated', is_streamable: true, is_stream_gated: true
}), null, 'gated tracks must not enter the public music browser');
assert.strictEqual(L.fromAudius({
  id: 'track-explicit', title: 'Explicit', is_streamable: true, is_explicit: true
}), null, 'explicit content is excluded from the teen-facing browser');
const restricted = L.fromAudius({
  id: 'track-restricted', title: 'Restricted', is_streamable: true,
  allowed_api_keys: ['another-key']
});
assert(restricted);
assert.strictEqual(L.exportEligibility(restricted).allowed, false);

async function run() {
  const originalFetch = global.fetch;
  const seen = [];
  global.fetch = async (url, options) => {
    const parsed = new URL(String(url));
    seen.push({ url: parsed, options });
    let data = [];
    if (parsed.pathname.endsWith('/v1/tracks/track-export')) {
      data = {
        id: 'track-export', title: 'Export track', duration: 48,
        is_streamable: true, license: 'Audius Open Music License',
        user: { id: 'artist-2', name: 'Export Artist' },
        copyright_line: '(C) 2026 Export Artist', permalink: '/export-artist/export-track'
      };
    } else if (parsed.pathname.endsWith('/v1/tracks/track-default')) {
      data = {
        id: 'track-default', title: 'Default OML track', duration: 92,
        is_streamable: true, license: 'Audius Open Music License',
        user: { id: 'artist-1', name: 'Test Artist' },
        permalink: '/test-artist/default-track', copyright_line: '(C) 2026 Test Artist'
      };
    } else if (parsed.pathname.endsWith('/v1/tracks/search')) {
      data = [{ id: 'track-search', title: 'Search result', duration: 35, is_streamable: true }];
    } else if (parsed.pathname.endsWith('/v1/playlists/trending')) {
      data = [{ id: 'playlist-1', playlist_name: 'Trending playlist', track_count: 12, user: { name: 'Curator' } }];
    } else if (parsed.pathname.endsWith('/v1/playlists/playlist-1/tracks')) {
      data = [{ id: 'playlist-track', title: 'Playlist track', duration: 60, is_streamable: true }];
    } else if (parsed.pathname.endsWith('/v1/users/search')) {
      data = [{ id: 'artist-search', name: 'Artist search result', handle: 'artist-search' }];
    } else if (parsed.pathname.endsWith('/v1/users/artist-search/tracks')) {
      data = [{ id: 'artist-track', title: 'Artist track', duration: 80, is_streamable: true }];
    } else if (parsed.pathname.endsWith('/v1/tracks/track-wave/waveform')) {
      data = { peaks: [0, 0.25, 0.5, 1, 0.4] };
    }
    return { ok: true, status: 200, json: async () => ({ data }) };
  };

  try {
    const found = await L.searchTracks('ambient', 'Ambient', 0);
    assert.strictEqual(found[0].providerId, 'track-search');
    const playlists = await L.searchPlaylists('', 0);
    assert.strictEqual(playlists[0].providerId, 'playlist-1');
    const playlistTracks = await L.getPlaylistTracks('playlist-1');
    assert.strictEqual(playlistTracks[0].providerId, 'playlist-track');
    const artists = await L.searchArtists('artist');
    assert.strictEqual(artists[0].providerId, 'artist-search');
    const artistTracks = await L.getArtistTracks('artist-search');
    assert.strictEqual(artistTracks[0].providerId, 'artist-track');
    const waveform = await L.getWaveform('track-wave', 1);
    assert.strictEqual(waveform.length, 20);
    assert.strictEqual(Math.max.apply(null, Array.from(waveform)), 1);

    const latest = await L.getTrack('track-export');
    assert(latest);
    assert.strictEqual(latest.title, 'Export track');
    assert(seen.some((r) => r.url.pathname.endsWith('/v1/tracks/track-export')));
    assert(seen.every((r) => r.options.headers['x-api-key'] === 'unit-test-key'));

    /* Reference-backed project export refreshes the stream and evicts old media elements. */
    const project = {
      assets: { audius_asset: { id: 'audius_asset', kind: 'audio', dur: 48,
        audius: { providerId: 'track-export', title: 'Export track', artist: 'Export Artist', permalink: 'https://audius.co/export-artist/export-track' } } },
      tracks: [{ kind: 'audio', hidden: false, clips: [{ id: 'clip-1', type: 'audio', assetId: 'audius_asset' }] }]
    };
    global.EdEdit = { walk(p, fn) { p.tracks.forEach((lane) => lane.clips.forEach((clip) => fn(clip, lane))); } };
    const entry = {};
    const engine = {
      p: project, assets: { audius_asset: { url: 'https://old.example.test/expired.mp3', kind: 'audio' } },
      pool: new Map([['clip-1', entry]]),
      _drop(id) { this.pool.delete(id); }
    };
    const ids = await L.prepareProjectStreams(engine);
    assert.deepStrictEqual(ids, ['audius_asset']);
    assert(engine.assets.audius_asset.url.includes('/v1/tracks/track-export/stream'));
    assert(!engine.pool.has('clip-1'), 'old audio elements should be recreated with fresh stream references');

    const credits = L.creditsForProject(project);
    assert(credits.includes('Export track — Export Artist'));
    assert(credits.includes('https://audius.co/export-artist/export-track'));
    assert(credits.includes(L.OML_URL));

    /* WebM preflight probes media readiness without playing sound or persisting bytes. */
    const created = [];
    global.document = {
      createElement(tag) {
        assert.strictEqual(tag, 'audio');
        const listeners = {};
        const element = {
          preload: '', crossOrigin: '', muted: false, src: '',
          addEventListener(name, fn) { listeners[name] = fn; },
          removeEventListener(name) { delete listeners[name]; },
          load() { if (listeners.canplay) listeners.canplay(); },
          pause() {}, removeAttribute() {}
        };
        created.push(element);
        return element;
      }
    };
    const probed = await L.probeProjectStreams(engine);
    assert.deepStrictEqual(probed, ['audius_asset']);
    assert.strictEqual(created.length, 1);
    assert.strictEqual(created[0].crossOrigin, 'anonymous');
    assert.strictEqual(created[0].muted, true);
    assert.strictEqual(created[0].preload, 'auto');
    delete global.document;

    /* Native timeline insertion: no audio blob or persistent media-store write. */
    const clips = [];
    const p = { assets: {}, tracks: [{ kind: 'main', clips: [] }] };
    const engine2 = { t: 7, assets: {}, addAsset(id, info) { this.assets[id] = info; } };
    global.EdUI = {
      M: {
        uid(prefix) { return prefix + 'test-id'; },
        baseClip(o) { return Object.assign({ id: 'clip-added' }, o); },
        addClip(projectArg, clip) { clips.push(clip); projectArg.tracks.push({ kind: 'audio', clips: [clip] }); }
      },
      S: { p, eng: engine2, sel: null, tool: null },
      edit(fn) { fn(); },
      toast() {}
    };
    const id = await L.addToTimeline(defaultTrack);
    assert.strictEqual(id, 'audius_test-id');
    assert.strictEqual(p.assets[id].audius.providerId, 'track-default');
    assert.strictEqual(engine2.assets[id].kind, 'audio');
    assert.strictEqual(clips[0].type, 'audio');
    assert.strictEqual(clips[0].start, 7);
    assert.strictEqual(clips[0].audiusTrackId, 'track-default');
    assert(!Object.prototype.hasOwnProperty.call(engine2.assets[id], 'blob'));

    console.log('Audius editor integration: licensing, API, waveform, project recovery, timeline and credits passed');
  } finally {
    global.fetch = originalFetch;
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
