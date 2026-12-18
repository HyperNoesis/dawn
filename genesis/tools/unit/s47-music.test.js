'use strict';
const assert = require('assert');
const L = require('../../js/ed/s47-music-logic.js');

const track = L.fromAudius({
  id: 'D7KyD',
  title: 'Night\nDrive',
  user: { name: 'Ada', handle: 'ada' },
  artwork: {
    _150x150: 'https://cdn.example/150.jpg',
    _480x480: 'https://cdn.example/480.jpg'
  },
  duration: 187,
  genre: 'Electronic',
  mood: 'Chill',
  playCount: 3200,
  permalink: 'https://audius.co/ada/night-drive',
  isStreamable: 'true',
  isStreamGated: false
});

assert.ok(track, 'a valid public Audius track is normalized');
assert.strictEqual(track.title, 'Night Drive');
assert.strictEqual(track.artist, 'Ada');
assert.strictEqual(track.cover, 'https://cdn.example/480.jpg');
assert.strictEqual(track.duration, 187);
assert.strictEqual(track.page, 'https://audius.co/ada/night-drive');
assert.strictEqual(track.streamUrl, 'https://api.audius.co/v1/tracks/D7KyD/stream');
assert.strictEqual(track.provider, 'Audius');
assert.strictEqual(track.plays, 3200);
assert.strictEqual(track.license, '', 'missing licence metadata remains explicitly unknown');
assert.strictEqual(track.downloadable, false);
assert.strictEqual(track.videoExportEligible, false, 'streamability is never treated as export permission');

const rightsTrack = L.fromAudius({
  id: 'license-check', title: 'Rights Check', isStreamable: true,
  license: 'CC BY 4.0', isDownloadable: true
});
assert.strictEqual(rightsTrack.license, 'CC BY 4.0');
assert.strictEqual(rightsTrack.downloadable, true);
assert.strictEqual(rightsTrack.videoExportEligible, false,
  'download availability and a visible licence label do not silently authorize video export');

const keyed = L.fromAudius({
  id: 'D7KyD', title: 'Night Drive', user: { name: 'Ada' },
  isStreamable: true
}, 'public-example-key');
assert.ok(keyed.streamUrl.includes('api_key=public-example-key'), 'public API key is passed only to the stream endpoint');

assert.strictEqual(L.fromAudius({ id: 'x', title: 'Blocked', isStreamable: 'false' }), null);
assert.strictEqual(L.fromAudius({ id: 'x', title: 'Gated', isStreamGated: true }), null);
assert.strictEqual(L.fromAudius({ id: 'x', title: 'Flagged', parentalWarningType: 'explicit' }), null);
assert.strictEqual(L.fromAudius({ title: 'Missing ID' }), null);
assert.strictEqual(L.fromAudius({ id: 'x', title: 'Bad artwork', artwork: { _480x480: 'javascript:alert(1)' } }).cover, '',
  'non-HTTPS artwork is ignored');
assert.strictEqual(L.httpsUrl('http://example.com/a.mp3'), '', 'only HTTPS URLs are retained');
assert.strictEqual(L.trackPage('/artist/track', 'x'), 'https://audius.co/artist/track');
assert.strictEqual(L.trackPage('javascript:alert(1)', 'x'), 'https://audius.co/tracks/x',
  'script URLs from untrusted track metadata are rejected');
assert.strictEqual(L.trackPage('https://evil.example/track', 'x'), 'https://audius.co/tracks/x',
  'external track-page hosts are rejected');
assert.strictEqual(L.fromAudius({ id: 'x', title: 'Explicit flag', is_explicit: true }), null);
assert.strictEqual(L.fromAudius({ id: 'x', title: 'Mature warning', parental_warning_type: 'mature' }), null);
assert.strictEqual(L.time(187), '3:07');
assert.strictEqual(L.time(0), '0:00');

console.log('PASS Audius-only music logic: metadata, streamability, artwork, URL safety');
