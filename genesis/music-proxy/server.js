'use strict';

const http = require('node:http');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const API = 'https://ccmixter.org/api/query';
const SITE = 'https://ccmixter.org';
const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
const PAGE_MAX = 40;
const ALLOWED_LICENSES = new Map([
  ['2.5', 'https://creativecommons.org/licenses/by/2.5/'],
  ['3.0', 'https://creativecommons.org/licenses/by/3.0/'],
  ['4.0', 'https://creativecommons.org/licenses/by/4.0/']
]);
const DEFAULT_ORIGINS = [
  'https://hypernoesis.github.io',
  'https://genesis-dawn.onrender.com',
  'http://localhost:8765',
  'http://127.0.0.1:8765'
];
const allowedOrigins = new Set(
  String(process.env.ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(','))
    .split(',').map(x => x.trim()).filter(Boolean)
);
const cache = new Map();

function clean(value, max = 200) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function rows(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const k of ['data', 'results', 'rows', 'items', 'uploads', 'records', 'result']) {
    if (Array.isArray(payload[k])) return payload[k];
  }
  return [];
}
function idOf(row) {
  return String(row && (row.upload_id || row.id || row.track_id) || '');
}
function allowedLicence(row) {
  const raw = clean(row && (row.license_url || row.licenseUrl || row.upload_license_url || row.license_uri), 300);
  const name = clean(row && (row.license_name || row.upload_license_name || row.license), 100).toLowerCase();
  const version = raw.match(/creativecommons\.org\/licenses\/by\/(2\.5|3\.0|4\.0)\/?/i);
  if (!version) return null;
  const v = version[1];
  return { version: v, url: ALLOWED_LICENSES.get(v), name: 'Attribution' };
}
function safeCcUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const u = new URL(value.trim(), SITE + '/');
    const h = u.hostname.toLowerCase();
    if (u.protocol !== 'https:' || !(h === 'ccmixter.org' || h.endsWith('.ccmixter.org'))) return '';
    return u.href;
  } catch (_) { return ''; }
}
function mimeForFile(file) {
  const fmt = file && file.file_format_info || {};
  const mime = String(fmt.mime_type || '').toLowerCase();
  if (/^audio\/[a-z0-9.+-]+$/.test(mime)) return mime;
  const name = String(file && (file.file_name || file.file_nicname) || '').toLowerCase();
  const ext = name.match(/\.([a-z0-9]{2,5})(?:$|\?)/);
  const map = { mp3: 'audio/mpeg', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', aac: 'audio/aac', m4a: 'audio/mp4' };
  return ext ? (map[ext[1]] || '') : '';
}
function fileScore(file) {
  const mime = mimeForFile(file), name = String(file && file.file_name || '').toLowerCase();
  if (mime === 'audio/mpeg' || name.endsWith('.mp3')) return 0;
  if (mime === 'audio/mp4' || name.endsWith('.m4a')) return 1;
  if (mime === 'audio/aac' || name.endsWith('.aac')) return 2;
  if (mime === 'audio/wav' || name.endsWith('.wav')) return 3;
  if (mime === 'audio/ogg' || name.endsWith('.ogg')) return 4;
  if (mime === 'audio/flac' || name.endsWith('.flac')) return 5;
  return 99;
}
function selectFile(row) {
  const files = Array.isArray(row && row.files) ? row.files.slice() : [];
  files.sort((a, b) => fileScore(a) - fileScore(b));
  return files.find(file => fileScore(file) < 99 && safeCcUrl(file.download_url)) || null;
}
function apiUrl(params) {
  const url = new URL(API);
  Object.entries(params).forEach(([key, value]) => {
    if (value != null && value !== '') url.searchParams.set(key, String(value));
  });
  return url;
}
async function fetchText(url, headers = {}, timeout = 18000) {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json, text/plain, audio/*, */*;q=0.8',
      'User-Agent': 'GenesisMusicLibrary/1.0 (+https://hypernoesis.github.io/dawn)',
      ...headers
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout)
  });
  const body = await response.text();
  if (!response.ok) throw new Error('ccMixter returned HTTP ' + response.status);
  return { response, body };
}
async function fetchJson(params) {
  const url = apiUrl(params);
  const { body } = await fetchText(url, { Accept: 'application/json, text/plain' });
  let value;
  try { value = JSON.parse(body); } catch (_) { throw new Error('ccMixter returned an invalid JSON response.'); }
  if (value && (value.error || value.error_message)) throw new Error(clean(value.error || value.error_message));
  return rows(value);
}
async function fetchInfo(ids) {
  if (!ids.length) return [];
  const key = 'info:' + ids.join(',');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 120000) return hit.rows;
  const info = await fetchJson({
    f: 'json', dataview: 'info', lic: 'by', ids: ids.join(','),
    limit: ids.length, sort: 'date', ord: 'DESC'
  });
  cache.set(key, { at: Date.now(), rows: info });
  return info;
}
async function fetchInfoSingle(id) {
  let info = await fetchInfo([id]);
  let row = info.find(x => idOf(x) === String(id));
  if (row) return row;
  // ccHost installations can limit bulk info views; retry just this numeric ID.
  info = await fetchJson({ f: 'json', dataview: 'info', lic: 'by', ids: id, limit: 1 });
  row = info.find(x => idOf(x) === String(id)) || info[0];
  return row || null;
}
function mergeAndNormalize(browseRows, infoRows, req) {
  const infoMap = new Map(infoRows.map(r => [idOf(r), r]));
  const base = process.env.PUBLIC_BASE_URL
    ? process.env.PUBLIC_BASE_URL.replace(/\/+$/, '')
    : ((req.headers['x-forwarded-proto'] || 'https') + '://' + req.headers.host);
  return browseRows.map(browse => {
    const id = idOf(browse);
    const info = infoMap.get(id);
    if (!info) return null;
    const licence = allowedLicence(info);
    if (!licence) return null;
    const merged = { ...browse, ...info };
    const files = (Array.isArray(info.files) && info.files.length) ? info.files : (browse.files || []);
    const mp3 = selectFile({ files });
    if (!mp3) return null;
    const page = safeCcUrl(info.file_page_url || browse.file_page_url) ||
      (SITE + '/files/' + encodeURIComponent(info.user_name || browse.user_name || 'unknown') + '/' + encodeURIComponent(id));
    return {
      ...merged,
      files: files.map(file => ({
        ...file,
        download_url: (file === mp3) ? (base + '/api/audio/' + encodeURIComponent(id)) : ''
      })),
      download_url: base + '/api/audio/' + encodeURIComponent(id),
      file_name: mp3.file_name || (clean(info.upload_name || browse.upload_name) + '.mp3'),
      file_page_url: page,
      upload_url: page,
      license_name: 'Attribution',
      license_url: licence.url,
      license_version: licence.version
    };
  }).filter(Boolean);
}
async function getTrackRows(reqUrl, req) {
  const idsValue = reqUrl.searchParams.get('ids') || '';
  const ids = idsValue.split(',').map(x => x.trim()).filter(x => /^\d+$/.test(x)).slice(0, PAGE_MAX);
  if (ids.length) {
    const info = await fetchInfo(ids);
    return mergeAndNormalize(info, info, req);
  }
  const limit = Math.max(1, Math.min(PAGE_MAX, Number(reqUrl.searchParams.get('limit')) || 20));
  const offset = Math.max(0, Math.min(100000, Number(reqUrl.searchParams.get('offset')) || 0));
  const q = clean(reqUrl.searchParams.get('search'), 100);
  const tag = clean(reqUrl.searchParams.get('tags'), 48);
  const browse = await fetchJson({
    f: 'json', dataview: 'links_by_dl', lic: 'by', limit, offset,
    sort: 'date', ord: 'DESC',
    ...(q ? { search: q, search_type: 'any' } : {}),
    ...(tag ? { tags: tag, type: 'any' } : {})
  });
  const idsFound = browse.map(idOf).filter(x => /^\d+$/.test(x)).slice(0, PAGE_MAX);
  const info = await fetchInfo(idsFound);
  return mergeAndNormalize(browse, info, req);
}
function publicBase(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  const proto = (req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  return proto + '://' + req.headers.host;
}
function isAllowedOrigin(origin) {
  return !origin || allowedOrigins.has(origin);
}
function setCors(req, res) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (!isAllowedOrigin(origin)) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Length, Content-Range, Content-Type');
  return true;
}
function json(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}
async function findTrackFile(id) {
  const info = await fetchInfoSingle(id);
  if (!info) throw new Error('ccMixter could not verify this track.');
  const licence = allowedLicence(info);
  if (!licence) throw new Error('This upload is not verified as a CC BY 2.5, 3.0 or 4.0 track.');
  let file = selectFile(info);
  if (!file) {
    const more = await fetchJson({ f: 'json', dataview: 'files', lic: 'by', ids: id, limit: 10 });
    file = selectFile(more.find(row => idOf(row) === String(id)) || more[0] || {});
  }
  if (!file) {
    const m3uUrl = apiUrl({ f: 'm3u', ids: id });
    const { body } = await fetchText(m3uUrl, {
      Accept: 'audio/x-mpegurl, audio/mpegurl, text/plain, */*',
      Referer: safeCcUrl(info.file_page_url) || SITE + '/'
    });
    const first = body.split(/\r?\n/).map(x => x.trim()).find(x => x && !x.startsWith('#'));
    const safe = safeCcUrl(first);
    if (safe) {
      file = { download_url: safe, file_name: 'ccmixter-' + id + '.mp3', file_format_info: { mime_type: 'audio/mpeg' } };
    }
  }
  if (!file) throw new Error('No downloadable audio file was found for this CC BY track.');
  return { info, licence, file, page: safeCcUrl(info.file_page_url) || SITE + '/' };
}
async function streamAudio(req, res, id) {
  const resolved = await findTrackFile(id);
  const originUrl = safeCcUrl(resolved.file.download_url);
  if (!originUrl) throw new Error('The ccMixter audio URL is not trusted.');
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 GenesisMusicLibrary/1.0',
    Referer: resolved.page,
    Accept: 'audio/*, application/octet-stream, */*;q=0.8'
  };
  if (req.headers.range) headers.Range = req.headers.range;
  const upstream = await fetch(originUrl, {
    method: req.method === 'HEAD' ? 'HEAD' : 'GET',
    headers, redirect: 'follow', signal: AbortSignal.timeout(45000)
  });
  if (!upstream.ok && upstream.status !== 206) {
    throw new Error('ccMixter audio delivery failed (HTTP ' + upstream.status + ').');
  }
  const finalUrl = safeCcUrl(upstream.url || originUrl);
  if (!finalUrl) {
    await upstream.body?.cancel().catch(() => {});
    throw new Error('ccMixter redirected the audio to an untrusted host.');
  }
  const contentType = upstream.headers.get('content-type') ||
    (resolved.file.file_format_info && resolved.file.file_format_info.mime_type) || 'application/octet-stream';
  if (!/^audio\//i.test(contentType) && !/octet-stream/i.test(contentType)) {
    await upstream.body?.cancel().catch(() => {});
    throw new Error('ccMixter did not return an audio file.');
  }
  const length = Number(upstream.headers.get('content-length') || 0);
  if (length > MAX_AUDIO_BYTES) {
    await upstream.body?.cancel().catch(() => {});
    throw new Error('This track is too large to import.');
  }
  const responseHeaders = {
    'Content-Type': contentType,
    'Cache-Control': 'private, max-age=300',
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline; filename="' + clean(resolved.file.file_name || ('ccmixter-' + id + '.mp3'), 140).replace(/["\r\n]/g, '') + '"'
  };
  if (length) responseHeaders['Content-Length'] = String(length);
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) responseHeaders['Content-Range'] = contentRange;
  res.writeHead(upstream.status, responseHeaders);
  if (req.method === 'HEAD') {
    await upstream.body?.cancel().catch(() => {});
    return res.end();
  }
  if (!upstream.body) return res.end();
  let total = 0;
  const limiter = new Transform({
    transform(chunk, encoding, callback) {
      total += chunk.length;
      if (total > MAX_AUDIO_BYTES) return callback(new Error('Audio file exceeded the size limit.'));
      callback(null, chunk);
    }
  });
  await pipeline(Readable.fromWeb(upstream.body), limiter, res);
}
const server = http.createServer(async (req, res) => {
  if (!setCors(req, res)) return json(res, 403, { error: 'Origin is not allowed.' });
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    return res.end();
  }
  let url;
  try { url = new URL(req.url, 'http://gateway.local'); }
  catch (_) { return json(res, 400, { error: 'Invalid request URL.' }); }

  if (req.method === 'GET' && url.pathname === '/healthz') {
    return json(res, 200, { ok: true, service: 'genesis-ccmixter-gateway', provider: 'ccMixter' });
  }
  if (req.method === 'GET' && url.pathname === '/api/tracks') {
    try {
      const data = await getTrackRows(url, req);
      return json(res, 200, { data, provider: 'ccMixter', licenceFilter: 'CC BY 2.5/3.0/4.0' });
    } catch (error) {
      return json(res, 502, { error: clean(error.message || 'ccMixter catalogue unavailable.', 240) });
    }
  }
  const audioMatch = url.pathname.match(/^\/api\/audio\/(\d+)$/);
  if ((req.method === 'GET' || req.method === 'HEAD') && audioMatch) {
    try { await streamAudio(req, res, audioMatch[1]); }
    catch (error) {
      if (!res.headersSent) json(res, 502, { error: clean(error.message || 'ccMixter audio unavailable.', 240) });
      else res.destroy(error);
    }
    return;
  }
  return json(res, 404, { error: 'Route not found.' });
});

const port = Number(process.env.PORT || 10000);
server.listen(port, '0.0.0.0', () => {
  process.stdout.write('Genesis ccMixter gateway listening on ' + port + '\n');
});
