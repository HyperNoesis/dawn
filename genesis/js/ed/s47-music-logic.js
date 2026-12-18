/* Music discovery logic (pure, Node-tested): turns Audius, ccMixter and Openverse answers into one track shape and decides
   which licences let a song go into a video. UI: s47-music.js */
(function (root) {
  'use strict';
  const APP = 'Genesis';
  const AUDIUS = 'https://api.audius.co';
  const GENRES = ['Electronic', 'Hip-Hop/Rap', 'Pop', 'R&B/Soul', 'World', 'Ambient', 'Jazz', 'Acoustic', 'Reggae', 'Funk'];
  const free = (label) => ({ label, free: true }), locked = (label) => ({ label, free: false });
  /* Creative Commons wording in, { label, free } out. Free means: may be used in a video, even for money, as long as the credit is shown.
     Non-commercial (NC) and no-derivatives (ND) are not free. Nothing stated means the artist keeps every right. */
  function licence(text, version) {
    const raw = String(text == null ? '' : text).trim(), t = raw.toLowerCase().replace(/[_\-/]+/g, ' ');
    if (!t || /all rights|reserved|unknown|not specified/.test(t)) return locked('All rights reserved');
    const one = raw.replace(/\s+/g, ' '), label = /^cc\b/.test(t) ? one.toUpperCase() : /creative|attribution|zero|public/.test(t) ? one : 'CC ' + one.toUpperCase();
    const full = version && !/\d\.\d/.test(label) ? label + ' ' + version : label;
    if (/\bnc\b|non ?commercial/.test(t)) return locked(full + ' (not for monetised videos)');
    if (/\bnd\b|no ?deriv/.test(t)) return locked(full + ' (no changes allowed)');
    if (/cc0|public domain|zero/.test(t)) return free('CC0 (public domain)');
    if (/\bby\b|attribution/.test(t)) return free(full);
    return locked(full);
  }
  const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 120);
  const fileName = (s) => clean(s, 60).replace(/[^\p{L}\p{N} ,.()-]/gu, '').trim() || 'Track';
  const credit = (t) => t.title + ' by ' + t.artist + (t.page ? ' (' + t.page + ')' : '') + ' · ' + t.licence.label + (t.src === 'audius' ? ' · via Audius' : t.src === 'ccmixter' ? ' · via ccMixter' : ' · via Openverse');
  const httpUrl = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : '');

  function fromAudius(t) {
    if (!t || !t.id || t.is_streamable === false || !clean(t.title)) return null;
    const art = t.artwork || {};
    return { src: 'audius', id: 'audius:' + t.id, title: clean(t.title), artist: clean(t.user && t.user.name, 60) || 'Unknown artist', cover: httpUrl(art['480x480'] || art['150x150'] || art['1000x1000']),
      dur: Number(t.duration) || 0, genre: clean(t.genre, 30), stream: AUDIUS + '/v1/tracks/' + encodeURIComponent(t.id) + '/stream?app_name=' + APP, page: t.permalink ? 'https://audius.co' + t.permalink : '',
      licence: licence(t.license), ext: 'mp3' };
  }
  function fromMixter(r) {
    if (!r || !Array.isArray(r.files)) return null;
    const f = r.files.find((x) => x && httpUrl(x.download_url) && /mp3/i.test(((x.file_format_info || {})['default-ext']) || x.download_url)); if (!f) return null;
    const ps = String((f.file_format_info || {}).ps || '').split(':').map(Number), dur = ps.length === 2 && ps.every(isFinite) ? ps[0] * 60 + ps[1] : 0;
    return { src: 'ccmixter', id: 'ccmixter:' + (r.upload_id || f.download_url), title: clean(r.upload_name) || 'Untitled', artist: clean(r.user_real_name || r.user_name, 60) || 'Unknown artist', cover: '',
      dur, genre: '', stream: httpUrl(f.download_url), page: httpUrl(r.file_page_url), licence: licence(r.license_name || r.license_url ? (r.license_name || '') : ''), ext: 'mp3' };
  }
  function fromOpenverse(x) {
    if (!x || !httpUrl(x.url)) return null;
    return { src: 'openverse', id: 'openverse:' + (x.id || x.url), title: clean(x.title) || 'Untitled', artist: clean(x.creator, 60) || 'Unknown artist', cover: httpUrl(x.thumbnail),
      dur: Number(x.duration) ? Number(x.duration) / 1000 : 0, genre: '', stream: httpUrl(x.url), page: httpUrl(x.foreign_landing_url), licence: licence('cc ' + (x.license || ''), x.license_version), ext: /^(mp3|ogg|wav)$/i.test(x.filetype || '') ? x.filetype.toLowerCase() : 'mp3' };
  }
  /* one list from several: only tracks that may go in a video, no repeats, sources taking turns so one cannot fill the screen */
  function mixFree(lists) {
    const seen = new Set(), out = []; const q = lists.map((l) => l.filter((t) => t && t.licence.free)); let i = 0;
    while (q.some((l) => i < l.length)) { q.forEach((l) => { const t = l[i]; if (t && !seen.has(t.id) && !seen.has((t.title + '|' + t.artist).toLowerCase())) { seen.add(t.id); seen.add((t.title + '|' + t.artist).toLowerCase()); out.push(t); } }); i++; }
    return out;
  }
  const mmss = (d) => (d > 0 ? Math.floor(d / 60) + ':' + String(Math.floor(d % 60)).padStart(2, '0') : '');
  root.EdMusicLogic = { APP, AUDIUS, GENRES, licence, credit, fileName, fromAudius, fromMixter, fromOpenverse, mixFree, mmss, httpUrl };
  if (typeof module !== 'undefined') module.exports = root.EdMusicLogic;
})(typeof window !== 'undefined' ? window : globalThis);
