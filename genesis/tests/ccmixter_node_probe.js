'use strict';
const { API, queryUrl, nestedRows, fromCcMixter } = require('../js/ed/s47-music-logic.js');

(async () => {
  const views = ['links_by_dl', 'files', 'info'];
  for (const view of views) {
    const url = new URL(API);
    url.searchParams.set('f', 'json');
    url.searchParams.set('dataview', view);
    url.searchParams.set('lic', 'by');
    url.searchParams.set('limit', '3');
    url.searchParams.set('offset', '0');
    url.searchParams.set('sort', 'date');
    url.searchParams.set('ord', 'DESC');
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'GenesisMusicLibrary/1.0 (+https://hypernoesis.github.io/dawn)'
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(15000)
      });
      const text = await response.text();
      console.log('VIEW', view, 'STATUS', response.status, 'TYPE', response.headers.get('content-type'));
      console.log('BODY', text.slice(0, 2500).replace(/\s+/g, ' '));
      if (!response.ok) continue;
      let data;
      try { data = JSON.parse(text); } catch (_) { continue; }
      const rows = nestedRows(data);
      const eligible = rows.map(row => fromCcMixter(row, true)).filter(Boolean);
      console.log('ROWS', rows.length, 'ELIGIBLE', eligible.length);
      if (eligible.length) console.log('TRACK', JSON.stringify(eligible[0]));
    } catch (error) {
      console.log('VIEW', view, 'ERROR', error && (error.stack || error.message) || String(error));
    }
  }

  const info = new URL(API);
  info.searchParams.set('f', 'json');
  info.searchParams.set('dataview', 'info');
  info.searchParams.set('ids', '71569,71568');
  try {
    const response = await fetch(info, {
      headers: { Accept: 'application/json', 'User-Agent': 'GenesisMusicLibrary/1.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000)
    });
    const body = await response.text();
    console.log('INFO IDS STATUS', response.status, 'TYPE', response.headers.get('content-type'));
    console.log('INFO IDS BODY', body.slice(0, 4000).replace(/\s+/g, ' '));
  } catch (error) {
    console.log('INFO IDS ERROR', error && (error.stack || error.message) || String(error));
  }

  const m3u = new URL(API);
  m3u.searchParams.set('f', 'm3u');
  m3u.searchParams.set('ids', '71569');
  try {
    const response = await fetch(m3u, {
      headers: { Accept: '*/*', 'User-Agent': 'GenesisMusicLibrary/1.0', Referer: 'https://ccmixter.org/files/JeffSpeed68/71569' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000)
    });
    const body = await response.text();
    console.log('M3U TRACK STATUS', response.status, 'TYPE', response.headers.get('content-type'));
    console.log('M3U TRACK BODY', body.slice(0, 2500).replace(/\s+/g, ' '));
  } catch (error) {
    console.log('M3U TRACK ERROR', error && (error.stack || error.message) || String(error));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
