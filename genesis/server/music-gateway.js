'use strict';
// Genesis music gateway. Zero dependencies (Node 18+).
// Browsers cannot talk to the upstream catalogue directly: its audio files are hotlink-protected,
// its JSON is not always valid and it sends response headers larger than a browser fetch accepts.
// This gateway fixes all three, serves ONLY commercially usable Attribution (CC BY) / CC0 tracks,
// and hides the upstream host from the client (audio is streamed back through /api/audio/:id).
//
//   GET /api/tracks?search=&tags=&sort=date|rank&ord=&limit=&offset=&ids=   -> { data: [rows] }
//   GET /api/audio/:id   (Range supported)                                  -> audio bytes
//   GET /api/music/health                                                   -> { ok: true }
const https = require('https');

const UPSTREAM = 'https://ccmixter.org';
const UPSTREAM_HOST = /^(?:[a-z0-9-]+\.)*ccmixter\.org$/i;
const MAX_HEADER = 2 * 1024 * 1024;
const MAX_JSON = 6 * 1024 * 1024;
const SEARCH_TTL = 5 * 60 * 1000;
const MAX_CACHE = 300;
const AUDIO_EXT = /\.(mp3|ogg|oga|wav|flac|m4a|aac)(?:$|\?)/i;
const FORBIDDEN = /non.?commercial|by-nc|by_nc|\bnc\b|no.?deriv|by-nd|by_nd|share.?alike|by-sa|by_sa|sampling|ncsplus|bync/i;
const OK_LICENCE = /creativecommons\.org\/(?:licenses\/by\/(?:2\.5|3\.0|4\.0)|publicdomain\/zero)/i;
const TAG_RE = /^[a-z0-9_ ,+-]{1,64}$/i;

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 120);
const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

/** Repair the upstream JSON: leading-zero numbers (e.g. "bpm": 090) and raw control characters. */
function parseLooseJson(text) {
  const fixed = String(text).replace(/[\u0000-\u001f]+/g, ' ').replace(/:\s*0+(\d+\.?\d*)\s*([,}])/g, ': $1$2');
  return JSON.parse(fixed);
}

function rowsOf(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') for (const k of ['data', 'results', 'rows', 'items', 'uploads']) if (Array.isArray(payload[k])) return payload[k];
  return [];
}

function licenceOf(row) {
  const parts = [row.license_url, row.licenseUrl, row.upload_license_url, row.license_name, row.license, row.upload_license];
  return parts.filter(Boolean).map(String).join(' ');
}
/** Only CC BY 2.5/3.0/4.0 and CC0. NonCommercial, NoDerivs, ShareAlike and sampling licences are refused. */
function eligibleLicence(row) {
  const text = licenceOf(row);
  if (!text) return true;               // some views omit licence fields; the query itself is already lic=by
  if (FORBIDDEN.test(text)) return false;
  return OK_LICENCE.test(text) || /(^|[^a-z])by([^a-z]|$)/i.test(text) || /attribution/i.test(text);
}

function pickFile(row) {
  const files = Array.isArray(row.files) ? row.files : [];
  const rank = (f) => {
    const info = (f && f.file_format_info) || {};
    const name = String((f && (f.file_nicname || f.file_name)) || info['default-ext'] || '').toLowerCase();
    const mime = String(info.mime_type || '').toLowerCase();
    if (/mp3/.test(name) || mime === 'audio/mpeg') return 0;
    if (/ogg/.test(name)) return 1;
    if (/wav/.test(name)) return 2;
    if (/flac/.test(name)) return 3;
    return 4;
  };
  const usable = files.filter((f) => f && typeof f.download_url === 'string' && AUDIO_EXT.test(f.download_url));
  usable.sort((a, b) => rank(a) - rank(b));
  if (usable[0]) return usable[0];
  if (typeof row.download_url === 'string' && AUDIO_EXT.test(row.download_url)) return { download_url: row.download_url };
  return null;
}

function safeUpstream(value) {
  try {
    const u = new URL(String(value), UPSTREAM + '/');
    if (u.protocol !== 'https:' || !UPSTREAM_HOST.test(u.hostname)) return '';
    return u.href;
  } catch (_) { return ''; }
}

/** Keep eligible rows only, remember the real audio URL, and point the client at this gateway. */
function sanitiseRows(rows, base, remember) {
  const out = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object' || !eligibleLicence(row)) continue;
    const id = String(row.upload_id || row.id || '');
    if (!/^\d{1,12}$/.test(id)) continue;
    const file = pickFile(row);
    const real = file && safeUpstream(file.download_url);
    if (!real) continue;
    remember(id, real);
    const proxied = base + '/api/audio/' + id;
    const copy = Object.assign({}, row, { download_url: proxied });
    copy.files = [Object.assign({}, file, { download_url: proxied })];
    delete copy.upload_extra;
    out.push(copy);
  }
  return out;
}

function buildQuery(params) {
  const q = new URLSearchParams();
  q.set('f', 'json');
  q.set('lic', 'by');                      // never user-controllable
  q.set('limit', String(int(params.limit, 1, 40, 20)));
  q.set('offset', String(int(params.offset, 0, 5000, 0)));
  q.set('sort', params.sort === 'rank' ? 'rank' : 'date');
  q.set('ord', params.ord === 'ASC' ? 'ASC' : 'DESC');
  const search = clean(params.search, 100);
  if (search) { q.set('search', search); q.set('search_type', 'any'); }
  const tags = clean(params.tags, 64);
  if (tags && TAG_RE.test(tags)) { q.set('tags', tags); q.set('type', 'any'); }
  if (params.ids && /^\d{1,12}$/.test(String(params.ids))) q.set('ids', String(params.ids));
  return q.toString();   // the view is chosen by the gateway, never by the client
}

function getUpstream(url, headers, redirects) {
  return new Promise((resolve, reject) => {
    const target = safeUpstream(url);
    if (!target) return reject(Object.assign(new Error('blocked host'), { status: 502 }));
    const req = https.get(target, {
      headers: Object.assign({ 'User-Agent': 'GenesisMusicGateway/1.0', Referer: UPSTREAM + '/' }, headers),
      maxHeaderSize: MAX_HEADER, timeout: 20000
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if ((redirects || 0) >= 3) return reject(Object.assign(new Error('too many redirects'), { status: 502 }));
        return resolve(getUpstream(new URL(res.headers.location, target).href, headers, (redirects || 0) + 1));
      }
      resolve(res);
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('upstream timeout'), { status: 504 })));
    req.on('error', (e) => reject(e));
  });
}

function readJson(res) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    res.on('data', (c) => { size += c.length; if (size > MAX_JSON) { res.destroy(); reject(new Error('response too large')); } else chunks.push(c); });
    res.on('end', () => { try { resolve(parseLooseJson(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(e); } });
    res.on('error', reject);
  });
}

function createMusicHandler(cfg) {
  cfg = cfg || {};
  const fetchUp = cfg.getUpstream || getUpstream;
  const allow = cfg.allowOrigin || process.env.MUSIC_ALLOW_ORIGIN || '*';
  const publicBase = String(cfg.publicBase || process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');
  const search = new Map();       // key -> { at, rows }
  const audioUrls = new Map();    // id -> real url (LRU-ish)
  const hits = new Map();         // ip -> { start, n }

  const remember = (id, url) => { audioUrls.delete(id); audioUrls.set(id, url); while (audioUrls.size > 5000) audioUrls.delete(audioUrls.keys().next().value); };
  function limited(req, cost) {
    const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
    const now = Date.now(); let h = hits.get(ip);
    if (!h || now - h.start > 60000) { h = { start: now, n: 0 }; hits.set(ip, h); if (hits.size > 5000) hits.clear(); }
    h.n += cost; return h.n > 240;
  }
  function cors(res) {
    res.setHeader('Access-Control-Allow-Origin', allow);
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }
  function json(res, code, body, cache) {
    cors(res);
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': cache || 'no-store' });
    res.end(JSON.stringify(body));
  }
  const baseOf = (req) => publicBase || ((req.headers['x-forwarded-proto'] || 'https').split(',')[0] + '://' + req.headers.host);

  async function tracks(req, res, url) {
    const params = Object.fromEntries(url.searchParams);
    const query = buildQuery(params);
    const base = baseOf(req);
    const key = base + '?' + query;
    const hit = search.get(key);
    if (hit && Date.now() - hit.at < SEARCH_TTL) return json(res, 200, { data: hit.rows }, 'public, max-age=120');
    let rows = [];
    const attempts = [query, query + '&dataview=links_by_dl'];   // default view carries licence fields; links view is the fallback
    let lastError = null;
    for (const q of attempts) {
      try {
        const up = await fetchUp(UPSTREAM + '/api/query?' + q, { Accept: 'application/json' });
        if (up.statusCode !== 200) { up.resume(); lastError = new Error('upstream ' + up.statusCode); continue; }
        rows = sanitiseRows(rowsOf(await readJson(up)), base, remember);
        if (rows.length || q === attempts[attempts.length - 1]) { lastError = null; break; }
      } catch (e) { lastError = e; }
    }
    if (lastError) return json(res, 502, { error: 'The music catalogue is unavailable right now.' });
    if (search.size >= MAX_CACHE) search.delete(search.keys().next().value);
    search.set(key, { at: Date.now(), rows });
    return json(res, 200, { data: rows }, 'public, max-age=120');
  }

  async function resolveAudio(id, base) {
    if (audioUrls.has(id)) return audioUrls.get(id);
    const up = await fetchUp(UPSTREAM + '/api/query?' + buildQuery({ ids: id, limit: 1 }), { Accept: 'application/json' });
    if (up.statusCode !== 200) { up.resume(); return ''; }
    sanitiseRows(rowsOf(await readJson(up)), base, remember);
    return audioUrls.get(id) || '';
  }

  async function audio(req, res, id) {
    const real = await resolveAudio(id, baseOf(req));
    if (!real) return json(res, 404, { error: 'This track is not available.' });
    const headers = {};
    if (req.headers.range && /^bytes=\d*-\d*$/.test(req.headers.range)) headers.Range = req.headers.range;
    const up = await fetchUp(real, headers);
    const type = String(up.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (![200, 206].includes(up.statusCode) || !/^(audio\/|application\/ogg|application\/octet-stream)/.test(type)) {
      up.resume(); return json(res, 502, { error: 'The audio file could not be fetched.' });
    }
    const len = Number(up.headers['content-length'] || 0);
    if (len > 100 * 1024 * 1024) { up.resume(); return json(res, 413, { error: 'This track is too large.' }); }
    cors(res);
    const out = { 'Content-Type': type.startsWith('audio/') ? type : 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' };
    if (up.headers['content-length']) out['Content-Length'] = up.headers['content-length'];
    if (up.headers['content-range']) out['Content-Range'] = up.headers['content-range'];
    res.writeHead(up.statusCode, out);
    if (req.method === 'HEAD') { up.destroy(); return res.end(); }
    req.on('close', () => up.destroy());
    up.pipe(res);
  }

  /** Returns true when the request belonged to the gateway. */
  return function handle(req, res) {
    let url;
    try { url = new URL(req.url, 'http://gateway.invalid'); } catch (_) { return false; }
    const p = url.pathname;
    const isTracks = p === '/api/tracks';
    const isAudio = /^\/api\/audio\/\d{1,12}$/.test(p);
    const isHealth = p === '/api/music/health';
    if (!isTracks && !isAudio && !isHealth) return false;
    if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); res.end(); return true; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { json(res, 405, { error: 'method not allowed' }); return true; }
    if (isHealth) { json(res, 200, { ok: true }); return true; }
    if (limited(req, isAudio ? 4 : 1)) { json(res, 429, { error: 'Too many requests. Please try again shortly.' }); return true; }
    const run = isTracks ? tracks(req, res, url) : audio(req, res, p.split('/').pop());
    run.catch((e) => { if (!res.headersSent) json(res, (e && e.status) || 502, { error: 'The music service is unavailable right now.' }); else res.destroy(); });
    return true;
  };
}

module.exports = { createMusicHandler, parseLooseJson, eligibleLicence, sanitiseRows, buildQuery, pickFile, safeUpstream, rowsOf };
