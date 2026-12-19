'use strict';
// Offline tests for the music gateway: a fake upstream stands in for the catalogue.
const assert = require('assert');
const http = require('http');
const { Readable } = require('stream');
const G = require('./music-gateway');

function fakeResponse(status, headers, body) {
  const r = Readable.from([Buffer.isBuffer(body) ? body : Buffer.from(String(body))]);
  r.statusCode = status; r.headers = headers || {};
  return r;
}

// pure helpers
assert.deepStrictEqual(G.parseLooseJson('[{"bpm": 090, "x": "a\u0001b"}]'), [{ bpm: 90, x: 'a b' }], 'repairs leading zeros and control characters');
assert.strictEqual(G.eligibleLicence({ license_url: 'http://creativecommons.org/licenses/by/3.0/', license_name: 'Attribution' }), true);
assert.strictEqual(G.eligibleLicence({ license_url: 'http://creativecommons.org/licenses/by/4.0/' }), true);
assert.strictEqual(G.eligibleLicence({ license_url: 'http://creativecommons.org/licenses/by-nc/3.0/' }), false, 'NonCommercial refused');
assert.strictEqual(G.eligibleLicence({ license_url: 'http://creativecommons.org/licenses/by-nd/3.0/' }), false, 'NoDerivs refused');
assert.strictEqual(G.eligibleLicence({ license_url: 'http://creativecommons.org/licenses/by-sa/3.0/' }), false, 'ShareAlike refused');
assert.strictEqual(G.eligibleLicence({ license_name: 'Sampling Plus' }), false);
assert.strictEqual(G.eligibleLicence({}), true, 'no licence field: the lic=by query filter applies');
assert.strictEqual(G.safeUpstream('https://ccmixter.org/content/a/b.mp3'), 'https://ccmixter.org/content/a/b.mp3');
assert.strictEqual(G.safeUpstream('https://evil.example/b.mp3'), '');
assert.strictEqual(G.safeUpstream('http://ccmixter.org/b.mp3'), '');
assert.strictEqual(G.safeUpstream('https://ccmixter.org.evil.example/b.mp3'), '');

const q = new URLSearchParams(G.buildQuery({ search: 'night', tags: 'afrobeats', limit: '999', offset: '-5', lic: 'by_nc', dataview: 'x' }));
assert.strictEqual(q.get('lic'), 'by', 'client cannot change the licence filter');
assert.strictEqual(q.get('limit'), '40');
assert.strictEqual(q.get('offset'), '0');
assert.strictEqual(q.get('dataview'), null, 'client cannot choose the upstream view');
assert.strictEqual(new URLSearchParams(G.buildQuery({ tags: 'a;drop' })).get('tags'), null, 'bad tags are ignored');

const goodRow = { upload_id: 70881, upload_name: 'Lagos Nights', user_name: 'tunde', license_url: 'http://creativecommons.org/licenses/by/3.0/',
  files: [{ file_nicname: 'ogg', download_url: 'https://ccmixter.org/content/tunde/a.ogg' }, { file_nicname: 'mp3', download_url: 'https://ccmixter.org/content/tunde/a.mp3' }] };
assert.strictEqual(G.pickFile(goodRow).download_url, 'https://ccmixter.org/content/tunde/a.mp3', 'mp3 preferred');

(async () => {
  const seen = [];
  const rowsBody = '[' + [
    JSON.stringify(Object.assign({}, goodRow, { upload_id: '70881' })).replace('"upload_id":"70881"', '"upload_id":"70881","bpm":090'),
    JSON.stringify({ upload_id: '70882', upload_name: 'NC', license_url: 'http://creativecommons.org/licenses/by-nc/3.0/', files: [{ download_url: 'https://ccmixter.org/content/x/b.mp3' }] }),
    JSON.stringify({ upload_id: '70883', upload_name: 'Evil host', license_url: 'http://creativecommons.org/licenses/by/3.0/', files: [{ download_url: 'https://evil.example/c.mp3' }] })
  ].join(',') + ']';
  const AUDIO = Buffer.alloc(2048, 7);
  const handler = G.createMusicHandler({
    publicBase: 'https://gw.test',
    getUpstream: async (url, headers) => {
      seen.push({ url, headers });
      if (url.includes('/api/query?')) return fakeResponse(200, { 'content-type': 'application/json' }, rowsBody);
      if (url.endsWith('/a.mp3')) return fakeResponse(headers.Range ? 206 : 200, { 'content-type': 'audio/mpeg', 'content-length': String(AUDIO.length), 'content-range': headers.Range ? 'bytes 0-2047/2048' : undefined }, AUDIO);
      return fakeResponse(200, { 'content-type': 'text/html' }, '<html></html>');
    }
  });
  const server = http.createServer((req, res) => { if (!handler(req, res)) { res.writeHead(404); res.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;

  const t = await fetch(base + '/api/tracks?search=night&tags=afrobeats&lic=by_nc');
  assert.strictEqual(t.status, 200);
  assert.strictEqual(t.headers.get('access-control-allow-origin'), '*');
  const body = await t.json();
  assert.strictEqual(body.data.length, 1, 'NonCommercial and off-host rows are dropped');
  assert.strictEqual(body.data[0].download_url, 'https://gw.test/api/audio/70881', 'audio is served through the gateway');
  assert(!JSON.stringify(body).includes('ccmixter.org/content'), 'no upstream audio host leaks to the client');
  assert(seen[0].url.includes('lic=by') && !seen[0].url.includes('by_nc'), 'upstream query always filtered to Attribution');

  const a = await fetch(base + '/api/audio/70881', { headers: { Range: 'bytes=0-2047' } });
  assert.strictEqual(a.status, 206);
  assert.strictEqual(a.headers.get('content-type'), 'audio/mpeg');
  assert.strictEqual((await a.arrayBuffer()).byteLength, 2048);
  assert.strictEqual(seen[seen.length - 1].headers.Range, 'bytes=0-2047', 'Range is forwarded');
  assert.strictEqual((await fetch(base + '/api/audio/99999')).status, 404, 'unknown ids are refused');
  assert.strictEqual((await fetch(base + '/api/music/health')).status, 200);
  assert.strictEqual((await fetch(base + '/api/tracks', { method: 'POST' })).status, 405);
  assert.strictEqual((await fetch(base + '/other')).status, 404, 'other paths fall through');

  let limited = 0;
  for (let i = 0; i < 80; i++) if ((await fetch(base + '/api/audio/70881', { method: 'HEAD' })).status === 429) limited++;
  assert(limited > 0, 'per-client rate limit applies');

  server.close();
  console.log('music-gateway: licence filtering, host allow-list, audio proxy, range and rate-limit tests passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
