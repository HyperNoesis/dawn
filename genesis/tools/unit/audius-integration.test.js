'use strict';
const assert = require('assert');
const A = require('../../js/ed/audius.js');

const oml = 'https://openaudiofoundation.org/open-music-license';
assert.strictEqual(A.eligibility({ id: 'track-default' }).allowed, true);
assert.strictEqual(A.eligibility({ id: 'track-oml', license: oml }).allowed, true);
assert.strictEqual(A.eligibility({ id: 'track-alt', license: 'https://example.test/licence' }).allowed, false);
assert.strictEqual(A.eligibility({ id: 'track-gated', is_stream_gated: true }).allowed, false);
assert.strictEqual(A.eligibility({ id: 'track-off', is_streamable: false }).allowed, false);
assert.strictEqual(A.canPreview({ id: 'preview-alt', license: 'CC BY-NC', is_streamable: true }).allowed, true);
assert.strictEqual(A.canPreview({ id: 'preview-gated', is_stream_gated: true }).allowed, false);

const track = A.normaliseTrack({
  id: 'track-123', title: 'Test track', duration: 95, genre: 'Electronic',
  permalink: '/creator/test-track', user: { id: 'artist-1', name: 'Test Creator' },
  artwork: { '480x480': 'https://cdn.example.test/art.jpg' },
  copyright_line: '(P) 2026 Test Creator'
});
assert.strictEqual(track.id, 'track-123');
assert.strictEqual(track.artist, 'Test Creator');
assert.strictEqual(track.artistId, 'artist-1');
assert.strictEqual(track.artwork, 'https://cdn.example.test/art.jpg');
assert.strictEqual(track.duration, 95);

const asset = A.trackAsset(track);
assert.strictEqual(asset.kind, 'audio');
assert.strictEqual(asset.dur, 95);
assert.strictEqual(asset.audius.trackId, 'track-123');
assert.strictEqual(asset.audius.artist, 'Test Creator');
assert.strictEqual(asset.audius.copyrightLine, '(P) 2026 Test Creator');

const credits = A.creditsForProject({
  assets: { a: { audius: asset.audius } },
  tracks: [{ clips: [{ type: 'audio', assetId: 'a' }, { type: 'video', assetId: 'v' }] }]
});
assert(credits.includes('Test track — Test Creator'));
assert(credits.includes(oml));
assert(credits.includes('https://audius.co/creator/test-track'));

async function apiMethodsUseDocumentedCatalogueRoutes() {
  const oldFetch = global.fetch;
  const seen = [];
  global.fetch = async (url, options) => {
    seen.push({ url: String(url), options });
    const parsed = new URL(String(url));
    let data = [];
    if (parsed.pathname.endsWith('/tracks/search')) data = [{ id: 't1', title: 'Search result', duration: 40, user: { name: 'Artist' } }];
    else if (parsed.pathname.endsWith('/tracks/trending')) data = [{ id: 't2', title: 'Trending', duration: 55 }];
    else if (parsed.pathname.endsWith('/playlists/search')) data = [{ id: 'p1', playlist_name: 'Playlist one' }];
    else if (parsed.pathname.endsWith('/playlists/trending')) data = [{ id: 'p2', playlist_name: 'Trending playlist' }];
    else if (parsed.pathname.endsWith('/playlists/p1/tracks')) data = [{ id: 't3', title: 'Playlist track' }];
    else if (parsed.pathname.endsWith('/users/search')) data = [{ id: 'u1', name: 'Artist one' }];
    else if (parsed.pathname.endsWith('/users/u1/tracks')) data = [{ id: 't4', title: 'Artist track' }];
    else if (parsed.pathname.endsWith('/tracks/t1/stream')) data = 'https://cdn.audius.co/t1.mp3';
    else if (parsed.pathname.endsWith('/tracks/t-refresh')) data = { id: 't-refresh', title: 'Fresh metadata', duration: 71, is_streamable: true };
    else if (parsed.pathname.endsWith('/tracks/t-wave/waveform')) data = { peaks: [0, 0.25, 0.5, 1, 0.4] };
    return { ok: true, json: async () => ({ data }) };
  };
  try {
    assert.strictEqual((await A.searchTracks('ambient', 0, { genre: 'Ambient' }))[0].id, 't1');
    assert.strictEqual((await A.trendingTracks({ genre: 'Electronic' }))[0].id, 't2');
    assert.strictEqual((await A.searchPlaylists('focus', 0))[0].id, 'p1');
    assert.strictEqual((await A.trendingPlaylists())[0].id, 'p2');
    assert.strictEqual((await A.getPlaylistTracks('p1'))[0].id, 't3');
    assert.strictEqual((await A.searchArtists('creator', 0))[0].id, 'u1');
    assert.strictEqual((await A.getArtistTracks('u1'))[0].id, 't4');
    assert.strictEqual(await A.getStreamUrl('t1'), 'https://cdn.audius.co/t1.mp3');
    assert.strictEqual((await A.getTrack('t-refresh')).title, 'Fresh metadata');
    const waveform = await A.getWaveform('t-wave', 1);
    assert.strictEqual(waveform.length, 20);
    assert.strictEqual(Math.max.apply(null, Array.from(waveform)), 1);
    assert(seen.some((r) => new URL(r.url).pathname.endsWith('/tracks/t-refresh')));
    assert(seen.some((r) => new URL(r.url).pathname.endsWith('/tracks/t-wave/waveform')));
    assert(seen.some((r) => new URL(r.url).pathname.endsWith('/playlists/search')));
    assert(seen.some((r) => new URL(r.url).pathname.endsWith('/users/u1/tracks')));
    assert.strictEqual(seen[0].options.mode, 'cors');
  } finally { global.fetch = oldFetch; }
}
apiMethodsUseDocumentedCatalogueRoutes().then(() => {
  console.log('Audius music-library provider tests passed');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
