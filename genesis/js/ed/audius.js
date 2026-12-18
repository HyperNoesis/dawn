/* Genesis Editor Pro — Audius integration.
   Uses Audius' public read API and streaming endpoint. Stream audio is never saved
   as an asset: it is resolved again when a project opens and decoded transiently
   by the existing offline export mixer. */
(function (root) {
  'use strict';

  const API = 'https://api.audius.co/v1';
  const OML_URL = 'https://openaudiofoundation.org/open-music-license';
  const API_KEY = root.GENESIS_AUDIUS_API_KEY || root.GENESIS_CONFIG && root.GENESIS_CONFIG.AUDIUS_API_KEY || '';
  let preview = null, previewId = null;

  async function request(path, params) {
    const url = new URL(API + path);
    Object.keys(params || {}).forEach((k) => {
      const v = params[k];
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    });
    const headers = {};
    if (API_KEY) headers['x-api-key'] = API_KEY;
    const res = await fetch(url.toString(), { method: 'GET', headers, mode: 'cors', credentials: 'omit' });
    if (!res.ok) {
      let detail = '';
      try { const j = await res.json(); detail = j && (j.message || j.error) || ''; } catch (_) { /* no body */ }
      throw new Error('Audius request failed (' + res.status + ')' + (detail ? ': ' + detail : ''));
    }
    const json = await res.json();
    if (json && json.data !== undefined) return json.data;
    return json;
  }

  function licenseValue(track) {
    const v = track && (track.license !== undefined ? track.license :
      track.metadata && (track.metadata.license || track.metadata.license_uri));
    if (v && typeof v === 'object') return String(v.uri || v.url || v.name || '');
    return v == null ? '' : String(v).trim();
  }
  function isOml(value) {
    return !value || /open.?music.?license|openaudiofoundation\.org\/open-music-license|(^|\b)oml($|\b)/i.test(value);
  }
  function eligibility(track) {
    if (!track || !track.id) return { allowed: false, reason: 'Audius did not return a valid track.' };
    if (track.is_delete === true || track.is_available === false || track.is_streamable === false) {
      return { allowed: false, reason: 'This track is not currently available for streaming through the Audius API.' };
    }
    if (Array.isArray(track.allowed_api_keys) && track.allowed_api_keys.length &&
        (!API_KEY || !track.allowed_api_keys.includes(API_KEY))) {
      return { allowed: false, reason: 'This track is restricted to specific Audius API keys.' };
    }
    if (track.is_stream_gated === true) {
      return { allowed: false, reason: 'This track has streaming access restrictions. Preview or access it through Audius.' };
    }
    const license = licenseValue(track);
    if (!isOml(license)) {
      return { allowed: false, reason: 'This track declares an alternative licence (' + license + '). Its terms need to be checked before video export.' };
    }
    return { allowed: true, reason: 'Available under the default Audius Open Music License.' };
  }
  function artistOf(track) {
    if (track && Array.isArray(track.artists) && track.artists.length) {
      return track.artists.map((a) => a && (a.name || a.artist_name)).filter(Boolean).join(', ');
    }
    return track && track.user && (track.user.name || track.user.handle) || 'Unknown artist';
  }
  function artworkOf(track) {
    const a = track && (track.artwork || track.cover_art);
    if (typeof a === 'string') return a;
    if (a && typeof a === 'object') return a['150x150'] || a['480x480'] || a['1000x1000'] || '';
    return '';
  }
  function permalinkOf(track) {
    if (track && track.permalink) return /^https?:\/\//i.test(track.permalink) ? track.permalink : 'https://audius.co' + (track.permalink[0] === '/' ? '' : '/') + track.permalink;
    return track && track.id ? 'https://audius.co/tracks/' + encodeURIComponent(track.id) : 'https://audius.co';
  }

  async function searchTracks(query, offset) {
    const data = await request('/tracks/search', {
      query: query || undefined, limit: 12, offset: offset || 0,
      sort_method: 'relevant', app_name: 'Genesis'
    });
    return Array.isArray(data) ? data : data && Array.isArray(data.data) ? data.data : [];
  }
  async function trendingTracks() {
    const data = await request('/tracks/trending', { limit: 12, app_name: 'Genesis' });
    return Array.isArray(data) ? data : data && Array.isArray(data.data) ? data.data : [];
  }
  async function getStreamUrl(trackId, options) {
    options = options || {};
    const data = await request('/tracks/' + encodeURIComponent(trackId) + '/stream', {
      no_redirect: true, preview: options.preview ? true : undefined, app_name: 'Genesis'
    });
    const url = typeof data === 'string' ? data :
      data && (data.url || data.stream_url || data.stream) ||
      data && data.data && (data.data.url || data.data);
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
      throw new Error('Audius did not return a usable stream URL for this track.');
    }
    return url;
  }

  function trackAsset(track) {
    const artist = artistOf(track), license = licenseValue(track);
    return {
      id: track.id,
      kind: 'audio',
      name: track.title || 'Audius track',
      dur: Math.max(0.1, Number(track.duration) || 0.1),
      audius: {
        trackId: String(track.id),
        title: track.title || 'Untitled',
        artist,
        permalink: permalinkOf(track),
        artwork: artworkOf(track),
        license: license || 'Audius Open Music License (default)',
        copyrightLine: track.copyright_line || (typeof track.rights_controller === 'string' ? track.rights_controller : track.rights_controller && (track.rights_controller.name || track.rights_controller.display_name)) || '',
        producerCopyrightLine: track.producer_copyright_line || '',
        rightsBasis: 'Audius Open Music License, Section 1.2',
        addedAt: Date.now()
      }
    };
  }

  function creditsForProject(project) {
    if (!project || !project.tracks || !project.assets) return '';
    const ids = new Set();
    project.tracks.forEach((tr) => (tr.clips || []).forEach((clip) => {
      if (clip.type === 'audio' && clip.assetId) ids.add(clip.assetId);
    }));
    const lines = [];
    ids.forEach((id) => {
      const a = project.assets[id], m = a && a.audius;
      if (!m) return;
      lines.push(m.title + ' — ' + (m.artist || 'Unknown artist'));
      lines.push('Copyright: ' + (m.copyrightLine || m.producerCopyrightLine || 'Not supplied in Audius track metadata'));
      lines.push('Source: ' + (m.permalink || 'Audius'));
      lines.push('Licensed under the Audius Open Music License: ' + OML_URL);
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  function stopPreview() {
    if (preview) {
      try { preview.pause(); preview.removeAttribute('src'); preview.load(); } catch (_) { /* ignore */ }
    }
    preview = null;
    previewId = null;
  }
  async function togglePreview(track, button) {
    if (preview && previewId === String(track.id)) {
      stopPreview();
      if (button) button.textContent = 'Preview';
      return;
    }
    stopPreview();
    if (button) button.disabled = true;
    try {
      const url = await getStreamUrl(track.id, { preview: true });
      const audio = new Audio();
      audio.preload = 'none';
      audio.src = url;
      preview = audio;
      previewId = String(track.id);
      audio.addEventListener('ended', () => { if (preview === audio) stopPreview(); if (button) button.textContent = 'Preview'; });
      await audio.play();
      if (button) button.textContent = 'Stop preview';
    } catch (e) {
      stopPreview();
      throw e;
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function addToTimeline(track) {
    const check = eligibility(track);
    if (!check.allowed) throw new Error(check.reason);
    const U = root.EdUI, M = U && U.M, S = U && U.S;
    if (!U || !M || !S || !S.p || !S.eng) throw new Error('Open an Editor project before adding music.');
    const url = await getStreamUrl(track.id, { preview: false });
    const id = M.uid('audius');
    const asset = trackAsset(track);
    asset.id = id;
    const at = Math.max(0, Number(S.eng.t) || 0);
    U.edit(() => {
      S.p.assets[id] = asset;
      S.eng.addAsset(id, { url, kind: 'audio', dur: asset.dur, audius: asset.audius });
      const clip = M.baseClip({
        type: 'audio', assetId: id, start: at, dur: asset.dur,
        in: 0, vol: 0.85, fadeIn: 0, fadeOut: 0,
        audiusTrackId: String(track.id)
      });
      M.addClip(S.p, clip);
      S.sel = clip.id;
      S.tool = 'audio';
    });
    stopPreview();
    U.toast('Added “' + (track.title || 'Audius track') + '” to the audio timeline');
    return id;
  }

  function installPanel() {
    const U = root.EdUI;
    if (!U || !U.PANELS || !U.PANELS.audio || U.PANELS.audio._audiusInstalled) return;
    const panel = U.PANELS.audio, original = panel.build;
    panel.build = function (body) {
      original.call(this, body);
      const section = U.h('section', { class: 'audius-discovery' });
      const title = U.h('div', { class: 'sect' }, 'Audius music');
      const desc = U.h('p', { class: 'mut' }, 'Search independent music, preview it, and add eligible tracks directly to your timeline.');
      const search = U.h('input', { type: 'search', class: 'txt', placeholder: 'Search tracks or artists', 'aria-label': 'Search Audius tracks' });
      const controls = U.h('div', { class: 'row' });
      const find = U.h('button', { class: 'btn key', type: 'button' }, 'Search');
      const trending = U.h('button', { class: 'btn', type: 'button' }, 'Trending');
      const status = U.h('p', { class: 'mut', 'aria-live': 'polite' }, 'Loading trending music…');
      const list = U.h('div', { class: 'audius-results' });
      controls.append(find, trending);
      section.append(title, desc, search, controls, status, list);
      body.append(section);

      function renderTracks(tracks) {
        list.innerHTML = '';
        if (!tracks.length) {
          list.append(U.h('p', { class: 'mut' }, 'No tracks found.'));
          return;
        }
        tracks.forEach((track) => {
          const right = eligibility(track);
          const artwork = U.h('div', { class: 'audius-cover' });
          const image = artworkOf(track);
          if (image) artwork.append(U.h('img', { src: image, alt: '', loading: 'lazy' }));
          else artwork.textContent = '♫';
          const meta = U.h('div', { class: 'audius-meta' },
            U.h('b', null, track.title || 'Untitled'),
            U.h('span', { class: 'mut' }, artistOf(track)),
            U.h('span', { class: 'mut' }, Math.floor((Number(track.duration) || 0) / 60) + ':' + String(Math.floor((Number(track.duration) || 0) % 60)).padStart(2, '0'))
          );
          const actions = U.h('div', { class: 'row audius-actions' });
          const play = U.h('button', { class: 'btn sm', type: 'button' }, 'Preview');
          const add = U.h('button', { class: 'btn sm key', type: 'button', disabled: !right.allowed }, 'Add to timeline');
          const note = U.h('span', { class: 'mut audius-rights' }, right.reason);
          play.addEventListener('click', async () => {
            try { await togglePreview(track, play); }
            catch (e) { status.textContent = e.message || 'Preview unavailable.'; }
          });
          add.addEventListener('click', async () => {
            add.disabled = true;
            try { await addToTimeline(track); status.textContent = 'Track added. It will be mixed into MP4 export.'; }
            catch (e) { status.textContent = e.message || 'Could not add this track.'; }
            finally { add.disabled = !eligibility(track).allowed; }
          });
          actions.append(play, add);
          list.append(U.h('article', { class: 'audius-track' }, artwork, meta, actions, note));
        });
      }

      async function load(query) {
        find.disabled = true; trending.disabled = true; status.textContent = 'Contacting Audius…';
        try {
          const tracks = query ? await searchTracks(query) : await trendingTracks();
          renderTracks(tracks);
          status.textContent = tracks.length ? tracks.length + ' Audius tracks' : 'No tracks found.';
        } catch (e) {
          status.textContent = (e && e.message) || 'Audius could not be reached. Check your connection and API configuration.';
        } finally { find.disabled = false; trending.disabled = false; }
      }
      find.addEventListener('click', () => load(search.value.trim()));
      trending.addEventListener('click', () => { search.value = ''; load(''); });
      search.addEventListener('keydown', (e) => { if (e.key === 'Enter') load(search.value.trim()); });
      load('');
    };
    panel._audiusInstalled = true;
  }

  root.EdAudius = {
    apiBase: API, omlUrl: OML_URL,
    request, searchTracks, trendingTracks, getStreamUrl,
    licenseValue, eligibility, trackAsset, addToTimeline,
    creditsForProject, stopPreview, installPanel
  };
  installPanel();
  if (typeof module !== 'undefined') module.exports = root.EdAudius;
})(typeof window !== 'undefined' ? window : globalThis);
