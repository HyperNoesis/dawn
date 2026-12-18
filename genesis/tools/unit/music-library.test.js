'use strict';
const assert = require('assert');
global.EdUI = { PANELS: { audio: { build() {} } }, M: {} };
const Audius = require('../../js/ed/audius.js');
global.EdAudius = Audius;
const Library = require('../../js/ed/music-library.js');

assert.strictEqual(Library.providers.audius, Audius, 'Audius is registered as the first music provider');
assert.strictEqual(Library.isSaved('not-saved'), false);
const track = Audius.normaliseTrack({
  id: 'saved-1', title: 'Saved track', duration: 33,
  user: { id: 'artist-1', name: 'Library artist' },
  artwork: 'https://cdn.example.test/cover.jpg'
});
assert.strictEqual(Library.toggleSaved(track), true, 'save stores track metadata');
assert.strictEqual(Library.isSaved('saved-1'), true);
const saved = Library.getSaved();
assert.strictEqual(saved.length, 1);
assert.strictEqual(saved[0].id, 'saved-1');
assert.strictEqual(Object.prototype.hasOwnProperty.call(saved[0], 'raw'), false, 'saved library must not persist the full catalogue response');
Library.touchRecent(track);
assert.strictEqual(Library.getRecent()[0].id, 'saved-1');

let rejected = false;
try { Library.registerProvider('incomplete', { searchTracks() {} }); } catch (_) { rejected = true; }
assert.strictEqual(rejected, true, 'provider registration enforces the core adapter contract');
const adapter = { searchTracks() {}, getStreamUrl() {}, addToTimeline() {} };
assert.strictEqual(Library.registerProvider('example', adapter), adapter);
assert.strictEqual(Library.providers.example, adapter);
console.log('Music library provider and local collection tests passed');
