/* Music discovery and rights logic for the editor Audio panel.
   Audius supplies discovery/streaming; ccMixter supplies a filtered open-licence catalogue.
   Unknown or restrictive alternative licences are never silently labelled export-safe. */
(function (root) {
  'use strict';
  const APP = 'Genesis';
  const AUDIUS = 'https://api.audius.co';
  const OML_URL = 'https://openaudiofoundation.org/open-music-license.pdf';
  const OML_INFO = 'https://docs.openaudio.org/reference/open-music-license/';
  const GENRES = ['Electronic', 'Hip-Hop/Rap', 'Pop', 'R&B/Soul', 'World', 'Ambient', 'Jazz', 'Acoustic', 'Reggae', 'Funk'];
  const free = (label, kind, url) => ({ label, free: true, kind, url: url || '' });
  const locked = (label, kind, url) => ({ label, free: false, kind: kind || 'restricted', url: url || '' });

  const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 160);
  const httpUrl = (value) => {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const u = new URL(value.trim());
      if (u.protocol === 'http:' && (u.hostname === 'ccmixter.org' || u.hostname.endsWith('.ccmixter.org'))) u.protocol = 'https:';
      return u.protocol === 'https:' ? u.href : '';
    } catch (_) { return ''; }
  };
  const fileName = (s) => clean(s, 60).replace(/[^\p{L}\p{N} ,.()-]/gu, '').trim() || 'Track';
  const mmss = (d) => (d > 0 ? Math.floor(d / 60) + ':' + String(Math.floor(d % 60)).padStart(2, '0') : '');

  /* Audius OML is the default protocol licence unless an Alternative License URI
     is supplied in the track's human-readable metadata. An explicit alternative
     licence is parsed conservatively: CC0 and CC BY are usable; NC, ND, SA and
     unknown terms are not auto-cleared for an edited video. */
  function licence(value, version, defaultOml) {
    const raw = clean(value, 600);
    if (!raw) return defaultOml
      ? free('Audius Open Music License (OML)', 'oml', OML_URL)
      : locked('Licence not verified', 'unknown');
    const t = raw.toLowerCase().replace(/[_\s]+/g, ' ').trim();
    const compact = t.replace(/[\s_-]+/g, '');
    if (/(all rights reserved|copyright protected|permission required|not licensed)/i.test(raw)) return locked('All rights reserved', 'restricted');
    if (/open music license|audius oml|\boml\b/.test(t)) return free('Audius Open Music License (OML)', 'oml', OML_URL);
    if (/\bnon ?commercial\b|\bnc\b/.test(t) || compact.includes('by-nc')) return locked(raw + ' (non-commercial)', 'noncommercial', httpUrl(raw));
    if (/\bno ?derivatives?\b|\bnd\b/.test(t) || compact.includes('by-nd')) return locked(raw + ' (no derivatives)', 'noderivatives', httpUrl(raw));
    if (/\bshare ?alike\b|\bsa\b/.test(t) || compact.includes('by-sa')) return locked(raw + ' (ShareAlike needs review)', 'sharealike', httpUrl(raw));
    if (/cc0|public domain|publicdomain|zero/.test(t)) return free('CC0 / Public Domain', 'cc0', httpUrl(raw));
    if (/creativecommons\.org\/licenses\/by\/|creative commons attribution|\bcc ?by(?:\b|[ .-])|^attribution(?:\b|[ (])|^by(?:\s|$|\.)/i.test(raw)) {
      const label = /^https?:/i.test(raw) ? 'CC BY (attribution required)' : clean(raw, 100) + (version && !/\d\.\d/.test(raw) ? ' ' + version : '');
      return free(label, 'ccby', httpUrl(raw));
    }
    return locked('Alternative licence — review before export', 'unknown', httpUrl(raw));
  }

  function licenseValue(track) {
    if (!track || typeof track !== 'object') return '';
    const metadata = track.metadata && typeof track.metadata === 'object' ? track.metadata : {};
    const raw = track.license != null ? track.license
      : track.alternativeLicense != null ? track.alternativeLicense
      : track.alternative_license != null ? track.alternative_license
      : track.alternativeLicenseUri != null ? track.alternativeLicenseUri
      : track.alternative_license_uri != null ? track.alternative_license_uri
      : metadata.license != null ? metadata.license : '';
    const url = track.alternativeLicenseUrl || track.alternative_license_url ||
      track.licenseUrl || track.license_url || track.licenseUri || track.license_uri ||
      metadata.alternativeLicenseUrl || metadata.alternative_license_url ||
      metadata.licenseUrl || metadata.license_url || metadata.licenseUri || metadata.license_uri || '';
    if (raw && typeof raw === 'object') {
      return {
        text: raw.name || raw.type || raw.label || raw.license || raw.url || raw.uri || '',
        url: raw.url || raw.uri || url
      };
    }
    if (raw || url) return { text: raw || url, url };
    return '';
  }

  function trackPage(permalink, id) {
    const p = httpUrl(permalink);
    if (p) return p;
    if (typeof permalink === 'string' && permalink.trim()) {
      try { return new URL(permalink.trim().replace(/^\/+/, ''), 'https://audius.co/').href; } catch (_) {}
    }
    return id ? 'https://audius.co/tracks/' + encodeURIComponent(id) : '';
  }

  function fromAudius(t) {
    if (!t || !t.id || !clean(t.title)) return null;
    const streamable = t.isStreamable != null ? t.isStreamable : t.is_streamable;
    if (streamable === false || String(streamable).toLowerCase() === 'false' ||
        t.isStreamGated === true || t.is_stream_gated === true) return null;
    const user = t.user || {};
    const artist = clean(user.name || user.handle || t.artist_name, 80) || 'Unknown artist';
    const art = t.artwork || {};
    const cover = httpUrl(art._480x480 || art._1000x1000 || art._150x150 || art['480x480'] || art['1000x1000'] || art['150x150'] || t.cover);
    const rawLicense = licenseValue(t);
    const rawText = rawLicense && typeof rawLicense === 'object' ? rawLicense.text : rawLicense;
    const licenceInfo = licence(rawText, t.licenseVersion || t.license_version, !rawText);
    const licenceUrl = rawLicense && typeof rawLicense === 'object' && rawLicense.url
      ? httpUrl(rawLicense.url) : licenceInfo.url;
    const page = trackPage(t.permalink || t.url, t.id);
    const stream = AUDIUS + '/v1/tracks/' + encodeURIComponent(t.id) + '/stream?app_name=' + encodeURIComponent(APP);
    const copyright = clean(t.copyrightLine || t.copyright_line || t.producerCopyrightLine || artist, 120);
    const attribution = licenceInfo.kind === 'oml'
      ? '"' + clean(t.title) + '" by ' + artist + ' · Copyright: ' + (copyright.startsWith('©') ? copyright : '© ' + copyright) +
        ' · Audius Open Music License (OML): ' + OML_URL + ' · Source: ' + page
      : '"' + clean(t.title) + '" by ' + artist + ' · ' + licenceInfo.label +
        (licenceUrl ? ' · Licence: ' + licenceUrl : '') + (page ? ' · Source: ' + page : '');
    return {
      src: 'audius', id: 'audius:' + t.id, providerId: String(t.id), title: clean(t.title), artist,
      artistPage: user.handle ? 'https://audius.co/' + encodeURIComponent(user.handle) : '',
      cover, dur: Number(t.duration) || 0, genre: clean(t.genre, 40), mood: clean(t.mood, 40),
      stream, page, licence: licenceInfo, licenceUrl: licenceUrl || (licenceInfo.kind === 'oml' ? OML_URL : ''),
      copyright, attribution, ext: 'mp3'
    };
  }

  function fromMixter(r) {
    if (!r || !Array.isArray(r.files)) return null;
    const f = r.files.find((x) => x && httpUrl(x.download_url) && /mp3/i.test(((x.file_format_info || {})['default-ext']) || x.download_url));
    if (!f) return null;
    const ps = String((f.file_format_info || {}).ps || '').split(':').map(Number);
    const dur = ps.length === 2 && ps.every(Number.isFinite) ? ps[0] * 60 + ps[1] : 0;
    const page = httpUrl(r.file_page_url);
    const raw = r.license_name || r.license_url || '';
    const licenceInfo = licence(raw, '', false);
    const licenceUrl = httpUrl(r.license_url) || licenceInfo.url;
    const title = clean(r.upload_name) || 'Untitled';
    const artist = clean(r.user_real_name || r.user_name, 80) || 'Unknown artist';
    return {
      src: 'ccmixter', id: 'ccmixter:' + (r.upload_id || f.download_url), title, artist, cover: '',
      dur, genre: '', stream: httpUrl(f.download_url), page, licence: licenceInfo, licenceUrl,
      copyright: artist,
      attribution: '"' + title + '" by ' + artist + ' · ' + licenceInfo.label +
        (licenceUrl ? ' · Licence: ' + licenceUrl : '') + (page ? ' · Source: ' + page : ''),
      ext: 'mp3'
    };
  }

  /* Round-robin merge, with strict allow-list filtering and duplicate removal. */
  function mixFree(lists) {
    const seen = new Set(), out = [];
    const q = lists.map((list) => (Array.isArray(list) ? list.filter((t) => t && t.licence && t.licence.free) : []));
    let i = 0;
    while (q.some((list) => i < list.length)) {
      q.forEach((list) => {
        const t = list[i];
        if (t && !seen.has(t.id) && !seen.has((t.title + '|' + t.artist).toLowerCase())) {
          seen.add(t.id); seen.add((t.title + '|' + t.artist).toLowerCase()); out.push(t);
        }
      });
      i++;
    }
    return out;
  }

  function credit(t) {
    if (!t) return '';
    return t.attribution || ('"' + t.title + '" by ' + t.artist + (t.page ? ' · Source: ' + t.page : '') +
      ' · ' + (t.licence && t.licence.label || 'Licence not verified'));
  }

  root.EdMusicLogic = {
    APP, AUDIUS, OML_URL, OML_INFO, GENRES, licence, licenseValue, credit,
    fileName, fromAudius, fromMixter, mixFree, mmss, httpUrl, trackPage
  };
  if (typeof module !== 'undefined') module.exports = root.EdMusicLogic;
})(typeof window !== 'undefined' ? window : globalThis);
