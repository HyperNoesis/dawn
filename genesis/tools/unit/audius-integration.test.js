'use strict';
const assert = require('assert');
const A = require('../../js/ed/audius.js');

const oml = 'https://openaudiofoundation.org/open-music-license';
assert.strictEqual(A.eligibility({ id: 'track-default' }).allowed, true, 'tracks with no Alternative License use the default OML');
assert.strictEqual(A.eligibility({ id: 'track-oml', license: oml }).allowed, true, 'explicit OML URI remains eligible');
assert.strictEqual(A.eligibility({ id: 'track-alt', license: 'https://example.test/licence' }).allowed, false, 'Alternative License is not silently treated as OML');
assert.strictEqual(A.eligibility({ id: 'track-label', license: 'CC BY-NC' }).allowed, false, 'non-OML licence labels need separate review');
assert.strictEqual(A.eligibility({ id: 'track-gated', is_stream_gated: true }).allowed, false, 'gated streams are not inserted as full tracks');
assert.strictEqual(A.eligibility({ id: 'track-off', is_streamable: false }).allowed, false, 'non-streamable tracks are not eligible');

const asset = A.trackAsset({
  id: 'track-123', title: 'Test track', duration: 95,
  permalink: '/creator/test-track', user: { name: 'Test Creator' },
  copyright_line: '(P) 2026 Test Creator'
});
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

async function streamUrlUsesNoRedirectEndpoint() {
  const oldFetch = global.fetch;
  let seen = '';
  global.fetch = async (url, options) => {
    seen = String(url);
    assert.strictEqual(options.mode, 'cors');
    return { ok: true, json: async () => ({ data: 'https://cdn.audius.co/test.mp3' }) };
  };
  try {
    const result = await A.getStreamUrl('track-123', { preview: false });
    assert.strictEqual(result, 'https://cdn.audius.co/test.mp3');
    assert(seen.includes('/tracks/track-123/stream'));
    assert(seen.includes('no_redirect=true'));
  } finally {
    global.fetch = oldFetch;
  }
}

streamUrlUsesNoRedirectEndpoint().then(() => {
  console.log('Audius integration unit tests passed');
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
