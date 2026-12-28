/* Make a song: describe it, get a new track (with singing if you give words) as long as your video.
   The server side is supabase/functions/genesis-music-ai. No provider name is shown in the interface. */
(function (root) {
  'use strict';
  const U = root.EdUI;
  if (!U || !U.PANELS || !U.PANELS.audio) return;
  const h = U.h, CONSENT = 'genesis.song.consent.v1';
  const STYLES = ['Afrobeats', 'Amapiano', 'Gospel', 'Highlife', 'Hip-hop', 'Cinematic', 'Lo-fi', 'Dance'];
  const LENGTHS = [['video', 'My video'], ['30', '30 s'], ['60', '1 min'], ['120', '2 min']];
  const st = { style: 'Afrobeats', text: '', singing: false, lyrics: '', length: 'video', busy: false, since: 0, song: null, msg: '', ready: null };
  let card = null, timer = 0;

  const url = () => String(((root.VS || {}).config || {}).supabaseUrl || '').replace(/\/+$/, '') + '/functions/v1/genesis-music-ai';
  async function headers() {
    const key = String(((root.VS || {}).config || {}).supabaseAnonKey || '');
    let t = null; try { t = await root.VS.auth.getAccessToken(); } catch (e) { /* signed out */ }
    return { apikey: key, Authorization: 'Bearer ' + (t || key) };
  }
  const videoSeconds = () => Math.round((U.S.p && U.M.duration(U.S.p)) || 0);
  const seconds = () => Math.min(180, Math.max(10, st.length === 'video' ? videoSeconds() || 30 : Number(st.length)));
  async function check() {
    try { const r = await fetch(url(), { headers: await headers() }); st.ready = r.ok && !!(await r.json()).ready; }
    catch (e) { st.ready = false; }
    paint();
  }
  const agreed = () => {
    try { if (localStorage.getItem(CONSENT) === '1') return Promise.resolve(true); } catch (e) { /* private mode */ }
    return new Promise((res) => {
      let m; const done = (yes) => { if (yes) { try { localStorage.setItem(CONSENT, '1'); } catch (e) {} } res(yes); m.close(); };
      m = U.modal([h('h3', null, 'Send your words to make the song?'),
        h('p', { class: 'mut' }, 'Your description and lyrics are sent to an outside AI service. Do not type anything private.'),
        h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => done(false) }, 'Cancel'), h('button', { class: 'btn key', onclick: () => done(true) }, 'Send'))], { onClose: () => res(false) });
    });
  };

  async function make() {
    if (st.busy) return;
    if (!st.text.trim() && !st.style) { st.msg = 'Pick a style or describe the music.'; return paint(); }
    if (st.singing && !st.lyrics.trim()) { st.msg = 'Write a few lines to be sung.'; return paint(); }
    if (!await agreed()) return;
    st.busy = true; st.since = Date.now(); st.msg = '';
    if (st.song) URL.revokeObjectURL(st.song.url);
    st.song = null; paint();
    timer = setInterval(() => { const n = card && card.querySelector('[data-song-wait]'); if (n) n.textContent = waiting(); }, 1000);
    try {
      const prompt = [st.style, st.text.trim()].filter(Boolean).join(', ');
      const r = await fetch(url(), { method: 'POST', signal: AbortSignal.timeout(150000), headers: Object.assign({ 'Content-Type': 'application/json' }, await headers()),
        body: JSON.stringify({ prompt, singing: st.singing, lyrics: st.singing ? st.lyrics : '', seconds: seconds() }) });
      if (!r.ok || !/^audio\//.test(r.headers.get('content-type') || '')) {
        const j = await r.json().catch(() => null);
        throw new Error((j && j.error) || (r.status === 404 ? 'Song making is not switched on yet.' : 'No song came back. Try again.'));
      }
      const blob = await r.blob();
      st.song = { blob, url: URL.createObjectURL(blob), name: 'AI song - ' + prompt.replace(/[^\p{L}\p{N} ,-]/gu, '').slice(0, 40), whole: st.length === 'video' };
    } catch (e) {
      st.msg = e.name === 'TimeoutError' ? 'That took too long. Try a shorter song.' : e.name === 'TypeError' ? 'Could not reach the song maker. Check your connection.' : e.message;
    }
    st.busy = false; clearInterval(timer); paint();
  }
  async function add() {
    const s = st.song; if (!s) return;
    /* a song made for the whole video starts at the beginning, otherwise at the playhead */
    await U.importBlobs([{ blob: s.blob, name: s.name }], { audio: true, at: s.whole ? 0 : Math.max(0, Number(U.S.eng.t) || 0) });
  }
  const waiting = () => 'Writing your song... ' + Math.round((Date.now() - st.since) / 1000) + ' s. This can take a minute or two.';

  const chips = (items, on, pick, label) => h('div', { class: 'song-chips', role: 'group', 'aria-label': label }, items.map(([v, t]) =>
    h('button', { type: 'button', class: 'chip' + (on === v ? ' on' : ''), 'aria-pressed': String(on === v), onclick: () => { pick(v); paint(); } }, t)));
  function paint() {
    if (!card) return;
    card.hidden = st.ready !== true;   // the card only shows once the server side is switched on
    const box = (name, value, placeholder, rows) => {
      const t = h('textarea', { class: 'song-in', rows, placeholder, 'aria-label': placeholder, maxlength: name === 'text' ? 400 : 2000, oninput: (e) => { st[name] = e.target.value; } });
      t.value = value; return t;
    };
    const total = videoSeconds();
    card.replaceChildren(
      h('div', { class: 'song-head' }, h('b', null, 'Make a song'), h('span', { class: 'song-ai' }, 'AI')),
      chips(STYLES.map((s) => [s, s]), st.style, (v) => { st.style = st.style === v ? '' : v; }, 'Style'),
      box('text', st.text, 'Mood, instruments, speed. Example: warm, talking drum, slow', 2),
      chips([[false, 'Instrumental'], [true, 'With singing']], st.singing, (v) => { st.singing = v; }, 'Singing'),
      st.singing ? box('lyrics', st.lyrics, 'Your words, one line at a time', 4) : '',
      h('span', { class: 'mut small' }, 'Length' + (st.length === 'video' ? ': ' + seconds() + ' s' + (total > 180 ? ' (the longest possible)' : '') : '')),
      chips(LENGTHS, st.length, (v) => { st.length = v; }, 'Length'),
      h('button', { type: 'button', class: 'btn key song-go', disabled: st.busy || st.ready === false, onclick: make }, st.busy ? 'Working...' : 'Make song'),
      st.busy ? h('p', { class: 'mut small', 'data-song-wait': '', role: 'status' }, waiting()) : '',
      st.msg || st.ready === false ? h('p', { class: 'mut small', role: 'status' }, st.msg || 'Song making is not switched on yet.') : '',
      st.song ? h('div', { class: 'song-out' }, h('audio', { controls: true, src: st.song.url }), h('button', { type: 'button', class: 'btn key', onclick: add }, 'Add to timeline')) : ''
    );
  }

  if (!document.getElementById('s73-css')) document.head.append(h('style', { id: 's73-css' },
    '.song[hidden]{display:none}.song{display:flex;flex-direction:column;gap:10px;padding:14px;margin:0 0 20px;border:1px solid var(--line);border-radius:14px;background:var(--raised)}' +
    '.song-head{display:flex;align-items:center;gap:8px;font-size:1.05rem}.song-ai{font-size:.75rem;font-weight:700;padding:1px 7px;border-radius:6px;border:1px solid var(--key);color:var(--text)}' +
    '.song-chips{display:flex;flex-wrap:wrap;gap:6px}.song-chips .chip{min-height:44px}' +
    '.song-in{width:100%;box-sizing:border-box;resize:vertical;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit}' +
    '.song-go,.song-out .btn{min-height:48px;background:var(--key)!important;color:var(--ink)!important;font-weight:700}.song-go[disabled]{opacity:.5}.song-out{display:flex;flex-direction:column;gap:8px}.song-out audio{width:100%}'));

  const base = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) {
    const result = base.apply(this, arguments);
    card = h('section', { class: 'song' }); body.prepend(card); paint();
    if (!st.ready) check();
    return result;
  };
})(window);
