/* Genesis Editor Pro — Audius catalogue provider.
   Read-only discovery and streaming. Track bytes are never written to Genesis storage.
   The editor owns playback, timeline clips, projects and export; this module supplies
   catalogue metadata and short-lived stream URLs. */
(function (root) {
  'use strict';

  const API = 'https://api.audius.co/v1';
  const OML_URL = 'https://openaudiofoundation.org/open-music-license';
  const API_KEY = root.GENESIS_AUDIUS_API_KEY ||
    (root.GENESIS_CONFIG && root.GENESIS_CONFIG.AUDIUS_API_KEY) || '';

  function appendParams(url, params) {
    Object.keys(params || {}).forEach((key) => {
      const value = params[key];
      if (value === undefined || value === null || value === '') return;
      (Array.isArray(value) ? value : [value]).forEach((v) => {
        if (v !== undefined && v !== null && v !== '') url.searchParams.append(key, String(v));
      });
    });
    return url;
  }

  function unwrap(json) {
    if (json && Object.prototype.hasOwnProperty.call(json, 'data')) return json.data;
    return json;
  }
  function listOf(data) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.data)) return data.data;
    if (data && Array.isArray(data.tracks)) return data.tracks;
    if (data && Array.isArray(data.items)) return data.items;
    return [];
  }
  async function request(path, params, options) {
    options = options || {};
    const url = appendParams(new URL(API + path), Object.assign({ app_name: 'Genesis' }, params || {}));
    const headers = {};
    if (API_KEY) headers['x-api-key'] = API_KEY;
    const response = await fetch(url.toString(), {
      method: 'GET', headers, mode: 'cors', credentials: 'omit',
      signal: options.signal
    });
    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        detail = body && (body.message || body.error) || '';
      } catch (_) { /* response may not contain JSON */ }
      throw new Error('Audius request failed (' + response.status + ')' + (detail ? ': ' + detail : ''));
    }
    return unwrap(await response.json());
  }

  function licenseValue(track) {
    const value = track && (track.license !== undefined ? track.license :
      track.metadata && (track.metadata.license || track.metadata.license_uri));
    if (value && typeof value === 'object') return String(value.uri || value.url || value.name || '');
    return value == null ? '' : String(value).trim();
  }
  function isOml(value) {
    return !value || /open.?music.?license|openaudiofoundation\.org\/open-music-license|(^|\b)oml($|\b)/i.test(value);
  }
  /* This check is for embedding music in a video export, not merely previewing it. */
  function eligibility(track) {
    if (!track || !track.id) return { allowed: false, reason: 'Audius did not return a valid track.' };
    if (track.is_delete === true || track.is_available === false || track.is_streamable === false) {
      return { allowed: false, reason: 'This track is not currently available for streaming.' };
    }
    if (Array.isArray(track.allowed_api_keys) && track.allowed_api_keys.length &&
        (!API_KEY || !track.allowed_api_keys.includes(API_KEY))) {
      return { allowed: false, reason: 'This track is restricted to specific Audius API keys.' };
    }
    if (track.is_stream_gated === true) {
      return { allowed: false, reason: 'This track has streaming access restrictions.' };
    }
    const license = licenseValue(track);
    if (!isOml(license)) {
      return { allowed: false, reason: 'Alternative licence requires a separate rights check: ' + license };
    }
    return { allowed: true, reason: 'Eligible under the default Audius Open Music License; attribution is required.' };
  }
  function canPreview(track) {
    if (!track || !track.id) return { allowed: false, reason: 'Track information is incomplete.' };
    if (track.is_delete === true || track.is_available === false || track.is_streamable === false || track.is_stream_gated === true) {
      return { allowed: false, reason: 'This track is not available for public preview.' };
    }
    return { allowed: true, reason: 'Preview available through Audius streaming.' };
  }
  function artistOf(track) {
    if (track && Array.isArray(track.artists) && track.artists.length) {
      return track.artists.map((artist) => artist && (artist.name || artist.artist_name)).filter(Boolean).join(', ');
    }
    return track && track.user && (track.user.name || track.user.handle) ||
      track && (track.artist || track.artist_name) || 'Unknown artist';
  }
  function artistIdOf(track) {
    return track && track.user && track.user.id || track && track.artist_id || '';
  }
  function artworkOf(item) {
    const artwork = item && (item.artwork || item.cover_art || item.profile_picture);
    if (typeof artwork === 'string') return artwork;
    if (artwork && typeof artwork === 'object') {
      return artwork['1000x1000'] || artwork['480x480'] || artwork['150x150'] ||
        artwork['crop_480_480'] || artwork['crop_256_256'] || '';
    }
    return '';
  }
  function permalinkOf(track) {
    if (track && track.permalink) {
      return /^https?:\/\//i.test(track.permalink) ? track.permalink :
        'https://audius.co' + (track.permalink[0] === '/' ? '' : '/') + track.permalink;
    }
    return track && track.id ? 'https://audius.co/tracks/' + encodeURIComponent(track.id) : 'https://audius.co';
  }
  function normaliseTrack(track) {
    if (!track || !track.id) return null;
    return {
      id: String(track.id),
      title: track.title || 'Untitled track',
      duration: Math.max(0, Number(track.duration) || 0),
      user: track.user || null,
      artist: artistOf(track),
      artistId: artistIdOf(track),
      artwork: artworkOf(track),
      permalink: permalinkOf(track),
      genre: track.genre || '',
      mood: track.mood || '',
      tags: track.tags || '',
      playCount: Number(track.play_count) || 0,
      favoriteCount: Number(track.favorite_count) || 0,
      releaseDate: track.release_date || track.create_date || '',
      isStreamable: track.is_streamable !== false,
      isStreamGated: track.is_stream_gated === true,
      license: licenseValue(track),
      raw: track
    };
  }
  function normalisePlaylist(item) {
    if (!item || !item.id) return null;
    return {
      id: String(item.id), title: item.playlist_name || item.title || 'Untitled playlist',
      description: item.description || '', artwork: artworkOf(item),
      user: item.user || null, trackCount: Number(item.track_count) || 0,
      permalink: item.permalink || '', raw: item
    };
  }
  function normaliseArtist(item) {
    if (!item || !item.id) return null;
    return {
      id: String(item.id), name: item.name || item.handle || 'Unknown artist',
      handle: item.handle || '', bio: item.bio || '', artwork: artworkOf(item),
      cover: item.cover_photo && (typeof item.cover_photo === 'string' ? item.cover_photo :
        item.cover_photo['480x'] || item.cover_photo['2000x']) || '',
      verified: !!item.is_verified, trackCount: Number(item.track_count) || 0,
      permalink: item.handle ? 'https://audius.co/' + item.handle : 'https://audius.co',
      raw: item
    };
  }

  async function searchTracks(query, offset, filters) {
    if (offset && typeof offset === 'object') { filters = offset; offset = filters.offset || 0; }
    filters = filters || {};
    const data = await request('/tracks/search', {
      query: query || undefined, limit: filters.limit || 18, offset: offset || 0,
      sort_method: filters.sortMethod || 'relevant',
      genre: filters.genre || undefined, mood: filters.mood || undefined,
      only_downloadable: filters.onlyDownloadable || undefined
    }, filters);
    return listOf(data).map(normaliseTrack).filter(Boolean);
  }
  async function trendingTracks(options) {
    options = options || {};
    const data = await request('/tracks/trending', {
      limit: options.limit || 18, offset: options.offset || 0,
      genre: options.genre || undefined, time: options.time || undefined
    }, options);
    return listOf(data).map(normaliseTrack).filter(Boolean);
  }
  async function searchPlaylists(query, offset, options) {
    options = options || {};
    const data = await request('/playlists/search', {
      query: query || undefined, limit: options.limit || 18, offset: offset || 0
    }, options);
    return listOf(data).map(normalisePlaylist).filter(Boolean);
  }
  async function trendingPlaylists(options) {
    options = options || {};
    const data = await request('/playlists/trending', {
      limit: options.limit || 12, offset: options.offset || 0, time: options.time || 'week'
    }, options);
    return listOf(data).map(normalisePlaylist).filter(Boolean);
  }
  async function getPlaylist(id, options) {
    const data = await request('/playlists/' + encodeURIComponent(id), {}, options);
    const item = Array.isArray(data) ? data[0] : data && data.playlist ? data.playlist : data;
    return normalisePlaylist(item);
  }
  async function getPlaylistTracks(id, options) {
    const data = await request('/playlists/' + encodeURIComponent(id) + '/tracks', {
      limit: options && options.limit || 100, offset: options && options.offset || 0
    }, options);
    return listOf(data).map(normaliseTrack).filter(Boolean);
  }
  async function searchArtists(query, offset, options) {
    options = options || {};
    const data = await request('/users/search', {
      query: query || undefined, limit: options.limit || 18, offset: offset || 0,
      sort_method: options.sortMethod || 'relevant', is_verified: options.verified ? 'true' : undefined
    }, options);
    return listOf(data).map(normaliseArtist).filter(Boolean);
  }
  async function getArtist(id, options) {
    const data = await request('/users/' + encodeURIComponent(id), {}, options);
    const item = Array.isArray(data) ? data[0] : data;
    return normaliseArtist(item);
  }
  async function getArtistTracks(id, options) {
    options = options || {};
    const data = await request('/users/' + encodeURIComponent(id) + '/tracks', {
      limit: options.limit || 30, offset: options.offset || 0,
      filter_tracks: 'public', sort_method: options.sortMethod || 'plays',
      sort_direction: 'desc'
    }, options);
    return listOf(data).map(normaliseTrack).filter(Boolean);
  }
  async function getTrack(id, options) {
    const data = await request('/tracks/' + encodeURIComponent(id), {}, options);
    const item = Array.isArray(data) ? data[0] : data && data.track ? data.track : data;
    return normaliseTrack(item);
  }

  function waveformValues(data) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== 'object') return [];
    const keys = ['peaks', 'waveform', 'samples', 'amplitude', 'envelope', 'values', 'left', 'data'];
    for (const key of keys) {
      const found = data[key];
      if (Array.isArray(found)) return found;
      if (found && typeof found === 'object') {
        const nested = waveformValues(found);
        if (nested.length) return nested;
      }
    }
    return [];
  }
  function normaliseWaveform(data, duration) {
    const source = waveformValues(data);
    if (!source.length) return null;
    const peaks = source.map((item) => {
      if (Array.isArray(item)) return Math.max.apply(null, item.map((v) => Math.abs(Number(v) || 0)));
      if (item && typeof item === 'object') return Math.max(
        Math.abs(Number(item.peak) || 0), Math.abs(Number(item.value) || 0),
        Math.abs(Number(item.left) || 0), Math.abs(Number(item.right) || 0)
      );
      return Math.abs(Number(item) || 0);
    }).filter((v) => Number.isFinite(v));
    if (!peaks.length) return null;
    const peakMax = Math.max.apply(null, peaks);
    if (!(peakMax > 0)) return new Float32Array(peaks.length);
    const target = Math.max(1, Math.min(12000, Math.ceil((Number(duration) || (peaks.length / 20)) * 20)));
    const out = new Float32Array(target);
    let outputMax = 0;
    for (let i = 0; i < target; i++) {
      const position = target === 1 ? 0 : i * (peaks.length - 1) / (target - 1);
      const lo = Math.floor(position), hi = Math.min(peaks.length - 1, lo + 1), mix = position - lo;
      out[i] = Math.max(0, Math.min(1, (peaks[lo] * (1 - mix) + peaks[hi] * mix) / peakMax));
      if (out[i] > outputMax) outputMax = out[i];
    }
    /* Resampling can interpolate just beside a sharp source peak. Restore the
       envelope's full-scale peak after interpolation so the timeline waveform
       doesn't become artificially quieter than its source metadata. */
    if (outputMax > 0 && outputMax < 1) {
      for (let i = 0; i < out.length; i++) out[i] = Math.min(1, out[i] / outputMax);
    }
    return out;
  }
  async function getWaveform(trackId, duration, options) {
    if (duration && typeof duration === 'object') { options = duration; duration = 0; }
    const data = await request('/tracks/' + encodeURIComponent(trackId) + '/waveform', {}, options);
    return normaliseWaveform(data, duration);
  }
  async function getStreamUrl(trackId, options) {
    options = options || {};
    const data = await request('/tracks/' + encodeURIComponent(trackId) + '/stream', {
      no_redirect: true, preview: options.preview ? true : undefined
    }, options);
    const value = typeof data === 'string' ? data :
      data && (data.url || data.stream_url || data.stream) ||
      data && data.data && (data.data.url || data.data);
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) {
      throw new Error('Audius did not return a usable stream URL for this track.');
    }
    return value;
  }

  function trackAsset(track) {
    const normal = track && track.raw ? track : normaliseTrack(track);
    if (!normal) throw new Error('Track metadata is incomplete.');
    const raw = normal.raw || track || {};
    const copyrightLine = raw.copyright_line ||
      (typeof raw.rights_controller === 'string' ? raw.rights_controller :
        raw.rights_controller && (raw.rights_controller.name || raw.rights_controller.display_name)) || '';
    return {
      id: normal.id, kind: 'audio', name: normal.title, dur: Math.max(0.1, normal.duration || 0.1),
      audius: {
        provider: 'audius', trackId: normal.id, title: normal.title, artist: normal.artist,
        artistId: normal.artistId, permalink: normal.permalink, artwork: normal.artwork,
        genre: normal.genre, mood: normal.mood, license: normal.license || 'Audius Open Music License (default)',
        copyrightLine, producerCopyrightLine: raw.producer_copyright_line || '',
        rightsBasis: 'Audius Open Music License, Section 1.2', addedAt: Date.now()
      }
    };
  }
  function creditsForProject(project) {
    if (!project || !project.tracks || !project.assets) return '';
    const ids = new Set();
    project.tracks.forEach((track) => (track.clips || []).forEach((clip) => {
      if (clip.type === 'audio' && clip.assetId) ids.add(clip.assetId);
    }));
    const lines = [];
    ids.forEach((id) => {
      const asset = project.assets[id], meta = asset && asset.audius;
      if (!meta) return;
      lines.push(meta.title + ' — ' + (meta.artist || 'Unknown artist'));
      lines.push('Copyright: ' + (meta.copyrightLine || meta.producerCopyrightLine || 'Not supplied in Audius track metadata'));
      lines.push('Source: ' + (meta.permalink || 'Audius'));
      lines.push('Licensed under the Audius Open Music License: ' + OML_URL);
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  let preview = null, previewId = null;
  async function stopPreview() {
    if (preview) {
      const old = preview;
      preview = null; previewId = null;
      try { old.pause(); old.removeAttribute('src'); old.load(); } catch (_) { /* ignore */ }
    }
  }
  async function togglePreview(track, button) {
    const normal = track && track.raw ? track : normaliseTrack(track);
    const check = canPreview(normal && normal.raw || track);
    if (!normal || !check.allowed) throw new Error(check.reason);
    if (preview && previewId === normal.id && !preview.paused) {
      await stopPreview();
      if (button) button.textContent = 'Preview';
      return false;
    }
    await stopPreview();
    if (button) button.disabled = true;
    try {
      const url = await getStreamUrl(normal.id, { preview: true });
      const audio = new Audio();
      audio.crossOrigin = 'anonymous'; audio.preload = 'none'; audio.src = url;
      preview = audio; previewId = normal.id;
      audio.addEventListener('ended', () => { if (preview === audio) stopPreview(); if (button) button.textContent = 'Preview'; });
      await audio.play();
      if (button) button.textContent = 'Stop preview';
      return true;
    } catch (error) {
      await stopPreview();
      throw error;
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function addToTimeline(track, options) {
    options = options || {};
    const normal = track && track.raw ? track : normaliseTrack(track);
    const check = eligibility(normal && normal.raw || track);
    if (!normal || !check.allowed) throw new Error(check.reason);
    const U = root.EdUI, M = U && U.M, S = U && U.S;
    if (!U || !M || !S || !S.p || !S.eng) throw new Error('Open an Editor project before adding music.');
    const url = await getStreamUrl(normal.id, { preview: false });
    const id = M.uid('audius');
    const asset = trackAsset(normal); asset.id = id;
    const at = options.at == null ? Math.max(0, Number(S.eng.t) || 0) : Math.max(0, Number(options.at) || 0);
    U.edit(() => {
      S.p.assets[id] = asset;
      S.eng.addAsset(id, { url, kind: 'audio', dur: asset.dur, audius: asset.audius });
      const clip = M.baseClip({
        type: 'audio', assetId: id, start: at, dur: asset.dur,
        in: 0, vol: options.volume == null ? 0.85 : options.volume,
        fadeIn: 0, fadeOut: 0, audiusTrackId: normal.id
      });
      M.addClip(S.p, clip);
      S.sel = clip.id;
      S.tool = 'audio';
    });
    await stopPreview();
    U.toast('Added “' + normal.title + '” to the audio timeline');
    return id;
  }

  root.EdAudius = {
    id: 'audius', name: 'Audius', apiBase: API, omlUrl: OML_URL,
    request, unwrap, listOf, normaliseTrack, normalisePlaylist, normaliseArtist,
    searchTracks, trendingTracks, searchPlaylists, trendingPlaylists,
    getPlaylist, getPlaylistTracks, searchArtists, getArtist, getArtistTracks, getTrack,
    getStreamUrl, getWaveform, normaliseWaveform, licenseValue, isOml, eligibility, canPreview, artistOf, artistIdOf,
    artworkOf, permalinkOf, trackAsset, addToTimeline, creditsForProject,
    togglePreview, stopPreview
  };
  if (typeof module !== 'undefined') module.exports = root.EdAudius;
})(typeof window !== 'undefined' ? window : globalThis);
