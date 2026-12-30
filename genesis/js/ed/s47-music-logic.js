/* Music library logic for Genesis Editor. Three sources:
   1. The library: CC0 / public-domain tracks shipped with the app (no credit needed), plus the Kevin MacLeod
      catalogue (CC BY 4.0, credit needed), whose audio is downloaded when a track is used.
   2. Online: the ccMixter Attribution catalogue described below. Credit needed.
   3. Online: Openverse, a search over openly licensed catalogues. Only CC BY, CC0 and public-domain
      marks are asked for and accepted, because music under a video is an adaptation and the video may be sold.
   Search is constrained to the ccMixter Query API's Attribution (lic=by) catalogue.
   A selected track is re-checked, downloaded into Genesis project storage, and then
   edited/exported as an ordinary local audio asset. No remote music stream is used
   as a project asset or export dependency. */
(function (root) {
  'use strict';

  const SITE = 'https://ccmixter.org';
  const CC_BY_25 = 'https://creativecommons.org/licenses/by/2.5/';
  const CC_BY_3 = 'https://creativecommons.org/licenses/by/3.0/';
  const CC_BY_4 = 'https://creativecommons.org/licenses/by/4.0/';
  const configuredProxy = root.VS && root.VS.config && typeof root.VS.config.ccMixterApiBase === 'string' && root.VS.config.ccMixterApiBase.trim()
    ? root.VS.config.ccMixterApiBase.trim().replace(/\/+$/, '')
    : 'https://genesis-signaling.onrender.com';
  const API = configuredProxy ? configuredProxy + '/api/tracks' : SITE + '/api/query';
  const PROXY_BASE = configuredProxy;
  const PAGE_SIZE = 20;
  const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
  const GENRES = [
    { value: '', label: 'All styles' },
    { value: 'afrobeats', label: 'Afrobeats' },
    { value: 'cinematic', label: 'Cinematic' },
    { value: 'ambient', label: 'Ambient' },
    { value: 'electronic', label: 'Electronic' },
    { value: 'hip_hop', label: 'Hip-hop' },
    { value: 'jazz', label: 'Jazz' },
    { value: 'piano', label: 'Piano' },
    { value: 'acoustic', label: 'Acoustic' },
    { value: 'orchestral', label: 'Orchestral' },
    { value: 'instrumental', label: 'Instrumental' },
    { value: 'downtempo', label: 'Downtempo' },
    { value: 'chill', label: 'Chill' },
    { value: 'lofi', label: 'Lo-fi' },
    { value: 'rock', label: 'Rock' },
    { value: 'dance', label: 'Dance' }
  ];
  const MIME_BY_EXT = {
    mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4',
    aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', flac: 'audio/flac'
  };

  const clean = (value, max) => String(value == null ? '' : value)
    .replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 180);

  function safeSiteUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const u = new URL(value.trim(), SITE + '/');
      const host = u.hostname.toLowerCase();
      if (u.protocol !== 'https:' || !(host === 'ccmixter.org' || host.endsWith('.ccmixter.org'))) return '';
      return u.href;
    } catch (_) { return ''; }
  }

  function safeLicenceUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const u = new URL(value.trim());
      if (!/^https?:$/.test(u.protocol) || u.hostname.toLowerCase() !== 'creativecommons.org') return '';
      if (/^\/licenses\/by\/2\.5\/?$/i.test(u.pathname)) return CC_BY_25;
      if (/^\/licenses\/by\/3\.0\/?$/i.test(u.pathname)) return CC_BY_3;
      if (/^\/licenses\/by\/4\.0\/?$/i.test(u.pathname)) return CC_BY_4;
      return '';
    } catch (_) { return ''; }
  }

  function safeProxyAudioUrl(value) {
    if (!PROXY_BASE || typeof value !== 'string' || !value.trim()) return '';
    try {
      const base = new URL(PROXY_BASE);
      const u = new URL(value.trim(), base.href + '/');
      if (u.protocol !== 'https:' || u.origin !== base.origin || !/^\/api\/audio\/\d+$/.test(u.pathname)) return '';
      return u.href;
    } catch (_) { return ''; }
  }

  function trackPage(value, user, id) {
    const exact = safeSiteUrl(value);
    if (exact && /\/files\//i.test(new URL(exact).pathname)) return exact;
    const name = clean(user, 80).replace(/[^a-z0-9_.-]/gi, '_');
    return name && id ? SITE + '/files/' + encodeURIComponent(name) + '/' + encodeURIComponent(id) : SITE + '/';
  }

  function licenceText(row) {
    const candidates = [
      row && row.license_url, row && row.licenseUrl, row && row.upload_license_url,
      row && row.license_uri, row && row.license, row && row.upload_license,
      row && row.licence, row && row.licence_url, row && row.license_name,
      row && row.upload_license_name
    ];
    for (const value of candidates) {
      if (value && typeof value === 'object') {
        const v = value.url || value.uri || value.name || value.code || '';
        if (v) return String(v);
      }
      if (value != null && String(value).trim()) return String(value).trim();
    }
    return '';
  }

  function licenceFacts(row, filteredByAttribution) {
    const raw = licenceText(row);
    const lower = raw.toLowerCase();
    const licenceUrl = safeLicenceUrl(raw) ||
      safeLicenceUrl(row && (row.license_url || row.licenseUrl || row.upload_license_url || row.license_uri));
    const forbidden = /non.?commercial|by-nc|by_nc|no.?deriv|no.?derivative|by-nd|by_nd|by-sa|by_sa|share.?alike|sampling\+?|ncsplus|bync/i.test(lower);
    const explicitBy = /(^|[^a-z])by([^a-z]|$)|creative commons attribution|creativecommons\.org\/licenses\/by\/(3\.0|4\.0)/i.test(lower) || !!licenceUrl;
    const allowed = !forbidden && (explicitBy || (!!filteredByAttribution && !raw));
    const version = /2\.5/.test(raw) || licenceUrl === CC_BY_25 ? 2.5 :
      (/4\.0/.test(raw) || licenceUrl === CC_BY_4 ? 4 : 3);
    return {
      allowed,
      raw: clean(raw || (filteredByAttribution ? 'Attribution (ccMixter lic=by filter)' : ''), 180),
      url: licenceUrl || (allowed ? (version === 2.5 ? CC_BY_25 : (version === 4 ? CC_BY_4 : CC_BY_3)) : ''),
      version
    };
  }

  function nestedRows(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return [];
    for (const key of ['data', 'results', 'rows', 'items', 'uploads', 'records', 'result']) {
      const value = payload[key];
      if (Array.isArray(value)) return value;
      if (value && typeof value === 'object') {
        for (const nestedKey of ['data', 'rows', 'items', 'uploads', 'results']) {
          if (Array.isArray(value[nestedKey])) return value[nestedKey];
        }
      }
    }
    return [];
  }

  function valueFrom(row, names) {
    for (const name of names) {
      const value = row && row[name];
      if (value != null && value !== '') return value;
    }
    return '';
  }

  function safeImageUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    const exact = safeSiteUrl(value);
    if (!exact) return '';
    const u = new URL(exact);
    return /\.(png|jpe?g|webp|gif|avif)(?:$|\?)/i.test(u.pathname + u.search) ? exact : '';
  }

  function absoluteDownload(value) {
    if (value && typeof value === 'object') value = value.url || value.href || value.download_url || value.src || '';
    if (typeof value !== 'string' || !value.trim()) return '';
    const exact = safeSiteUrl(value) || safeProxyAudioUrl(value);
    if (!exact) return '';
    const u = new URL(exact);
    if (/\.(zip|rar|7z|pdf|jpg|jpeg,png|gif)(?:$|\?)/i.test(u.pathname + u.search)) return '';
    return exact;
  }

  function extractDownload(row) {
    const direct = valueFrom(row, [
      'download_url', 'downloadUrl', 'download_link', 'downloadLink', 'direct_download',
      'file_url', 'fileUrl', 'media_url', 'mediaUrl', 'stream_url', 'streamUrl',
      'url_download', 'download', 'file'
    ]);
    const first = absoluteDownload(direct);
    if (first) return first;

    const groups = [row && row.links, row && row.files, row && row.downloads, row && row.media];
    for (const group of groups) {
      const list = Array.isArray(group) ? group : (group && typeof group === 'object' ? Object.values(group) : []);
      for (const entry of list) {
        const rel = clean(entry && (entry.rel || entry.type || entry.label || entry.name), 60).toLowerCase();
        const rawUrl = entry && (entry.url || entry.href || entry.src || entry.download_url);
        if (!rawUrl || (rel && !/download|audio|stream|mp3|media|file/i.test(rel))) continue;
        const u = absoluteDownload(rawUrl);
        if (u) return u;
      }
    }
    return '';
  }

  function seconds(value) {
    if (typeof value === 'string' && /^\d{1,3}:\d{2}(?::\d{2})?$/.test(value.trim())) {
      const parts = value.trim().split(':').map(Number);
      return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
    }
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function time(value) {
    const total = Math.max(0, Math.floor(Number(value) || 0));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return String(minutes) + ':' + String(seconds).padStart(2, '0');
  }

  function fromCcMixter(row, filteredByAttribution) {
    if (!row || typeof row !== 'object') return null;
    const upload = row.upload && typeof row.upload === 'object' ? row.upload : {};
    const user = row.user && typeof row.user === 'object' ? row.user : {};
    const file = row.file && typeof row.file === 'object' ? row.file : {};
    const id = String(valueFrom(row, ['upload_id', 'id', 'uploadId', 'file_id', 'track_id']) ||
      valueFrom(upload, ['upload_id', 'id']) || '');
    const title = clean(valueFrom(row, ['upload_name', 'title', 'name', 'track_title', 'file_name']) ||
      valueFrom(upload, ['upload_name', 'title', 'name']), 140);
    if (!id || !title) return null;

    const artist = clean(valueFrom(row, [
      'user_real_name', 'artist_name', 'artist', 'username', 'user_name', 'uploader'
    ]) || valueFrom(user, ['real_name', 'name', 'display_name', 'username', 'user_name', 'login']) ||
      valueFrom(upload, ['user_real_name', 'user_name']), 100) || 'Unknown artist';
    const artistHandle = clean(valueFrom(row, ['user_name', 'username', 'uploader']) ||
      valueFrom(user, ['username', 'user_name', 'login']) || valueFrom(upload, ['user_name']), 80);
    const licence = licenceFacts(Object.assign({}, row, upload), filteredByAttribution);
    if (!licence.allowed) return null;

    const page = trackPage(valueFrom(row, ['file_page_url', 'upload_url', 'permalink', 'detail_url', 'page_url', 'page']) ||
      valueFrom(upload, ['file_page_url', 'upload_url', 'permalink']), artistHandle, id);
    const downloadUrl = extractDownload(Object.assign({}, row, file));
    const uploadExtra = row.upload_extra || upload.upload_extra || {};
    const tagsValue = valueFrom(row, ['upload_tags', 'upload_tags_list', 'tags', 'tag_list', 'genre', 'genres']) ||
      valueFrom(upload, ['upload_tags', 'tags', 'genre']) || valueFrom(uploadExtra, ['usertags']);
    const tags = (Array.isArray(tagsValue) ? tagsValue : String(tagsValue || '').split(/[;,|]+/))
      .map((x) => clean(typeof x === 'object' ? (x.name || x.tag || '') : x, 32))
      .filter(Boolean).filter((x) => !/^(audio|mp3|flac|stereo|mono|kbps|vbr|attribution)$/i.test(x)).slice(0, 16);
    const cover = safeImageUrl(valueFrom(row, ['cover_url', 'artwork_url', 'thumbnail_url', 'image_url', 'avatar_url']));
    const files = Array.isArray(row.files) ? row.files : (Array.isArray(file.files) ? file.files : []);
    const preferredFile = files.slice().sort((a, b) => {
      const score = (f) => {
        const fmt = f && f.file_format_info || {};
        const ext = String(f && (f.file_nicname || f.file_name) || fmt['default-ext'] || '').toLowerCase();
        const mime = String(fmt.mime_type || '').toLowerCase();
        return (ext.includes('mp3') || mime === 'audio/mpeg') ? 0 : (ext.includes('wav') ? 1 : (ext.includes('ogg') ? 2 : (ext.includes('flac') ? 3 : 4)));
      };
      return score(a) - score(b);
    })[0] || {};
    const fmt = preferredFile.file_format_info || {};
    const rawDuration = valueFrom(row, ['duration', 'upload_duration', 'length', 'playtime', 'track_duration']) ||
      valueFrom(file, ['duration', 'length']) || valueFrom(fmt, ['ps', 'duration']) || '';
    return {
      provider: 'ccMixter',
      id: 'ccmixter:' + id,
      providerId: id,
      title,
      artist,
      artistHandle,
      cover,
      duration: seconds(rawDuration),
      genre: clean(valueFrom(row, ['genre', 'primary_tag']) || tags[0] || '', 48),
      tags,
      description: clean(valueFrom(row, ['description', 'upload_description', 'summary']), 320),
      page,
      downloadUrl,
      previewUrl: downloadUrl,
      licence: licence.raw || 'CC BY',
      licenceUrl: licence.url,
      licenceVersion: licence.version,
      licenceCode: 'by',
      queryLicence: 'by',
      fileName: clean(valueFrom(row, ['file_name']) || valueFrom(preferredFile, ['file_name', 'file_nicname']) || '', 160),
      downloadable: !!downloadUrl,
      videoExportEligible: !!downloadUrl,
      rightsReason: downloadUrl
        ? 'CC BY: commercial video use and synchronisation are allowed with attribution.'
        : 'CC BY track found, but ccMixter did not provide a usable direct audio download.',
      uploadedAt: clean(valueFrom(row, ['upload_date', 'date', 'created_at']), 40)
    };
  }

  /* ---- Openverse ---- */
  const OPEN_API = 'https://api.openverse.org/v1/audio/';
  const OPEN_PAGE = 20;            // the largest page an anonymous caller may ask for
  const OPEN_LAST_PAGE = 12;       // and the deepest it may go
  const OPEN_LICENCES = ['by', 'cc0', 'pdm'];
  const OPEN_HOSTS = /(^|\.)jamendo\.com$|^upload\.wikimedia\.org$|^cdn\.freesound\.org$/;
  const isOpen = (track) => !!track && track.provider === 'Openverse';
  function httpsUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const u = new URL(value.trim().replace(/^http:\/\//i, 'https://'));
      return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
    } catch (_) { return ''; }
  }
  const safeOpenUrl = (value) => {
    const url = httpsUrl(value);
    return url && OPEN_HOSTS.test(new URL(url).hostname) ? url : '';
  };

  function fromOpenverse(row) {
    if (!row || typeof row !== 'object' || row.mature) return null;
    const code = String(row.license || '').toLowerCase();
    const url = safeOpenUrl(row.url);
    const title = clean(row.title, 140);
    const id = clean(row.id, 64).replace(/[^a-z0-9-]/gi, '');
    if (!OPEN_LICENCES.includes(code) || !url || !title || !id || /^midi?$/i.test(row.filetype || '')) return null;
    const length = Number(row.duration) > 0 ? Math.round(Number(row.duration) / 1000) : 0;
    if (length && length < 15) return null;   // stings and jingles, not music to put under a video
    const version = code === 'by' ? (Number(row.license_version) || 4) : 1;
    const page = httpsUrl(row.foreign_landing_url);
    let licenceUrl = httpsUrl(row.license_url);
    if (!licenceUrl || new URL(licenceUrl).hostname !== 'creativecommons.org') {
      licenceUrl = code === 'by' ? 'https://creativecommons.org/licenses/by/' + version.toFixed(1) + '/'
        : (code === 'cc0' ? CC0 : 'https://creativecommons.org/publicdomain/mark/1.0/');
    }
    const genre = clean((Array.isArray(row.genres) && row.genres[0]) || '', 48);
    return {
      provider: 'Openverse', id: 'open:' + id, providerId: id, title, artist: clean(row.creator, 100) || 'Unknown artist',
      artistHandle: '', cover: httpsUrl(row.thumbnail), duration: length,
      genre: genre ? genre.charAt(0).toUpperCase() + genre.slice(1) : '', tags: [], bpm: 0, description: '',
      page: page || licenceUrl, downloadUrl: url, previewUrl: url, licenceCode: code,
      licence: code === 'by' ? 'CC BY' : (code === 'cc0' ? 'CC0' : 'Public domain'), licenceUrl, licenceVersion: version,
      downloadable: true, videoExportEligible: true
    };
  }

  const openCache = new Map();
  /* One page of results: { items, done }. `done` comes from the catalogue, because rows that fail the checks
     above make a short page look like the last one. */
  async function searchOpen(query, style, offset, options) {
    const terms = clean([query, style].filter(Boolean).join(' '), 100);
    const page = Math.floor((offset || 0) / OPEN_PAGE) + 1;
    if (!terms || page > OPEN_LAST_PAGE) return { items: [], done: true };
    const u = new URL(OPEN_API);
    u.searchParams.set('q', terms);
    u.searchParams.set('license', OPEN_LICENCES.join(','));
    u.searchParams.set('category', 'music');
    u.searchParams.set('page_size', String(OPEN_PAGE));
    u.searchParams.set('page', String(page));
    if (openCache.has(u.href)) return openCache.get(u.href);
    const response = await fetch(u.href, { headers: { Accept: 'application/json' }, mode: 'cors', credentials: 'omit',
      signal: options && options.signal });
    if (!response.ok) throw new Error(response.status === 429 || response.status === 401
      ? 'Online music is busy right now. Try again in a few minutes.' : 'Online music could not be searched.');
    const payload = await response.json();
    const rows = payload && Array.isArray(payload.results) ? payload.results : [];
    const result = { items: rows.map(fromOpenverse).filter(Boolean),
      done: !rows.length || page >= OPEN_LAST_PAGE || page >= Number(payload.page_count || 0) };
    if (openCache.size >= 40) openCache.delete(openCache.keys().next().value);
    openCache.set(u.href, result);
    return result;
  }

  async function downloadOpen(track, options) {
    const url = safeOpenUrl(track.downloadUrl);
    const controller = new AbortController();
    const abortExternal = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', abortExternal, { once: true });
    }
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'no-store',
        referrerPolicy: 'no-referrer', signal: controller.signal });
      if (!response.ok) throw new Error('refused');
      const type = response.headers.get('content-type') || '';
      if (/text\/html|application\/json/i.test(type)) throw new Error('not audio');
      if (Number(response.headers.get('content-length') || 0) > MAX_AUDIO_BYTES) throw new Error('This track is too large to import on this device.');
      const raw = await response.blob();
      if (!raw || raw.size < 1000 || raw.size > MAX_AUDIO_BYTES) throw new Error('not audio');
      const named = extensionOf(url);
      const extension = extensionFromMime(type) || (Object.prototype.hasOwnProperty.call(MIME_BY_EXT, named) ? named : 'mp3');
      const blob = /^audio\//i.test(raw.type || '') ? raw : new Blob([raw], { type: MIME_BY_EXT[extension] });
      return { track, blob, name: clean(track.title, 100) + '.' + extension };
    } catch (error) {
      if (error && /too large/.test(error.message)) throw error;
      if (options.signal && options.signal.aborted) throw new Error('Audio import was cancelled.');
      throw new Error('This track could not be downloaded. Try another one, or open its page under ⋯ and import the file.');
    } finally {
      clearTimeout(timeout);
      if (options.signal) options.signal.removeEventListener('abort', abortExternal);
    }
  }

  /* ---- built-in library: CC0 files served by the app itself ---- */
  const LOCAL_DIR = 'assets/library/music/';
  const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
  const LOCAL_MOODS = [
    { value: '', label: 'For you' }, { value: 'free', label: 'No credit' }, { value: 'upbeat', label: 'Upbeat' }, { value: 'cinematic', label: 'Cinematic' },
    { value: 'chill', label: 'Chill' }, { value: 'happy', label: 'Happy' }, { value: 'emotional', label: 'Emotional' },
    { value: 'electronic', label: 'Electronic' }, { value: 'world', label: 'World' }, { value: 'suspense', label: 'Suspense' }
  ];
  const WORDS = {
    upbeat: 'energetic dance fast promo', cinematic: 'epic trailer film orchestral action', chill: 'calm relax lofi lo-fi soft study',
    happy: 'fun playful comedy kids ukulele', emotional: 'romantic sad love piano wedding', electronic: 'tech synth beat',
    world: 'bongos reggae bollywood culture', suspense: 'horror dark scary tension'
  };
  const isLocal = (track) => !!track && track.provider === 'Genesis';
  const BIG_BASE = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/';
  const BIG_PAGE = 'https://incompetech.com/music/royalty-free/';
  const BIG_ARTIST = 'Kevin MacLeod (incompetech.com)';
  const SPARE = 'KevinMacLeod_2019-04_Discography';   // an Internet Archive copy, used if the first source refuses
  const isBig = (track) => !!track && track.provider === 'Incompetech';
  const safeBigUrl = (value) => {
    const url = String(value || '');
    return url.startsWith(BIG_BASE) && /^[^/?#]+\.mp3$/i.test(url.slice(BIG_BASE.length)) ? url : '';
  };

  function fromBig(row) {
    if (!row || !row[0]) return null;
    const title = clean(row[0], 140), url = safeBigUrl(BIG_BASE + encodeURIComponent(row[1] || row[0] + '.mp3'));
    if (!url) return null;
    const moods = String(row[4] || '').split(' ').filter(Boolean);
    const first = LOCAL_MOODS.find((m) => m.value === moods[0]);
    const id = 'km-' + String(row[1] || row[0]).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return {
      provider: 'Incompetech', id: 'big:' + id, providerId: id, title, artist: 'Kevin MacLeod', creditArtist: BIG_ARTIST, artistHandle: '', cover: '',
      duration: seconds(row[2]), genre: first ? first.label : '', mood: moods[0] || '', moods, words: String(row[5] || ''), tags: [],
      bpm: Number(row[3]) || 0, description: '', page: BIG_PAGE, downloadUrl: url, previewUrl: url, licence: 'CC BY', licenceUrl: CC_BY_4,
      licenceVersion: 4, licenceCode: 'by', downloadable: true, videoExportEligible: true,
      rightsReason: 'Free for any video with credit, which is added to your export.'
    };
  }
  const safeLocalUrl = (value) => (/^assets\/library\/music\/[a-z0-9-]+\.mp3$/.test(String(value || '')) ? String(value) : '');

  function fromCatalog(row) {
    const url = row && safeLocalUrl(LOCAL_DIR + row.file);
    if (!url || !row.id || !row.title) return null;
    const mood = LOCAL_MOODS.find((m) => m.value === row.mood);
    return {
      provider: 'Genesis', id: 'genesis:' + row.id, providerId: String(row.id), title: clean(row.title, 140),
      artist: clean(row.artist, 100) || 'Public domain', artistHandle: '', cover: '', duration: seconds(row.duration),
      genre: mood ? mood.label : '', mood: row.mood || '', tags: [], bpm: Number(row.bpm) || 0, description: '', page: '',
      downloadUrl: url, previewUrl: url, licence: 'CC0', licenceUrl: CC0, licenceVersion: 1, licenceCode: 'cc0',
      downloadable: true, videoExportEligible: true, rightsReason: 'Public domain (CC0): free for any video, no credit needed.'
    };
  }

  /* One track from each mood in turn, so the first screen shows the range instead of thirteen of a kind. */
  function mixed(tracks) {
    const groups = LOCAL_MOODS.filter((m) => m.value && m.value !== 'free').map((m) => tracks.filter((t) => t.mood === m.value));
    const out = [];
    for (let i = 0; groups.some((g) => i < g.length); i++) groups.forEach((g) => { if (g[i]) out.push(g[i]); });
    return out.concat(tracks.filter((t) => out.indexOf(t) < 0));
  }

  /* Take turns, so both kinds are on the first screen. */
  function alternate(a, b) {
    const out = [];
    for (let i = 0; i < a.length || i < b.length; i++) { if (i < a.length) out.push(a[i]); if (i < b.length) out.push(b[i]); }
    return out;
  }

  function filterCatalog(tracks, query, mood) {
    const words = clean(query, 100).toLowerCase().split(' ').filter(Boolean);
    const inMood = (t) => !mood || (mood === 'free' ? isLocal(t) : (t.moods ? t.moods.includes(mood) : t.mood === mood));
    const found = tracks.filter((t) => inMood(t) && words.every((w) => (t.title + ' ' + t.artist + ' ' + t.genre + ' ' +
      (t.moods || [t.mood]).map((m) => m + ' ' + (WORDS[m] || '')).join(' ') + ' ' + (t.words || '')).toLowerCase().includes(w)));
    // a search for a title should put that title first
    if (words.length) {
      const q = words.join(' '), rank = (t) => (t.title.toLowerCase().startsWith(q) ? 0 : (t.title.toLowerCase().includes(q) ? 1 : 2));
      return found.sort((a, b) => rank(a) - rank(b));
    }
    const free = found.filter(isLocal), big = found.filter((t) => !isLocal(t));
    return alternate(mood ? free : mixed(free), big);
  }

  let catalog = null;
  const readList = (name, make) => fetch(LOCAL_DIR + name).then((r) => {
    if (!r.ok) throw new Error('The music library could not be loaded (' + r.status + ').');
    return r.json();
  }).then((data) => (data.tracks || []).map(make).filter(Boolean));
  function loadCatalog() {
    if (!catalog) {
      // the built-in tracks must load; the big list is extra, so its failure does not empty the library
      catalog = Promise.all([readList('catalog.json', fromCatalog), readList('big.json', fromBig).catch(() => null)])
        .then(([free, big]) => { if (!big) catalog = null; return free.concat(big || []); })
        .catch((error) => { catalog = null; throw error; });
    }
    return catalog;
  }

  const audioBlob = async (url) => {
    const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('refused');
    const raw = await response.blob();
    if (!raw || raw.size < 1000 || /text|json|html/i.test(raw.type || '')) throw new Error('not audio');
    return /^audio\//i.test(raw.type || '') ? raw : new Blob([raw], { type: 'audio/mpeg' });
  };

  /* The path of this title inside the Internet Archive copy, or ''. */
  function sparePath(files, title) {
    const want = String(title || '').toLowerCase();
    const hit = (files || []).find((f) => /\.mp3$/i.test(f.name || '') &&
      f.name.split('/').pop().replace(/\.mp3$/i, '').replace(/^kevin macleod - (\d+ - )?/i, '').toLowerCase() === want);
    return hit ? hit.name : '';
  }

  async function downloadBig(track) {
    const url = safeBigUrl(track.downloadUrl);
    if (!url) throw new Error('This track is not part of the library.');
    const done = (blob) => ({ track, blob, name: clean(track.title, 100) + '.mp3' });
    try { return done(await audioBlob(url)); } catch (_) { /* try the spare copy */ }
    try {
      const list = await (await fetch('https://archive.org/metadata/' + SPARE, { credentials: 'omit' })).json();
      const path = sparePath(list.files, track.title);
      if (path) return done(await audioBlob('https://archive.org/download/' + SPARE + '/' + path.split('/').map(encodeURIComponent).join('/')));
    } catch (_) { /* reported below */ }
    throw new Error('This track could not be downloaded. Check your connection, or pick one under No credit.');
  }

  async function downloadLocal(track) {
    const url = safeLocalUrl(track.downloadUrl);
    if (!url) throw new Error('This track is not part of the library.');
    const response = await fetch(url);
    if (!response.ok) throw new Error('Audio download failed (' + response.status + '). Check your connection.');
    const raw = await response.blob();
    if (!raw || !raw.size || /text\/html/i.test(raw.type || '')) throw new Error('The audio file could not be read.');
    return { track, blob: /^audio\//i.test(raw.type || '') ? raw : new Blob([raw], { type: 'audio/mpeg' }), name: clean(track.title, 100) + '.mp3' };
  }

  function exportEligibility(track) {
    if (!track || !track.providerId) return { allowed: false, reason: 'Track metadata is incomplete.' };
    if (isBig(track)) {
      return safeBigUrl(track.downloadUrl) ? { allowed: true, reason: 'Free for any video with credit, which is added to your export.' }
        : { allowed: false, reason: 'This track is not part of the library.' };
    }
    if (isLocal(track)) {
      return safeLocalUrl(track.downloadUrl) ? { allowed: true, reason: 'Public domain (CC0): free for any video, no credit needed.' }
        : { allowed: false, reason: 'This track is not part of the library.' };
    }
    if (isOpen(track)) {
      if (!OPEN_LICENCES.includes(track.licenceCode) || !safeOpenUrl(track.downloadUrl)) return { allowed: false, reason: 'This track is not cleared for video.' };
      return { allowed: true, reason: track.licenceCode === 'by' ? 'CC BY: free for any video with credit.' : 'Public domain: free for any video.' };
    }
    const licence = licenceFacts(track, track.queryLicence === 'by');
    if (!licence.allowed) return { allowed: false, reason: 'This track is not verified as CC BY.' };
    if (!absoluteDownload(track.downloadUrl)) return { allowed: false, reason: 'No safe direct audio download is available for this track.' };
    return { allowed: true, reason: 'CC BY: commercial video use and synchronisation are allowed with attribution.' };
  }

  function queryUrl(query, genre, offset, limit, ids) {
    const u = new URL(API);
    u.searchParams.set('f', 'json');
    u.searchParams.set('dataview', 'links_by_dl');
    u.searchParams.set('lic', 'by');
    u.searchParams.set('limit', String(Math.max(1, Math.min(40, limit || PAGE_SIZE))));
    u.searchParams.set('offset', String(Math.max(0, offset || 0)));
    u.searchParams.set('sort', 'date');
    u.searchParams.set('ord', 'DESC');
    if (query) {
      u.searchParams.set('search', clean(query, 100));
      u.searchParams.set('search_type', 'any');
    }
    if (genre) {
      u.searchParams.set('tags', clean(genre, 48));
      u.searchParams.set('type', 'any');
    }
    if (ids) u.searchParams.set('ids', String(ids));
    return u.href;
  }

  async function requestUrl(url, options) {
    options = options || {};
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      signal: options.signal
    });
    if (!response.ok) {
      if (response.status === 429) throw new Error('ccMixter is receiving too many requests. Please try again shortly.');
      throw new Error('ccMixter returned an error (' + response.status + ').');
    }
    const type = response.headers && response.headers.get ? (response.headers.get('content-type') || '') : '';
    if (type && !/json|javascript|text\/plain/i.test(type)) {
      throw new Error('ccMixter returned an unexpected catalogue format.');
    }
    const payload = await response.json();
    if (payload && (payload.error || payload.error_message)) throw new Error(clean(payload.error || payload.error_message, 180));
    return payload;
  }

  /* The default search: the built-in library. */
  async function searchTracks(query, mood, offset) {
    if (typeof mood === 'number') { offset = mood; mood = ''; }
    const from = offset || 0;
    return filterCatalog(await loadCatalog(), query || '', mood || '').slice(from, from + PAGE_SIZE);
  }

  async function searchOnline(query, genre, offset, options) {
    if (typeof genre === 'number') { options = offset; offset = genre; genre = ''; }
    const url = queryUrl(query || '', genre || '', offset || 0, PAGE_SIZE);
    const payload = await requestUrl(url, options);
    return nestedRows(payload).map((row) => fromCcMixter(row, true)).filter(Boolean);
  }

  async function getTrack(id, options) {
    const payload = await requestUrl(queryUrl('', '', 0, 5, id), options);
    const row = nestedRows(payload).map((item) => fromCcMixter(item, true)).find((item) => item && item.providerId === String(id));
    if (!row) throw new Error('ccMixter no longer lists this track under its Attribution licence.');
    return row;
  }

  function extensionOf(url, suggested) {
    const text = String(suggested || '');
    const cleanName = text || (() => { try { return new URL(url).pathname.split('/').pop() || ''; } catch (_) { return ''; } })();
    const m = cleanName.toLowerCase().match(/\.([a-z0-9]{2,5})(?:$|\?)/);
    return m ? m[1] : '';
  }

  function extensionFromMime(contentType) {
    const mime = String(contentType || '').split(';')[0].trim().toLowerCase();
    return ({
      'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a',
      'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav',
      'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'application/ogg': 'ogg',
      'audio/flac': 'flac', 'audio/x-flac': 'flac'
    })[mime] || '';
  }

  async function downloadTrack(track, options) {
    options = options || {};
    const rights = exportEligibility(track);
    if (!rights.allowed) throw new Error(rights.reason);
    if (isLocal(track)) return downloadLocal(track);
    if (isBig(track)) return downloadBig(track);
    if (isOpen(track)) return downloadOpen(track, options);
    const fresh = await getTrack(track.providerId, options);
    const checked = exportEligibility(fresh);
    if (!checked.allowed) throw new Error(checked.reason);
    const url = absoluteDownload(fresh.downloadUrl);
    if (!url) throw new Error('No safe ccMixter download link is available.');

    const controller = new AbortController();
    const abortExternal = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', abortExternal, { once: true });
    }
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit',
        cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('Audio download failed (' + response.status + ').');
      const finalUrl = absoluteDownload(response.url || url);
      if (!finalUrl) throw new Error('ccMixter redirected the download to an untrusted host.');
      const length = Number(response.headers && response.headers.get && response.headers.get('content-length') || 0);
      if (length > MAX_AUDIO_BYTES) throw new Error('This track is too large to import on this device.');
      const contentType = response.headers && response.headers.get ? response.headers.get('content-type') || '' : '';
      const extFromUrl = extensionOf(finalUrl, fresh.fileName || '');
      const extension = Object.prototype.hasOwnProperty.call(MIME_BY_EXT, extFromUrl)
        ? extFromUrl : extensionFromMime(contentType);
      if (!Object.prototype.hasOwnProperty.call(MIME_BY_EXT, extension)) {
        throw new Error('ccMixter did not return a supported audio format.');
      }
      if (/text\/html|application\/json/i.test(contentType)) {
        throw new Error('ccMixter returned a webpage instead of the audio file.');
      }
      const raw = await response.blob();
      if (!raw || !raw.size || raw.size > MAX_AUDIO_BYTES) throw new Error('The downloaded audio is empty or too large.');
      const blob = /^audio\//i.test(raw.type || '') ? raw : new Blob([raw], { type: MIME_BY_EXT[extension] });
      return { track: fresh, blob, name: clean(fresh.title, 100) + '.' + extension };
    } catch (error) {
      if (error && error.name === 'AbortError') throw new Error(options.signal && options.signal.aborted
        ? 'Audio import was cancelled.' : 'Audio download timed out. Please try again.');
      if (error instanceof TypeError) throw new Error('The ccMixter download could not be read by this browser. Open the track on ccMixter and import the downloaded file instead.');
      throw error;
    } finally {
      clearTimeout(timeout);
      if (options.signal) options.signal.removeEventListener('abort', abortExternal);
    }
  }

  function assetMeta(track) {
    return {
      provider: 'ccMixter',
      providerId: String(track.providerId),
      title: track.title,
      artist: track.artist,
      artistHandle: track.artistHandle || '',
      permalink: track.page,
      licence: 'CC BY',
      licenceVersion: track.licenceVersion || 3,
      licenceUrl: track.licenceUrl || (track.licenceVersion === 2.5 ? CC_BY_25 : (track.licenceVersion === 4 ? CC_BY_4 : CC_BY_3)),
      licenceFilter: 'ccMixter Query API lic=by',
      attribution: track.title + ' by ' + track.artist,
      addedAt: Date.now()
    };
  }

  /* Music added under a video ends with the video, with a soft fade. It is its own undo step,
     so one Undo gives the whole track back. */
  function fitToVideo(U, clipId) {
    const M = U.M, S = U.S;
    const found = M.findClip(S.p, clipId);
    if (!found || !U.edit) return false;
    let end = 0;
    S.p.tracks.forEach((lane) => { if (lane.kind !== 'audio') lane.clips.forEach((c) => { end = Math.max(end, c.start + c.dur); }); });
    const room = end - found.c.start;
    if (room < 2 || found.c.dur <= room + 0.5) return false;   // no video to fit, or already short enough
    U.edit(() => {
      const c = M.findClip(S.p, clipId).c;
      c.dur = room; c.fadeOut = Math.min(1.5, room / 4);
    });
    return true;
  }

  async function addToTimeline(track, options) {
    const U = root.EdUI, M = U && U.M, S = U && U.S;
    if (!U || !M || !S || !S.p || !S.eng) throw new Error('Open a Genesis Editor project first.');
    const download = await downloadTrack(track, options);
    const count = await U.importBlobs([{ blob: download.blob, name: download.name }], {
      audio: true,
      at: Math.max(0, Number(S.eng.t) || 0)
    });
    if (!count) throw new Error('The audio could not be imported into this project.');
    const found = S.sel && M.findClip(S.p, S.sel);
    const clip = found && (found.c || found.clip || null);
    const asset = clip && S.p.assets && S.p.assets[clip.assetId];
    if (!asset) throw new Error('The audio was imported, but its attribution metadata could not be attached.');
    // Only tracks that require a credit go under `ccmixter`: that field drives the credit card drawn on exported videos.
    const got = download.track;
    const needsCredit = !isLocal(got) && !(isOpen(got) && got.licenceCode !== 'by');
    const metadata = needsCredit ? Object.assign(assetMeta(got), isBig(got) ? { provider: 'Incompetech', artist: BIG_ARTIST, attribution: got.title + ' by ' + BIG_ARTIST, licenceFilter: 'CC BY 4.0' }
      : (isOpen(got) ? { provider: 'Openverse', licenceFilter: 'Openverse license=by,cc0,pdm' } : {}))
      : { provider: isOpen(got) ? 'Openverse' : 'Genesis', providerId: String(got.providerId), title: got.title, artist: got.artist,
        permalink: got.page || '', licence: isOpen(got) ? got.licence : 'CC0', licenceUrl: isOpen(got) ? got.licenceUrl : CC0, addedAt: Date.now() };
    const field = needsCredit ? 'ccmixter' : 'music';
    asset[field] = metadata;
    const engineAsset = S.eng.assets && S.eng.assets[clip.assetId];
    if (engineAsset) engineAsset[field] = metadata;
    const fitted = fitToVideo(U, clip.id);
    if (U.queueSave) U.queueSave();
    return { assetId: clip.assetId, clipId: clip.id, metadata, fitted };
  }

  function audibleClips(project) {
    if (!project || !root.EdEdit) return [];
    if (typeof root.EdEdit.audible === 'function') {
      const result = root.EdEdit.audible(project);
      return result && Array.isArray(result.clips) ? result.clips : [];
    }
    const clips = [];
    if (typeof root.EdEdit.walk === 'function') root.EdEdit.walk(project, (clip, lane) => {
      if ((!lane || !lane.hidden) && clip.type === 'audio') clips.push(clip);
    });
    return clips;
  }

  function creditsForProject(project) {
    if (!project || !project.assets) return '';
    const seen = new Set(), lines = [];
    audibleClips(project).forEach((clip) => {
      const asset = clip.assetId && project.assets[clip.assetId];
      const meta = asset && asset.ccmixter;
      if (!meta || seen.has(clip.assetId)) return;
      seen.add(clip.assetId);
      const version = Number(meta.licenceVersion) || 3;
      const versionLabel = version.toFixed(1);
      const licenceUrl = meta.licenceUrl || (version === 2.5 ? CC_BY_25 : (version === 4 ? CC_BY_4 : CC_BY_3));
      lines.push('Music: ' + meta.title + ' by ' + meta.artist);
      lines.push('Source: ' + (meta.permalink || SITE));
      lines.push('Licensed under: Creative Commons Attribution ' + versionLabel + ': ' + licenceUrl);
      lines.push('Changes: trimmed, edited or mixed as needed for this video.');
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  const api = {
    API, SITE, CC_BY_25, CC_BY_3, CC_BY_4, PAGE_SIZE, MAX_AUDIO_BYTES, GENRES, clean,
    safeSiteUrl, safeProxyAudioUrl, safeImageUrl, safeLicenceUrl, licenceText, licenceFacts, nestedRows, fromCcMixter,
    exportEligibility, queryUrl, requestUrl, searchTracks, getTrack, downloadTrack, extensionFromMime,
    assetMeta, addToTimeline, audibleClips, creditsForProject, extensionOf, time, PROXY_BASE,
    searchOnline, searchOpen, fromOpenverse, safeOpenUrl, isOpen, OPEN_API, isBig, safeBigUrl, fromBig, sparePath, BIG_BASE, LOCAL_DIR, LOCAL_MOODS, CC0, fromCatalog, filterCatalog, loadCatalog, safeLocalUrl
  };
  root.EdMusicLogic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
