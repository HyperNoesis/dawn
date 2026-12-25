/* Auto edit: pick a style, pick clips, get a finished edit (cuts, transitions, title, music).
   Music is synthesised here on the device, so there are no files and no licences. */
(function () {
  const U = window.EdUI, M = window.EdModel; if (!U || !M) return;
  const STYLES = [
    { n: 'Vlog', sec: 3, bpm: 96, tr: 'fade', cat: 0, root: 57 },
    { n: 'Hype', sec: 1.5, bpm: 128, tr: 'white', cat: 1, root: 52 },
    { n: 'Cinematic', sec: 4, bpm: 72, tr: 'black', cat: 2, root: 48 },
    { n: 'Memories', sec: 3.5, bpm: 80, tr: 'fade', cat: 3, root: 60 }
  ];
  async function music(st, len) {
    const sr = 44100, ac = new OfflineAudioContext(1, Math.ceil(sr * len), sr), beat = 60 / st.bpm;
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const note = (f, t, d, v, type, to) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
    };
    const chords = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
    for (let i = 0, t = 0; t < len; i++, t = i * beat) {
      const ch = chords[Math.floor(i / 4) % 4];
      if (i % 4 === 0) ch.forEach((s) => note(hz(st.root + s), t, beat * 4, 0.09, 'triangle'));
      note(hz(st.root + ch[i % 3] + 12), t + beat / 2, beat / 2, 0.07, 'sine');
      note(hz(st.root + ch[0] - 24), t, beat * 0.8, 0.18, 'sine');
      if (st.bpm > 90) note(130, t, 0.16, 0.45, 'sine', 45);
    }
    const d = (await ac.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + d.length * 2));
    const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, d.length * 2, true);
    const fade = sr * 1.5;
    d.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x * Math.min(1, (d.length - i) / fade))) * 32767, true));
    return new Blob([v], { type: 'audio/wav' });
  }
  async function make(st, files) {
    await U.openProject(M.newProject(st.n + ' edit', '9:16'));
    await U.importBlobs(files.map((f) => ({ blob: f, name: f.name })), { at: 0 });
    const S = U.S, clips = M.mainTrack(S.p).clips;
    if (!clips.length) return;
    U.edit(() => clips.forEach((c, i) => {
      if (c.type === 'video' && c.dur > st.sec) c.in = (c.dur - st.sec) / 2;
      c.dur = c.type === 'video' ? Math.min(c.dur, st.sec) : st.sec;
      c.tr = i && M.TRANSITIONS.some((t) => t.id === st.tr) ? { type: st.tr, dur: 0.5 } : null;
    }));
    const len = M.contentEnd(S.p);
    const L = window.EdTplLib;
    if (L) {
      const tp = L.all().filter((t) => t.cat === L.cats()[st.cat])[0] || L.all()[0];
      await Promise.all(L.fontsOf(tp).map(window.EdText.load));
      U.edit(() => L.clips(M, tp, 0, '9:16', Math.min(3, len)).forEach((c) => M.addClip(S.p, c, { at: c.start })));
    }
    await U.importBlobs([{ blob: await music(st, len), name: st.n + ' music.wav' }], { at: 0, audio: true });
    U.toast('Edit ready. Tap the title to change its words');
  }
  const bar = document.querySelector('#home .htop'); if (!bar) return;
  const pick = document.createElement('input'); pick.type = 'file'; pick.accept = 'video/*,image/*'; pick.multiple = true; pick.hidden = true; pick.id = 'autoPick';
  const sel = document.createElement('select'); sel.className = 'btn sm'; sel.id = 'autoStyle'; sel.setAttribute('aria-label', 'Auto edit style');
  sel.add(new Option('Auto edit…', ''));
  STYLES.forEach((s, i) => sel.add(new Option(s.n, i)));
  let chosen = null;
  sel.onchange = () => { chosen = STYLES[sel.value]; sel.value = ''; if (chosen) pick.click(); };
  pick.onchange = () => { const f = [...pick.files]; pick.value = ''; if (f.length && chosen) make(chosen, f).catch((e) => U.toast('Auto edit failed: ' + e.message)); };
  bar.append(sel, pick);
})();
