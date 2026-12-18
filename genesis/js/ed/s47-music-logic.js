/* Audius-only music discovery helpers for the Genesis Editor Audio panel.
   This module normalizes public API metadata only. It never downloads or stores tracks. */
(function (root) {
  'use strict';
  const APP = 'Genesis';
  const API = 'https://api.audius.co';
  const PAGE_SIZE = 20;
  const GENRES = [
    '', 'Afrobeats', 'Electronic', 'Hip-Hop/Rap', 'Pop', 'R&B/Soul',
    'Ambient', 'Jazz', 'Classical', 'Dance', 'Reggae', 'Rock', 'World'
  ];

  const clean = (value, max) => String(value == null ? '' : value)
    .replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 160);

  function httpsUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value.trim());
      return url.protocol === 'https:' ? url.href : '';
    } catch (_) { return ''; }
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

  function fromAudius(track, apiKey) {
    if (!track || !track.id || !clean(track.title)) return null;

    const streamable = track.isStreamable != null ? track.isStreamable : track.is_streamable;
    if (streamable === false || String(streamable).toLowerCase() === 'false') return null;
    const gated = track.isStreamGated != null ? track.isStreamGated : track.is_stream_gated;
    if (gated === true || String(gated).toLowerCase() === 'true') return null;
    const warning = clean(track.parentalWarningType || track.parental_warning_type || '');
    if (/explicit|adult|mature|nsfw/i.test(warning) || track.isExplicit === true || track.is_explicit === true) return null;

    const user = track.user || {};
    const artwork = track.artwork || {};
    const cover = httpsUrl(
      artwork._480x480 || artwork._1000x1000 || artwork._150x150 ||
      artwork['480x480'] || artwork['1000x1000'] || artwork['150x150']
    );
    const id = String(track.id);
    const rawLicense = track.license != null ? track.license : (track.license_url || track.licenseUrl || '');
    const license = clean(rawLicense, 240);
    const rawDownloadable = track.isDownloadable != null ? track.isDownloadable
      : (track.is_downloadable != null ? track.is_downloadable : track.downloadable);
    const downloadable = rawDownloadable === true || String(rawDownloadable).toLowerCase() === 'true';
    const streamParams = new URLSearchParams();
    if (apiKey) streamParams.set('api_key', apiKey);
    const suffix = streamParams.toString();
    return {
      provider: 'Audius',
      id: 'audius:' + id,
      providerId: id,
      title: clean(track.title, 140),
      artist: clean(user.name || user.handle || track.artist_name, 100) || 'Unknown artist',
      artistHandle: clean(user.handle, 80),
      cover,
      duration: Math.max(0, Number(track.duration) || 0),
      genre: clean(track.genre, 40),
      mood: clean(track.mood, 40),
      plays: Math.max(0, Number(track.playCount || track.play_count) || 0),
      license,
      downloadable,
      /* Streamability and download availability are not proof of video-sync/export rights. */
      videoExportEligible: false,
      page: trackPage(track.permalink || track.url, id),
      streamUrl: API + '/v1/tracks/' + encodeURIComponent(id) + '/stream' + (suffix ? '?' + suffix : '')
    };
  }

  const time = (seconds) => {
    const n = Math.max(0, Math.floor(Number(seconds) || 0));
    return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  };

  root.EdMusicLogic = { APP, API, PAGE_SIZE, GENRES, clean, httpsUrl, trackPage, fromAudius, time };
  if (typeof module !== 'undefined') module.exports = root.EdMusicLogic;
})(typeof window !== 'undefined' ? window : globalThis);
