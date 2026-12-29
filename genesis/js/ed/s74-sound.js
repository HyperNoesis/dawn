/* The Editor's Audio screen, owned in one place: quick actions, then Music, Effects, My audio and (for a
   selected clip) Voice. The parts come from their own modules (s47-music, sfx-ui, s44 songs, s73 song maker,
   s47-tts); this file only arranges them.

   "Post with a song": a chart song is never copied into the video. The person names it, taps its beat so the
   cuts can land on it, and adds it in TikTok or Instagram when posting. The interface says exactly that. */
(function (root) {
  'use strict';
  const U = root.EdUI;
  if (!U || !U.PANELS || !U.PANELS.audio) return;
  const h = U.h, S = U.S, M = U.M;

  /* ---------- logic ---------- */
  /* Beats per minute from the times of the taps: the median gap, so one late tap does not skew it. */
  function bpmFromTaps(times) {
    if (!times || times.length < 4) return 0;
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    const mid = gaps.length >> 1, gap = gaps.length % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2;
    const bpm = gap > 0 ? Math.round(60000 / gap) : 0;
    return bpm >= 40 && bpm <= 240 ? bpm : 0;
  }
  function beatTimes(bpm, every, from, to) {
    const out = [], step = 60 / bpm * (every || 1);
    if (!(step > 0)) return out;
    for (let i = 0; i < 600; i++) { const t = Math.round((from + i * step) * 100) / 100; if (t > to + 0.001) break; out.push(t); }
    return out;
  }

  /* ---------- post with a song ---------- */
  const song = () => (S.p && S.p.postSong) || null;
  const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 80);

  function markBeats(bpm, every) {
    const end = M.duration(S.p); let added = 0;
    U.edit(() => {
      const old = (S.p.postSong && S.p.postSong.marks) || [];
      let marks = (S.p.markers || []).filter((t) => !old.some((x) => Math.abs(x - t) < 0.005));
      const fresh = bpm && end ? beatTimes(bpm, every, 0, end).filter((t) => !marks.some((x) => Math.abs(x - t) < 0.05)) : [];
      added = fresh.length;
      S.p.markers = marks.concat(fresh).sort((a, b) => a - b);
      if (S.p.postSong) S.p.postSong.marks = fresh;
    });
    return added;
  }
  function removeSong() {
    if (!S.p.postSong) return;
    markBeats(0, 1);
    U.edit(() => { delete S.p.postSong; });
  }

  function openPost(prefill) {
    const cur = song(), taps = [];
    let bpm = (cur && cur.bpm) || 0, every = (cur && cur.every) || 2, m;
    const name = h('input', { class: 'mx-input au-name', type: 'text', maxlength: 80, placeholder: 'Song and artist', 'aria-label': 'Song and artist', autocomplete: 'off', value: prefill != null ? prefill : (cur ? cur.name : '') });
    const read = h('b', { class: 'au-bpm', 'data-bpm': '' });
    const hint = h('span', { class: 'au-hint' });
    const pad = h('button', { class: 'au-pad', type: 'button', 'data-act': 'tap-beat' }, read, hint);
    const paint = () => {
      read.textContent = bpm ? bpm + ' BPM' : 'Tap the beat';
      hint.textContent = bpm ? 'Tap again to redo it' : (taps.length ? 'Keep going: ' + taps.length + ' of 4' : 'Play the song nearby and tap along');
    };
    pad.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      const now = root.performance.now();
      if (taps.length && now - taps[taps.length - 1] > 2000) taps.length = 0;
      taps.push(now); if (taps.length > 24) taps.shift();
      bpm = bpmFromTaps(taps);
      pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
      paint();
    });
    pad.addEventListener('click', (event) => { if (event.detail === 0) pad.dispatchEvent(new PointerEvent('pointerdown')); }); // keyboard
    const gaps = h('div', { class: 'au-seg', role: 'group', 'aria-label': 'Markers' });
    const paintGaps = () => {
      gaps.textContent = '';
      [[1, 'Every beat'], [2, 'Every 2'], [4, 'Every 4']].forEach(([value, label]) => gaps.append(h('button', { type: 'button', class: every === value ? 'on' : '', 'aria-pressed': String(every === value), onclick: () => { every = value; paintGaps(); } }, label)));
    };
    const save = () => {
      const title = cleanName(name.value);
      if (!title) { name.focus(); U.toast('Type the song first'); return; }
      U.edit(() => { S.p.postSong = { name: title, bpm: bpm || 0, every, marks: (S.p.postSong && S.p.postSong.marks) || [] }; });
      const added = bpm ? markBeats(bpm, every) : (markBeats(0, 1), 0);
      m.close();
      U.toast(added ? added + ' beat markers added' : bpm ? 'Saved. Add your video, then save again for beat markers' : 'Saved for when you post');
      U.renderSheet();
    };
    m = U.modal([
      h('h3', null, 'Post with a song'),
      h('p', { class: 'mut' }, 'The song is not copied into your video. Cut to its beat here, then add it in TikTok or Instagram.'),
      name, pad, gaps,
      h('div', { class: 'mbtns' },
        cur ? h('button', { class: 'btn', type: 'button', 'data-act': 'post-remove', onclick: () => { removeSong(); m.close(); U.renderSheet(); } }, 'Remove') : h('button', { class: 'btn', type: 'button', onclick: () => m.close() }, 'Cancel'),
        h('button', { class: 'btn key', type: 'button', 'data-act': 'post-save', onclick: save }, 'Save'))
    ]);
    paint(); paintGaps();
  }

  /* The card above the music list. With a search typed, it offers that exact song. */
  function postCard(query) {
    const cur = song(), q = cleanName(query);
    const isStyle = (root.EdMusicLibrary.styles || []).some((s) => s.label.toLowerCase() === q.toLowerCase());
    if (q && (q.length < 3 || isStyle)) return null;
    const title = q ? 'Post with “' + q + '”' : cur ? 'Posting with “' + cur.name + '”' : 'Post with a hit song';
    const sub = !q && cur ? (cur.bpm ? cur.bpm + ' BPM. ' : '') + 'Add it in TikTok or Instagram.' : 'Cut to its beat here. Add it in TikTok or Instagram.';
    return h('button', { class: 'au-post' + (cur && !q ? ' set' : ''), type: 'button', 'data-act': 'post-song', onclick: () => openPost(q || null) },
      h('span', { class: 'au-post-disc', 'aria-hidden': 'true' }, U.I('music', 20)),
      h('span', { class: 'au-post-copy' }, h('b', null, title), h('span', null, sub)),
      h('span', { class: 'au-post-go', 'aria-hidden': 'true' }, '›'));
  }

  /* Steps for the finished video. `file` is the exported video, shared when the phone allows it. */
  function openPostSteps(file) {
    const cur = song(); let m;
    const can = !!(file && root.navigator.canShare && root.navigator.canShare({ files: [file] }));
    const go = async () => {
      if (cur) { try { await root.navigator.clipboard.writeText(cur.name); U.toast('Song name copied'); } catch (_) { /* they can type it */ } }
      try { await root.navigator.share({ files: [file] }); } catch (_) { /* closed the share sheet */ }
    };
    m = U.modal([
      h('h3', null, cur ? 'Add “' + cur.name + '”' : 'Add a hit song'),
      h('ol', { class: 'au-steps' },
        h('li', null, can ? 'Share your video to TikTok or Instagram.' : 'Save your video, then upload it in TikTok or Instagram.'),
        h('li', null, 'Tap Add sound, or the music icon.'),
        h('li', null, cur ? 'Search “' + cur.name + '” and pick it.' : 'Search the song and pick it.')),
      h('p', { class: 'mut small' }, 'Instagram business accounts may not be offered popular songs.'),
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', type: 'button', onclick: () => m.close() }, 'Close'),
        can ? h('button', { class: 'btn key', type: 'button', 'data-act': 'post-share', onclick: go }, cur ? 'Copy name and share' : 'Share video') : '')
    ]);
  }

  /* ---------- the screen ---------- */
  const st = { tab: 'music' };

  function action(act, icon, label, fn, cls) {
    return h('button', { class: 'au-act' + (cls || ''), type: 'button', 'data-act': act, onclick: fn }, U.I(icon, 20), h('span', null, label));
  }
  const selected = () => { const f = U.selClip(); return f && (f.c.type === 'video' || f.c.type === 'audio') ? f.c : null; };

  function voiceTab(box, clip) {
    const chips = (items, current, set, label) => h('div', { class: 'au-chips', role: 'group', 'aria-label': label }, items.map((v) =>
      h('button', { class: 'chip' + (current === v[0] ? ' on' : ''), type: 'button', 'aria-pressed': String(current === v[0]), onclick: () => set(v[0]) }, v[1])));
    box.append(h('div', { class: 'au-sect' }, 'Voice changer'),
      chips(M.VOICES, clip.voice || 'none', (v) => U.edit(() => { if (v === 'none') delete clip.voice; else clip.voice = v; }), 'Voice changer'),
      h('div', { class: 'au-sect' }, 'Reduce noise'),
      chips(M.DENOISE, clip.denoise || 'off', (v) => U.edit(() => { if (v === 'off') delete clip.denoise; else clip.denoise = v; }), 'Reduce noise'));
  }

  function build(body) {
    // an out-of-date cached file lacks these: reload for the current ones instead of crashing
    const tools = U.audioTools || { pick: () => location.reload(), record: () => location.reload() };
    body.classList.add('au-body');
    if (S.rec) {
      body.append(h('div', { class: 'au-rec' }, h('p', null, 'Recording your voice'),
        action('audio-record', 'mic', 'Stop', tools.record, ' rec')));
      return;
    }
    const clip = selected();
    if (S.sub === 'voice') { st.tab = 'voice'; S.sub = ''; } // came from the clip's Voice button
    if (st.tab === 'voice' && !clip) st.tab = 'music';
    body.append(h('div', { class: 'au-acts' },
      action('audio-import', 'download', 'Import', tools.pick),
      action('audio-record', 'mic', 'Voiceover', tools.record),
      root.EdTTS ? action('open-tts', 'text', 'Text to speech', () => root.EdTTS.open()) : ''));

    const tabs = h('div', { class: 'au-tabs', role: 'tablist' }), pane = h('div', { class: 'au-pane' });
    const names = [['music', 'Music'], ['effects', 'Effects'], ['mine', 'My audio']].concat(clip ? [['voice', 'Voice']] : []);
    const show = () => {
      if (root.EdSfxPanel) root.EdSfxPanel.stop();
      pane.textContent = '';
      tabs.querySelectorAll('button').forEach((b) => { const on = b.dataset.audioTab === st.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
      if (st.tab === 'music') {
        pane.append(root.EdMusicLibrary.section({ slot: postCard }));
        if (root.EdSongMaker) pane.append(root.EdSongMaker.card());
      } else if (st.tab === 'effects') { if (root.EdSfxPanel) root.EdSfxPanel.build(pane); }
      else if (st.tab === 'mine') {
        if (root.EdCovers && root.EdCovers.songs) pane.append(root.EdCovers.songs(() => U.renderSheet()));
        pane.append(root.EdMusicLibrary.mine());
      } else voiceTab(pane, clip);
    };
    names.forEach(([id, label]) => tabs.append(h('button', { type: 'button', role: 'tab', 'data-audio-tab': id, onclick: () => { st.tab = id; show(); body.scrollTop = 0; } }, label)));
    body.append(tabs, pane);
    show();
  }

  U.PANELS.audio.build = build;

  root.EdSound = {
    bpmFromTaps, beatTimes, openPost, openPostSteps, markBeats, removeSong,
    song,
    stop() {
      if (root.EdMusicLibrary) root.EdMusicLibrary.stopPreview();
      if (root.EdSfxPanel) root.EdSfxPanel.stop();
      const body = root.document.querySelector('#sheetBody'); if (body) body.classList.remove('au-body');
    }
  };
})(window);
