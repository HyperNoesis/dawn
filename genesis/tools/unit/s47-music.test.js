'use strict';
const assert = require('assert'), L = require('../../js/ed/s47-music-logic.js');
/* licences */
const lic = (a, b) => L.licence(a, b);
assert.ok(lic('CC0').free && lic('Public Domain').free && lic('Attribution CC BY 4.0').free && lic('by', '3.0').free); assert.ok(!lic('cc by-sa', '4.0').free, 'ShareAlike requires separate review for video use');
assert.ok(!lic('cc by-nc').free && !lic('Attribution-NonCommercial').free && !lic('by-nd').free && !lic('cc by-nc-sa 4.0').free);
assert.ok(!lic('').free && !lic(null).free && !lic('All rights reserved').free && !lic('Some made-up thing').free);
assert.ok(/ShareAlike/.test(lic('by-sa', '4.0').label)); assert.strictEqual(lic('cc by', '4.0').label, 'cc by 4.0');
assert.ok(/non-commercial/.test(lic('by-nc').label));
/* Audius */
const a = L.fromAudius({ id: 'D7KyD', title: 'Night\nDrive', user: { name: 'Ada', handle: 'ada' }, artwork: { _150x150: 'https://x/150.jpg', _480x480: 'https://x/480.jpg' }, duration: 187, genre: 'Electronic', permalink: 'https://audius.co/ada/night-drive', isStreamable: true, license: 'Attribution CC BY', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' });
assert.strictEqual(a.title, 'Night Drive'); assert.strictEqual(a.cover, 'https://x/480.jpg'); assert.strictEqual(a.stream, 'https://api.audius.co/v1/tracks/D7KyD/stream?app_name=Genesis'); assert.ok(a.licence.free); assert.strictEqual(a.page, 'https://audius.co/ada/night-drive'); assert.strictEqual(a.licenceUrl, 'https://creativecommons.org/licenses/by/4.0/');
assert.ok(L.fromAudius({ id: 'z', title: 'Protocol default', user: {}, duration: 1 }).licence.free, 'Audius OML is the default absent an alternative licence'); assert.strictEqual(L.fromAudius({ id: 'z', title: 'Protocol default', user: {}, duration: 1 }).licence.kind, 'oml');
assert.strictEqual(L.fromAudius({ id: 'q', title: 'x', is_streamable: false }), null); assert.strictEqual(L.fromAudius({ title: 'no id' }), null);
assert.strictEqual(L.fromAudius({ id: 'h', title: 'Hi', artwork: { '480x480': 'javascript:alert(1)' }, user: { name: 'u' } }).cover, '', 'only https pictures');
/* ccMixter */
const m = L.fromMixter({ upload_id: 7, upload_name: 'Sunrise', user_name: 'dj', license_name: 'Attribution (3.0)', file_page_url: 'https://ccmixter.org/files/dj/7', files: [{ download_url: 'https://ccmixter.org/content/dj/a.zip', file_format_info: { 'default-ext': 'zip' } }, { download_url: 'https://ccmixter.org/content/dj/a.mp3', file_format_info: { 'default-ext': 'mp3', ps: '3:05' } }] });
assert.strictEqual(m.stream, 'https://ccmixter.org/content/dj/a.mp3'); assert.strictEqual(m.dur, 185); assert.ok(m.licence.free);
assert.strictEqual(L.fromMixter({ upload_name: 'x', files: [{ download_url: 'https://a/b.zip', file_format_info: { 'default-ext': 'zip' } }] }), null);
assert.ok(!L.fromMixter({ upload_name: 'x', license_name: 'Attribution Noncommercial (3.0)', files: [{ download_url: 'https://a/b.mp3' }] }).licence.free);
/* mixing */
const mk = (id, t, ar, f) => ({ id, title: t, artist: ar, licence: { free: f } });
const mix = L.mixFree([[mk('a1', 'A', 'x', true), mk('a2', 'B', 'x', true), mk('a3', 'locked', 'x', false)], [mk('b1', 'C', 'y', true), mk('b2', 'a', 'X', true)]]);
assert.deepStrictEqual(mix.map((t) => t.id), ['a1', 'b1', 'a2'], 'turns, no locked, no same title and artist twice');
assert.ok(L.credit(a).includes('Night Drive') && L.credit(a).includes('Attribution CC BY') && L.credit(a).includes('https://audius.co/ada/night-drive'));
assert.strictEqual(L.fileName('Hé/llo: "x"?'), 'Héllo x'); assert.strictEqual(L.mmss(187), '3:07'); assert.strictEqual(L.mmss(0), '');
console.log('PASS s47 music logic: licences, two services, mixing');
