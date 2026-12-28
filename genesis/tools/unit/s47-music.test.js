'use strict';
const assert = require('assert');
const L = require('../../js/ed/s47-music-logic.js');

const row = {
  upload_id: '70881',
  upload_name: 'Night Drive',
  user_real_name: 'Ada',
  user_name: 'ada',
  upload_license: 'by',
  upload_url: 'https://ccmixter.org/files/ada/70881',
  download_url: 'https://ccmixter.org/files/ada/70881/download/Night_Drive.mp3',
  duration: '3:07',
  genre: 'Electronic',
  upload_tags: 'electronic;chill;instrumental',
  cover_url: 'https://ccmixter.org/images/ada.jpg'
};

const track = L.fromCcMixter(row, true);
assert.ok(track, 'a CC BY upload from the lic=by catalogue is normalized');
assert.strictEqual(track.provider, 'ccMixter');
assert.strictEqual(track.id, 'ccmixter:70881');
assert.strictEqual(track.providerId, '70881');
assert.strictEqual(track.title, 'Night Drive');
assert.strictEqual(track.artist, 'Ada');
assert.strictEqual(track.duration, 187);
assert.strictEqual(track.genre, 'Electronic');
assert.strictEqual(track.page, row.upload_url);
assert.strictEqual(track.downloadUrl, row.download_url);
assert.strictEqual(track.previewUrl, row.download_url);
assert.strictEqual(track.licenceCode, 'by');
assert.strictEqual(track.licenceVersion, 3);
assert.strictEqual(track.licenceUrl, L.CC_BY_3);
assert.strictEqual(track.videoExportEligible, true);
assert.strictEqual(L.exportEligibility(track).allowed, true);

const query = new URL(L.queryUrl('night drive', 'afrobeats', 20, 20));
assert.strictEqual(query.origin + query.pathname, L.API);
assert.strictEqual(query.origin, 'https://genesis-signaling.onrender.com');
assert.strictEqual(L.safeProxyAudioUrl(L.PROXY_BASE + '/api/audio/71569'), L.PROXY_BASE + '/api/audio/71569');
assert.strictEqual(query.searchParams.get('f'), 'json');
assert.strictEqual(query.searchParams.get('dataview'), 'links_by_dl');
assert.strictEqual(query.searchParams.get('lic'), 'by');
assert.strictEqual(query.searchParams.get('search'), 'night drive');
assert.strictEqual(query.searchParams.get('search_type'), 'any');
assert.strictEqual(query.searchParams.get('tags'), 'afrobeats');
assert.strictEqual(query.searchParams.get('type'), 'any');
assert.strictEqual(query.searchParams.get('offset'), '20');

assert.deepStrictEqual(L.nestedRows({ data: [row] }), [row]);
assert.deepStrictEqual(L.nestedRows({ results: [row] }), [row]);
assert.deepStrictEqual(L.nestedRows({ uploads: [row] }), [row]);
assert.deepStrictEqual(L.nestedRows([{ upload_id: '1' }]), [{ upload_id: '1' }]);

assert.strictEqual(L.fromCcMixter({ upload_id: '2', upload_name: 'Unknown' }, true).licenceCode, 'by',
  'the explicit ccMixter lic=by filter can fill a missing display field');
assert.strictEqual(L.fromCcMixter(Object.assign({}, row, { upload_license: 'nc' }), true), null,
  'non-commercial uploads are rejected');
assert.strictEqual(L.fromCcMixter(Object.assign({}, row, { upload_license: 'by-nc' }), true), null,
  'CC BY-NC uploads are rejected');
assert.strictEqual(L.fromCcMixter(Object.assign({}, row, { upload_license: 'by-nd' }), true), null,
  'CC BY-ND uploads are rejected');
assert.strictEqual(L.fromCcMixter(Object.assign({}, row, { upload_license: 'by-sa' }), true), null,
  'CC BY-SA uploads are excluded from the default library because ShareAlike needs separate treatment');
assert.strictEqual(L.fromCcMixter(Object.assign({}, row, { upload_license: 'sampling+' }), true), null,
  'Sampling+ uploads are rejected');
assert.strictEqual(L.fromCcMixter({ upload_name: 'Missing ID' }, true), null);

const historical = L.fromCcMixter(Object.assign({}, row, {
  license_url: 'http://creativecommons.org/licenses/by/2.5/',
  license_name: 'Attribution',
  download_url: L.PROXY_BASE + '/api/audio/71569'
}), true);
assert.ok(historical, 'historical CC BY 2.5 uploads are accepted');
assert.strictEqual(historical.licenceVersion, 2.5);
assert.strictEqual(historical.licenceUrl, L.CC_BY_25);
assert.strictEqual(historical.downloadUrl, L.PROXY_BASE + '/api/audio/71569');
assert.strictEqual(L.assetMeta(historical).licenceUrl, L.CC_BY_25);
assert.ok(L.safeLicenceUrl('http://creativecommons.org/licenses/by/2.5/'));
assert.strictEqual(L.safeLicenceUrl('https://creativecommons.org/licenses/by-nc/2.5/'), '');


assert.strictEqual(L.fromCcMixter(Object.assign({}, row, { download_url: 'https://evil.example/music.mp3' }), true).downloadUrl, '',
  'downloads from non-ccMixter hosts are rejected');
assert.strictEqual(L.fromCcMixter(Object.assign({}, row, { download_url: 'http://ccmixter.org/music.mp3' }), true).downloadUrl, '',
  'non-HTTPS downloads are rejected');

assert.strictEqual(L.safeSiteUrl('https://ccmixter.org/files/ada/1'), 'https://ccmixter.org/files/ada/1');
assert.strictEqual(L.safeSiteUrl('https://sub.ccmixter.org/file.mp3'), 'https://sub.ccmixter.org/file.mp3');
assert.strictEqual(L.safeSiteUrl('https://evil.example/file.mp3'), '');
assert.strictEqual(L.safeSiteUrl('javascript:alert(1)'), '');
assert.strictEqual(L.safeImageUrl('https://ccmixter.org/images/cover.jpg'), 'https://ccmixter.org/images/cover.jpg');
assert.strictEqual(L.safeImageUrl('https://evil.example/cover.jpg'), '');
assert.strictEqual(L.safeLicenceUrl('https://creativecommons.org/licenses/by/3.0/'), L.CC_BY_3);
assert.strictEqual(L.safeLicenceUrl('https://creativecommons.org/licenses/by-sa/4.0/'), '');
assert.strictEqual(L.exportEligibility(Object.assign({}, track, { downloadUrl: '' })).allowed, false);
assert.strictEqual(L.exportEligibility(Object.assign({}, track, { licence: 'CC BY-NC' })).allowed, false);
assert.strictEqual(L.extensionOf(track.downloadUrl, ''), 'mp3');
assert.strictEqual(L.extensionFromMime('audio/mpeg; charset=binary'), 'mp3');
assert.strictEqual(L.extensionFromMime('audio/mp4'), 'm4a');
assert.strictEqual(L.extensionFromMime('text/html'), '');
assert.strictEqual(L.time(0), '0:00');
assert.strictEqual(L.time(61.9), '1:01');
assert.strictEqual(L.time(187), '3:07');

const meta = L.assetMeta(track);
assert.strictEqual(meta.provider, 'ccMixter');
assert.strictEqual(meta.licence, 'CC BY');
assert.strictEqual(meta.licenceUrl, L.CC_BY_3);
assert.strictEqual(meta.permalink, row.upload_url);

global.EdEdit = {
  audible(project) {
    return { clips: [{ id: 'clip1', type: 'audio', assetId: 'asset1' }] };
  }
};
const credits = L.creditsForProject({
  assets: {
    asset1: {
      id: 'asset1', kind: 'audio', name: track.title,
      ccmixter: meta
    }
  },
  tracks: []
});
assert.ok(credits.includes('Music: Night Drive by Ada'));
assert.ok(credits.includes('https://ccmixter.org/files/ada/70881'));
assert.ok(credits.includes('Licensed under: Creative Commons Attribution 3.0: https://creativecommons.org/licenses/by/3.0/'));
assert.ok(credits.includes('Changes: trimmed, edited or mixed'));

/* built-in library: every catalogue entry has a file, no credit card is drawn for it, search and moods work */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..');
const data = require('../../assets/library/music/catalog.json');
assert.ok(data.tracks.length >= 60, 'the library ships with enough tracks');
const local = data.tracks.map(L.fromCatalog);
assert.ok(local.every(Boolean), 'every catalogue entry is usable');
assert.strictEqual(new Set(local.map((t) => t.providerId)).size, local.length, 'ids are unique');
for (const t of local) {
  assert.ok(fs.statSync(path.join(root, t.downloadUrl)).size > 10000, 'file present: ' + t.title);
  assert.strictEqual(L.exportEligibility(t).allowed, true);
  assert.ok(L.LOCAL_MOODS.some((m) => m.value === t.mood), 'mood has a chip: ' + t.mood);
}
assert.strictEqual(L.safeLocalUrl('assets/library/music/../../x.mp3'), '');
assert.strictEqual(L.safeLocalUrl('https://evil.example/a.mp3'), '');
assert.strictEqual(L.filterCatalog(local, '', '').length, local.length);
assert.ok(new Set(L.filterCatalog(local, '', '').slice(0, 7).map((t) => t.mood)).size === 7, 'first screen mixes moods');
assert.ok(L.filterCatalog(local, '', 'suspense').every((t) => t.mood === 'suspense'));
assert.ok(L.filterCatalog(local, 'lofi', '').length > 0);
assert.ok(L.filterCatalog(local, 'piano', '').length > 0);
assert.strictEqual(L.filterCatalog(local, 'zzzzqqq', '').length, 0);
assert.strictEqual(L.creditsForProject({ assets: { a: { music: { licence: 'CC0' } } } }).length, 0, 'CC0 music draws no credit card');

/* the big catalogue: every row is usable, needs credit, and only downloads from its own source */
const big = require('../../assets/library/music/big.json').tracks.map(L.fromBig);
assert.ok(big.length > 1300 && big.every(Boolean), 'every big catalogue row is usable');
assert.strictEqual(new Set(big.map((t) => t.providerId)).size, big.length, 'big ids are unique');
assert.ok(big.every((t) => L.safeBigUrl(t.downloadUrl) && L.exportEligibility(t).allowed));
assert.strictEqual(L.safeBigUrl('https://evil.example/a.mp3'), '');
assert.strictEqual(L.safeBigUrl(L.BIG_BASE + 'x/../a.mp3'), '');
const everything = local.concat(big);
assert.strictEqual(L.filterCatalog(everything, '', 'free').length, local.length, 'No credit shows only the built-in tracks');
assert.strictEqual(L.filterCatalog(everything, '', '').length, everything.length);
assert.strictEqual(L.filterCatalog(everything, 'monkeys spinning', '')[0].title, 'Monkeys Spinning Monkeys');
assert.strictEqual(L.sparePath([{ name: 'Kevin MacLeod/Action Cuts/Kevin MacLeod - 02 - Action.mp3' }, { name: 'cover.jpg' }], 'Action'),
  'Kevin MacLeod/Action Cuts/Kevin MacLeod - 02 - Action.mp3');
assert.strictEqual(L.sparePath([], 'Action'), '');

console.log('PASS ccMixter music logic: API query, CC BY filtering, safe downloads, metadata and export attribution');
