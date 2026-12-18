/* Audius provider logic for Genesis Editor.
   Metadata and track IDs are persisted; catalogue audio is streamed and never stored. */
(function (root) {
  'use strict';
  const APP = 'Genesis';
  const API = 'https://api.audius.co';
  const OML_URL = 'https://openaudiofoundation.org/open-music-license';
  const PAGE_SIZE = 20;
  const GENRES = [
    '', 'Afrobeats', 'Electronic', 'Hip-Hop/Rap', 'Pop', 'R&B/Soul',
    'Ambient', 'Jazz', 'Classical', 'Dance', 'Reggae', 'Rock', 'World'
  ];
  const clean = (value, max) => String(value == null ? '' : value)
    .replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 160);
  function apiKey() {
    const cfg = root.VS && root.VS.config;
    return cfg && typeof cfg.audiusApiKey === 'string' ? cfg.audiusApiKey.trim() : '';
  }
  function httpsUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try { const url = new URL(value.trim()); return url.protocol === 'https:' ? url.href : ''; }
    catch (_) { return ''; }
  }
  function trackPage(permalink, id) {
    if (typeof permalink === 'string' && permalink.trim()) {
      try {
        const url = new URL(permalink.trim(), 'https://audius.co/');
        const host = url.hostname.toLowerCase();
        if (url.protocol === 'https:' && (host === 'audius.co' || host.endsWith('.audius.co'))) return url.href;
      } catch (_) {}
    }
    return id ? 'https://audius.co/tracks/' + encodeURIComponent(id) : 'https://audius.co/';
  }
  function licenceValue(track) {
    const value = track && (track.license != null ? track.license :
      track.license_url || track.licenseUrl || (track.metadata && (track.metadata.license || track.metadata.license_uri)) || '');
    if (value && typeof value === 'object') return clean(value.uri || value.url || value.name || '', 240);
    return clean(value, 240);
  }
  function isOml(value) {
    return !!String(value || '').trim() && /open.?music.?license|openaudiofoundation\.org\/open-music-license|(^|\b)oml($|\b)/i.test(String(value));
  }
  function fromAudius(track, key) {
    if (!track || !track.id || !clean(track.title)) return null;
    const streamable = track.isStreamable != null ? track.isStreamable : track.is_streamable;
    if (streamable === false || String(streamable).toLowerCase() === 'false') return null;
    const gated = track.isStreamGated != null ? track.isStreamGated : track.is_stream_gated;
    if (gated === true || String(gated).toLowerCase() === 'true') return null;
    const warning = clean(track.parentalWarningType || track.parental_warning_type || '');
    if (/explicit|adult|mature|nsfw/i.test(warning) || track.isExplicit === true || track.is_explicit === true) return null;
    const user = track.user || {};
    const artwork = track.artwork || {};
    const cover = httpsUrl(typeof artwork === 'string' ? artwork :
      artwork._480x480 || artwork._1000x1000 || artwork._150x150 ||
      artwork['480x480'] || artwork['1000x1000'] || artwork['150x150']);
    const id = String(track.id), license = licenceValue(track);
    const rawDownloadable = track.isDownloadable != null ? track.isDownloadable
      : (track.is_downloadable != null ? track.is_downloadable : track.downloadable);
    const downloadable = rawDownloadable === true || String(rawDownloadable).toLowerCase() === 'true';
    const allowedApiKeys = Array.isArray(track.allowed_api_keys) ? track.allowed_api_keys.map(String) : [];
    const licenseAllows = isOml(license);
    const permittedKey = !allowedApiKeys.length || (!!key && allowedApiKeys.includes(key));
    return {
      provider: 'Audius', id: 'audius:' + id, providerId: id,
      title: clean(track.title, 140),
      artist: clean(user.name || user.handle || track.artist_name, 100) || 'Unknown artist',
      artistHandle: clean(user.handle, 80), artistId: String(user.id || track.artist_id || ''),
      cover, duration: Math.max(0, Number(track.duration) || 0),
      genre: clean(track.genre, 40), mood: clean(track.mood, 40),
      plays: Math.max(0, Number(track.playCount || track.play_count) || 0),
      license, downloadable, allowedApiKeys, permittedKey,
      isStreamable: true, isStreamGated: false,
      videoExportEligible: licenseAllows && permittedKey,
      rightsReason: !permittedKey ? 'This track is restricted to specific Audius API keys.' :
        !licenseAllows ? 'This track has an alternative licence that needs separate review.' :
        'Default Audius Open Music License path; attribution is required.',
      copyrightLine: clean(track.copyright_line || '', 240),
      producerCopyrightLine: clean(track.producer_copyright_line || '', 240),
      page: trackPage(track.permalink || track.url, id),
      streamUrl: streamUrl(id, key)
    };
  }
  function exportEligibility(track) {
    if (!track || !track.providerId) return { allowed: false, reason: 'Audius track metadata is incomplete.' };
    if (track.isStreamable === false || track.isStreamGated === true) return { allowed: false, reason: 'This track is not publicly streamable.' };
    if (track.permittedKey === false) return { allowed: false, reason: 'This track is restricted to specific Audius API keys.' };
    if (!track.license) return { allowed: false, reason: 'Audius did not provide explicit licence metadata. Preview is available; video-sync/export is not cleared.' };
    if (!isOml(track.license)) return { allowed: false, reason: 'Alternative licence requires separate rights review: ' + track.license };
    return { allowed: true, reason: 'Default Audius Open Music License; preserve attribution.' };
  }
  function streamUrl(id, key) {
    const u = new URL('/v1/tracks/' + encodeURIComponent(id) + '/stream', API);
    const k = key == null ? apiKey() : key;
    if (k) u.searchParams.set('api_key', k);
    return u.href;
  }
  function unwrap(payload) {
    if (payload && Object.prototype.hasOwnProperty.call(payload, 'data')) return payload.data;
    return payload;
  }
  function listOf(data) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.data)) return data.data;
    if (data && Array.isArray(data.items)) return data.items;
    if (data && Array.isArray(data.tracks)) return data.tracks;
    return [];
  }
  async function request(path, params, options) {
    options = options || {};
    const u = new URL(path, API);
    const all = Object.assign({ app_name: APP }, params || {});
    Object.keys(all).forEach((k) => {
      const v = all[k];
      if (v == null || v === '') return;
      (Array.isArray(v) ? v : [v]).forEach((item) => u.searchParams.append(k, String(item)));
    });
    const headers = { Accept: 'application/json' }, key = apiKey();
    if (key) headers['x-api-key'] = key;
    const response = await fetch(u.href, { method: 'GET', headers, signal: options.signal, cache: 'no-store' });
    if (!response.ok) {
      let message = '';
      try { const body = await response.json(); message = body.message || body.error || ''; } catch (_) {}
      if (response.status === 429) throw new Error('Audius is busy. Try again shortly.');
      throw new Error('Audius returned an error (' + response.status + ')' + (message ? ': ' + message : ''));
    }
    return unwrap(await response.json());
  }
  async function getTrack(id, options) {
    const data = await request('/v1/tracks/' + encodeURIComponent(id), {}, options);
    return fromAudius(Array.isArray(data) ? data[0] : data && data.track ? data.track : data, apiKey());
  }
  async function searchTracks(query, genre, offset, options) {
    if (typeof genre === 'number') { options = offset; offset = genre; genre = ''; }
    const path = query ? '/v1/tracks/search' : '/v1/tracks/trending';
    const params = { limit: PAGE_SIZE, offset: offset || 0 };
    if (query) { params.query = query; params.sort_method = 'relevant'; }
    else params.time = 'week';
    if (genre) params.genre = genre;
    return listOf(await request(path, params, options)).map((t) => fromAudius(t, apiKey())).filter(Boolean);
  }
  function artworkOf(item) {
    const a = item && (item.artwork || item.cover_art || item.profile_picture || item.cover_photo);
    if (typeof a === 'string') return httpsUrl(a);
    return httpsUrl(a && (a._480x480 || a._1000x1000 || a._150x150 || a['480x480'] || a['1000x1000'] || a['480x'] || a['2000x']));
  }
  function fromPlaylist(item) {
    if (!item || !item.id) return null;
    return { providerId: String(item.id), title: clean(item.playlist_name || item.name || item.title, 120) || 'Untitled playlist',
      description: clean(item.description, 400), cover: artworkOf(item),
      artist: clean(item.user && (item.user.name || item.user.handle), 100),
      trackCount: Math.max(0, Number(item.track_count) || 0), page: trackPage(item.permalink, item.id) };
  }
  function fromArtist(item) {
    if (!item || !item.id) return null;
    return { providerId: String(item.id), title: clean(item.name || item.handle, 120) || 'Audius artist',
      handle: clean(item.handle, 80), bio: clean(item.bio, 500), cover: artworkOf(item),
      verified: !!item.is_verified, trackCount: Math.max(0, Number(item.track_count) || 0),
      page: item.handle ? 'https://audius.co/' + encodeURIComponent(item.handle) : 'https://audius.co/' };
  }
  async function searchPlaylists(query, offset, options) {
    const path = query ? '/v1/playlists/search' : '/v1/playlists/trending';
    const params = { limit: PAGE_SIZE, offset: offset || 0 };
    if (query) params.query = query; else params.time = 'week';
    return listOf(await request(path, params, options)).map(fromPlaylist).filter(Boolean);
  }
  async function getPlaylistTracks(id, options) {
    return listOf(await request('/v1/playlists/' + encodeURIComponent(id) + '/tracks',
      { limit: options && options.limit || 50, offset: options && options.offset || 0 }, options))
      .map((t) => fromAudius(t, apiKey())).filter(Boolean);
  }
  async function searchArtists(query, offset, options) {
    return listOf(await request('/v1/users/search', {
      query: query || undefined, limit: PAGE_SIZE, offset: offset || 0,
      sort_method: options && options.sortMethod || 'popular'
    }, options)).map(fromArtist).filter(Boolean);
  }
  async function getArtistTracks(id, options) {
    return listOf(await request('/v1/users/' + encodeURIComponent(id) + '/tracks', {
      limit: options && options.limit || PAGE_SIZE, offset: options && options.offset || 0,
      sort_method: 'plays', sort_direction: 'desc', filter_tracks: 'public'
    }, options)).map((t) => fromAudius(t, apiKey())).filter(Boolean);
  }
  function waveformValues(data) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== 'object') return [];
    for (const key of ['peaks', 'waveform', 'samples', 'amplitude', 'envelope', 'values', 'left', 'data']) {
      const v = data[key];
      if (Array.isArray(v)) return v;
      if (v && typeof v === 'object') { const nested = waveformValues(v); if (nested.length) return nested; }
    }
    return [];
  }
  function normaliseWaveform(data, duration) {
    const source = waveformValues(data);
    if (!source.length) return null;
    const values = source.map((v) => {
      if (Array.isArray(v)) return Math.max.apply(null, v.map((n) => Math.abs(Number(n) || 0)));
      if (v && typeof v === 'object') return Math.max(Math.abs(Number(v.peak) || 0),
        Math.abs(Number(v.value) || 0), Math.abs(Number(v.left) || 0), Math.abs(Number(v.right) || 0));
      return Math.abs(Number(v) || 0);
    }).filter(Number.isFinite);
    if (!values.length) return null;
    const max = Math.max.apply(null, values);
    const target = Math.max(1, Math.min(12000, Math.ceil((Number(duration) || values.length / 20) * 20)));
    const out = new Float32Array(target);
    if (!(max > 0)) return out;
    let outMax = 0;
    for (let i = 0; i < target; i++) {
      const at = target === 1 ? 0 : i * (values.length - 1) / (target - 1);
      const lo = Math.floor(at), hi = Math.min(values.length - 1, lo + 1), f = at - lo;
      out[i] = Math.max(0, Math.min(1, ((values[lo] * (1 - f) + values[hi] * f) / max)));
      outMax = Math.max(outMax, out[i]);
    }
    if (outMax > 0 && outMax < 1) for (let i = 0; i < out.length; i++) out[i] = Math.min(1, out[i] / outMax);
    return out;
  }
  async function getWaveform(id, duration, options) {
    return normaliseWaveform(await request('/v1/tracks/' + encodeURIComponent(id) + '/waveform', {}, options), duration);
  }
  function time(seconds) {
    const n = Math.max(0, Math.floor(Number(seconds) || 0));
    return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  }
  function assetMeta(track) {
    return {
      provider: 'Audius', providerId: track.providerId, title: track.title, artist: track.artist,
      artistId: track.artistId || '', permalink: track.page, cover: track.cover || '',
      genre: track.genre || '', mood: track.mood || '', license: track.license || '',
      copyrightLine: track.copyrightLine || '', producerCopyrightLine: track.producerCopyrightLine || '',
      addedAt: Date.now(), rightsBasis: 'Audius Open Music License'
    };
  }
  async function addToTimeline(track) {
    const U = root.EdUI, M = U && U.M, S = U && U.S;
    if (!U || !M || !S || !S.p || !S.eng) throw new Error('Open a Genesis Editor project first.');
    const rights = exportEligibility(track);
    if (!rights.allowed) throw new Error(rights.reason);
    const fresh = await getTrack(track.providerId);
    if (!fresh) throw new Error('Audius no longer returns this track.');
    const checked = exportEligibility(fresh);
    if (!checked.allowed) throw new Error(checked.reason);
    const url = streamUrl(fresh.providerId);
    const id = M.uid('audius_'), at = Math.max(0, Number(S.eng.t) || 0);
    const asset = { id, kind: 'audio', name: fresh.title, dur: Math.max(0.1, fresh.duration || 3), audius: assetMeta(fresh) };
    let clip;
    U.edit(() => {
      S.p.assets[id] = asset;
      S.eng.addAsset(id, { url, kind: 'audio', dur: asset.dur, audius: asset.audius });
      clip = M.baseClip({ type: 'audio', assetId: id, start: at, dur: asset.dur, in: 0, vol: 0.85, fadeIn: 0, fadeOut: 0, audiusTrackId: fresh.providerId });
      M.addClip(S.p, clip);
      S.sel = clip.id; S.tool = 'audio';
    });
    return id;
  }
  function audibleAudiusClips(project) {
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
  async function prepareProjectStreams(engine) {
    if (!engine || !engine.p || !engine.p.assets || !root.EdEdit) return [];
    const ids = new Set(), clipIds = new Set();
    audibleAudiusClips(engine.p).forEach((clip) => {
      const asset = clip.assetId && engine.p.assets[clip.assetId];
      if (clip.type === 'audio' && asset && asset.audius && asset.audius.providerId) {
        ids.add(clip.assetId); clipIds.add(clip.id);
      }
    });
    for (const id of ids) {
      const asset = engine.p.assets[id], meta = asset.audius;
      const latest = await getTrack(meta.providerId);
      if (!latest) throw new Error('Audius no longer returns “' + (meta.title || 'this track') + '”.');
      const rights = exportEligibility(latest);
      if (!rights.allowed) throw new Error('Audius export blocked: ' + rights.reason);
      const url = streamUrl(meta.providerId);
      const engineAsset = engine.assets[id] || { kind: 'audio', dur: asset.dur || latest.duration || 3 };
      engineAsset.url = url; engineAsset.audius = meta; engineAsset.kind = 'audio';
      engine.assets[id] = engineAsset;
      if (engine.pool && engine._drop) engine.pool.forEach((entry, clipId) => {
        if (clipIds.has(clipId) && entry) {
          const clip = audibleAudiusClips(engine.p).find((item) => item.id === clipId);
          if (clip && clip.assetId === id) engine._drop(clipId, entry);
        }
      });
    }
    return Array.from(ids);
  }
  async function probeAudioStream(url, timeoutMs) {
    const safe = httpsUrl(url);
    if (!safe) throw new Error('Audius returned an invalid audio stream URL.');
    const doc = root.document;
    if (!doc || typeof doc.createElement !== 'function') throw new Error('Audio stream validation is unavailable in this browser.');
    return new Promise((resolve, reject) => {
      const el = doc.createElement('audio');
      let settled = false, timer = 0;
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        el.removeEventListener('canplay', ready);
        el.removeEventListener('error', failed);
        try { el.pause(); el.removeAttribute('src'); el.load(); } catch (_) {}
      };
      const finish = (error) => {
        if (settled) return;
        settled = true; cleanup();
        if (error) reject(error); else resolve(true);
      };
      const ready = () => finish(null);
      const failed = () => finish(new Error('Audius stream failed its CORS/media readiness check.'));
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      el.muted = true;
      el.addEventListener('canplay', ready);
      el.addEventListener('error', failed);
      timer = setTimeout(() => finish(new Error('Timed out validating the Audius stream before export.')), Math.max(1000, timeoutMs || 12000));
      el.src = safe;
      try { el.load(); } catch (_) { finish(new Error('The browser could not load the Audius stream.')); }
    });
  }
  async function probeProjectStreams(engine, timeoutMs) {
    if (!engine || !engine.p || !engine.p.assets) return [];
    const ids = new Set();
    audibleAudiusClips(engine.p).forEach((clip) => {
      const asset = clip.assetId && engine.p.assets[clip.assetId];
      if (clip.type === 'audio' && asset && asset.audius && asset.audius.providerId) ids.add(clip.assetId);
    });
    for (const id of ids) {
      const asset = engine.assets && engine.assets[id];
      if (!asset || !asset.url) throw new Error('Audius stream URL is unavailable for ' + (engine.p.assets[id].name || 'a selected track') + '.');
      await probeAudioStream(asset.url, timeoutMs);
    }
    return Array.from(ids);
  }

  function creditsForProject(project) {
    if (!project || !project.assets) return '';
    const ids = new Set();
    audibleAudiusClips(project).forEach((clip) => {
      if (clip.type === 'audio' && clip.assetId && project.assets[clip.assetId] && project.assets[clip.assetId].audius) ids.add(clip.assetId);
    });
    const lines = [];
    ids.forEach((id) => {
      const meta = project.assets[id].audius;
      lines.push(meta.title + ' — ' + (meta.artist || 'Unknown artist'));
      if (meta.copyrightLine) lines.push('Copyright: ' + meta.copyrightLine);
      if (meta.producerCopyrightLine) lines.push('Producer: ' + meta.producerCopyrightLine);
      lines.push('Source: ' + (meta.permalink || 'Audius'));
      lines.push('Licensed under the Audius Open Music License: ' + OML_URL);
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  const providers = Object.create(null);
  function registerProvider(id, provider) {
    if (!id || !provider || typeof provider.searchTracks !== 'function' ||
        typeof provider.streamUrl !== 'function' || typeof provider.exportEligibility !== 'function') {
      throw new Error('Music providers must expose search, stream and export-eligibility methods.');
    }
    providers[id] = provider;
    return provider;
  }
  const audiusProvider = registerProvider('audius', {
    id: 'audius', name: 'Audius', searchTracks, getTrack, streamUrl, exportEligibility,
    searchPlaylists, getPlaylistTracks, searchArtists, getArtistTracks, getWaveform
  });
  const api = {
    APP, API, OML_URL, PAGE_SIZE, GENRES, clean, apiKey, httpsUrl, trackPage,
    licenceValue, isOml, fromAudius, exportEligibility, streamUrl, request, unwrap, listOf,
    getTrack, searchTracks, searchPlaylists, getPlaylistTracks, searchArtists, getArtistTracks,
    waveformValues, normaliseWaveform, getWaveform, time, assetMeta, addToTimeline,
    providers, audiusProvider, registerProvider, prepareProjectStreams, probeAudioStream, probeProjectStreams, creditsForProject
  };
  root.EdMusicProviders = providers;
  root.EdMusicLogic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
