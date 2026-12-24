/* Step 3.11 UI: mood + length music search (F353), auto montage (F359), fit music to video (F360),
   echo reduction (F372), vocal isolation (F381), vocal removal (F382). Logic lives in s49-audio-ai-logic.js. */
(function (root) {
  'use strict';
  const U = root.EdUI, A = root.EdAudioAiLogic; if (!U || !A || !U.PANELS) return;
  const S = U.S, M = U.M, h = U.h, edit = U.edit, toast = U.toast, sect = U.ui && U.ui.sect, slider = U.ui && U.ui.slider;
  const st = { length: 'any', mood: '', amount: 0.7 };
  const busy = (msg) => (U.busy ? U.busy(msg) : (toast(msg), () => {}));

  /* ---- F353: mood and length. Length filters whatever the library search returns. ---- */
  const L = root.EdMusicLogic;
  if (L && !L.__s49) {
    L.__s49 = true; const base = L.searchTracks;
    L.searchTracks = async function () { const rows = await base.apply(this, arguments); return A.filterByLength(rows, st.length, Math.max(0, A.videoEnd(S.p || { tracks: [] }))); };
  }
  function moodSection() {
    const chip = (label, on, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(!!on), onclick: fn }, label);
    const search = (q) => { const i = document.querySelector('.genesis-music input[type=search]'); if (!i) return; i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); };
    const wrap = h('div', { class: 'music-mood' });
    const draw = () => {
      wrap.textContent = '';
      wrap.append(h('div', { class: 'chips', role: 'group', 'aria-label': 'Mood' }, A.MOODS.map((m) => chip(m.label, st.mood === m.id, () => { st.mood = st.mood === m.id ? '' : m.id; search(st.mood ? m.query : ''); draw(); }))),
        h('div', { class: 'chips', role: 'group', 'aria-label': 'Length' }, A.LENGTHS.map((l) => chip(l.label, st.length === l.id, () => { st.length = l.id; draw(); search((A.MOODS.find((m) => m.id === st.mood) || {}).query || ''); }))));
    };
    draw(); return wrap;
  }
  const baseAudio = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) {
    const r = baseAudio.apply(this, arguments);
    const music = body.querySelector('.genesis-music'), mood = h('div', null, sect ? sect('Mood and length') : null, moodSection());
    if (music) { const top = music.querySelector('.music-controls'); (top || music).after(mood); }
    return r;
  };

  /* ---- shared: decode a clip's source, process, import the result in place of the clip ---- */
  async function decode(blob) {
    const ctx = new (root.OfflineAudioContext || root.webkitOfflineAudioContext)(2, 1, 44100), buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    return { sr: buf.sampleRate, ch: Array.from({ length: buf.numberOfChannels }, (_, i) => Float32Array.from(buf.getChannelData(i))) };
  }
  async function replaceWith(c, channels, sr, label) {
    const blob = new Blob([A.wavBytes(channels, sr)], { type: 'audio/wav' }), keep = M.clone(c);
    const n = await U.importBlobs([{ blob, name: label }], { audio: true, at: c.start }); if (!n) throw new Error('import failed');
    const f = S.sel && M.findClip(S.p, S.sel); if (!f || f.c.id === c.id) throw new Error('import failed');
    edit(() => { const nc = f.c; keep.id = nc.id; keep.assetId = nc.assetId; Object.assign(nc, keep); M.removeClip(S.p, c.id); S.sel = nc.id; });
  }
  async function process(c, label, fn) {
    if (M.hasCurve(c) || c.rev) { toast('This works on audio without a speed curve or reverse'); return; }
    const blob = S.blobs[c.assetId]; if (!blob) { toast('Could not read this audio'); return; }
    const done = busy(label + '…');
    try {
      const a = await decode(blob), r = await fn(a); if (!r) return;
      await replaceWith(c, r, a.sr, (S.p.assets[c.assetId] && S.p.assets[c.assetId].name || 'Audio') + ' ' + label.toLowerCase());
      toast(label + ' done. Undo brings the original back');
    } catch (e) { toast(label + ' failed: ' + (e && e.message || e)); } finally { done(); }
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const reduceEcho = (c, amount) => process(c, 'Echo reduction', async (a) => { const out = []; for (const ch of a.ch) { out.push(A.dereverb(ch, a.sr, amount)); await tick(); } return out; });
  const stereo = (a) => { if (a.ch.length < 2) { toast('This audio is mono, so the voice cannot be separated from the music'); return null; } if (A.stereoDepth(a.ch[0], a.ch[1]) < 0.003) { toast('Left and right are almost identical, so the voice cannot be separated'); return null; } return a.ch; };
  const vocals = (c, mode) => process(c, mode === 'isolate' ? 'Vocal isolation' : 'Vocal removal', async (a) => { const ch = stereo(a); if (!ch) return null; await tick(); return (mode === 'isolate' ? A.isolateVocals : A.removeVocals)(ch[0], ch[1], 0.7); });

  /* ---- F383: two stems from one stereo song: the voice stays in place, the music is added underneath on its own audio clip. ---- */
  async function split(c) {
    if (M.hasCurve(c) || c.rev) { toast('This works on audio without a speed curve or reverse'); return; }
    const blob = S.blobs[c.assetId]; if (!blob) { toast('Could not read this audio'); return; }
    const done = busy('Splitting voice and music\u2026'), keep = M.clone(c);
    try {
      const a = await decode(blob), ch = stereo(a); if (!ch) return; await tick();
      const name = (S.p.assets[c.assetId] && S.p.assets[c.assetId].name) || 'Audio';
      const voice = A.isolateVocals(ch[0], ch[1], 0.7); await tick(); const music = A.removeVocals(ch[0], ch[1], 0.7);
      await replaceWith(c, voice, a.sr, name + ' voice');
      const n = await U.importBlobs([{ blob: new Blob([A.wavBytes(music, a.sr)], { type: 'audio/wav' }), name: name + ' music' }], { audio: true, at: keep.start });
      const f = n && S.sel && M.findClip(S.p, S.sel); if (!f) throw new Error('the music part could not be added');
      edit(() => { const m = f.c, id = m.id, assetId = m.assetId; Object.assign(m, M.clone(keep), { id, assetId }); });
      toast('Voice and music are now two clips. Undo steps back');
    } catch (e) { toast('Split failed: ' + (e && e.message || e)); } finally { done(); }
  }

  /* ---- F360: fit music to the picture ---- */
  function fitMusic(c) {
    if (M.hasCurve(c) || c.rev) { toast('Fit works on music without a speed curve'); return; }
    const target = A.videoEnd(S.p) - c.start; if (target < 0.5) { toast('Add video or photos first, then fit the music to them'); return; }
    const asset = S.p.assets[c.assetId], full = asset && asset.dur ? asset.dur : c.in + c.dur * c.speed, avail = (full - c.in) / c.speed, plan = A.fitPlan(avail, c.in, target);
    if (!plan.length) { toast('Could not read the length of this music'); return; }
    edit(() => {
      const fade = Math.min(2, target / 4); c.dur = plan[0].dur; c.fadeOut = plan.length === 1 ? fade : c.fadeOut;
      let at = c.start + c.dur; plan.slice(1).forEach((p, i) => { const n = M.clone(c); n.id = M.uid('c'); n.start = at; n.dur = p.dur; n.in = p.in; n.fadeIn = 0; n.fadeOut = i === plan.length - 2 ? fade : 0; M.addClip(S.p, n); at += p.dur; });
    });
    toast(plan.length === 1 ? 'Music trimmed to your video with a fade out' : 'Music repeated ' + plan.length + ' times to fill your video');
  }

  /* ---- F359: cut the picture to the beat of this song ---- */
  async function montage(c) {
    if (M.hasCurve(c) || c.rev) { toast('Auto montage works on music without a speed curve'); return; }
    const main = M.mainTrack(S.p), srcs = main.clips.filter((k) => k.type === 'video' || k.type === 'image'); if (!srcs.length) { toast('Add some clips or photos to the main track first'); return; }
    const done = busy('Listening for beats…'); let pk = null; try { pk = S.blobs[c.assetId] ? await U.Store.peaks(c.assetId, S.blobs[c.assetId]) : null; } finally { done(); }
    if (!pk) { toast('Could not analyse this music'); return; }
    const beats = M.detectBeats(pk).map((b) => c.start + M.ltAt(c, b)), keys = srcs.map((k, i) => ({ key: i, type: k.type, srcDur: k.type === 'video' ? ((S.p.assets[k.assetId] && S.p.assets[k.assetId].dur) || k.in + k.dur * k.speed) : 0 }));
    const plan = A.planMontage(beats, c.start, c.start + c.dur, keys, 1); if (plan.length < 2) { toast('No clear beats found to cut on'); return; }
    edit(() => {
      main.clips = plan.map((s, i) => { const b = M.clone(srcs[s.key]); b.id = M.uid('c'); b.start = s.start; b.dur = s.dur; b.speed = s.speed * (srcs[s.key].speed || 1); if (b.type === 'video') b.in = s.in; b.tr = i ? { type: 'fade', dur: 0.15 } : null; b.fadeIn = 0; b.fadeOut = 0; return b; });
      M.tidy(S.p);
    });
    toast('Cut ' + plan.length + ' shots to the beat. Swap or trim any shot to taste');
  }

  /* ---- panel section on audio clips ---- */
  const baseVol = U.PANELS.volume.build;
  U.PANELS.volume.build = function (body) {
    baseVol.apply(this, arguments); const f = U.selClip(); if (!f || f.c.type !== 'audio') return; const c = f.c;
    const btn = (label, fn, a) => h('button', { class: 'btn', type: 'button', 'data-a': a, onclick: () => fn() }, label);
    body.append(sect ? sect('Music and picture') : null, h('div', { class: 'chips' }, btn('Fit to video length', () => fitMusic(c), 's49-fit'), btn('Auto montage to this music', () => montage(c), 's49-montage')),
      sect ? sect('Clean up and vocals') : null,
      slider ? slider('Echo reduction', 0, 1, 0.05, () => st.amount, (v) => { st.amount = v; }, (v) => Math.round(v * 100) + '%') : null,
      h('div', { class: 'chips' }, btn('Reduce echo', () => reduceEcho(c, st.amount), 's49-echo'), btn('Isolate vocals', () => vocals(c, 'isolate'), 's49-iso'), btn('Remove vocals', () => vocals(c, 'remove'), 's49-rem'), btn('Split voice and music', () => split(c), 's65-stems')),
      h('p', { class: 'mut small' }, 'Echo reduction and vocal tools use signal processing, not AI. They work best on clear speech and on stereo songs with a centred voice, and leave some traces. Undo restores the original.'));
  };
  root.EdAudioAi = { fitMusic, montage, reduceEcho, vocals, split };
})(typeof window !== 'undefined' ? window : globalThis);
