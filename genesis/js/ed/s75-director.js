/* Rejuvini Director, on screen: a few pieces to tap and a wand. Footage is measured here on the device;
   nothing is uploaded. The thinking is in s75-director-logic.js. */
(function (root) {
  'use strict';
  const U = root.EdUI, D = root.EdDirectLogic, d = root.document;
  if (!U || !D || !d) return;
  const S = U.S, M = U.M, h = U.h;
  const PIECES = [['film', 'Film', '🎬'], ['pulse', 'Pulse', '⚡'], ['memory', 'Memory', '🌅'], ['clean', 'Clean', '✨']];
  const LENGTHS = [15, 30, 60];
  const measured = new Map();
  let draft = null, draftFor = '';

  const wait = (el, ev, ms) => new Promise((ok) => { const done = () => { clearTimeout(t); ok(); }, t = setTimeout(done, ms || 5000); el.addEventListener(ev, done, { once: true }); });
  const picture = () => M.mainTrack(S.p).clips.filter((c) => (c.type === 'video' || c.type === 'image') && S.p.assets[c.assetId] && !c.freeze);
  const settings = () => {
    if (draftFor !== S.p.id || !draft) { draftFor = S.p.id; draft = Object.assign(D.defaults(), { ratio: D.RATIOS.includes(S.p.ratio) ? S.p.ratio : '9:16' }, S.p.director && S.p.director.settings); }
    return draft;
  };

  /* The footage to cut from: what is on the timeline now, plus what an earlier pass left out.
     A file that was used and has since been removed by hand stays removed. */
  function sources() {
    const kept = (S.p.director && S.p.director.sources) || [], used = (S.p.director && S.p.director.used) || [];
    const now = picture().map((c) => c.assetId);
    return Array.from(new Set(kept.concat(now))).filter((id) => S.p.assets[id] && S.blobs[id] && (now.includes(id) || !used.includes(id)))
      .map((id) => ({ assetId: id, kind: S.p.assets[id].kind === 'image' ? 'image' : 'video', dur: Number(S.p.assets[id].dur) || 3 }));
  }

  async function measure(src) {
    if (measured.has(src.assetId)) return measured.get(src.assetId);
    const size = 48, cv = d.createElement('canvas'); cv.width = cv.height = size;
    const g = cv.getContext('2d', { willReadFrequently: true }), url = URL.createObjectURL(S.blobs[src.assetId]), samples = [];
    let previous = null;
    const take = (el, t) => { g.drawImage(el, 0, 0, size, size); const f = D.frame(g.getImageData(0, 0, size, size).data, size, size, previous); previous = f.lum; samples.push({ t, score: D.score(f) }); };
    try {
      if (src.kind === 'image') { const img = new Image(); const ready = wait(img, 'load'); img.src = url; await ready; take(img, 0); }
      else {
        const v = d.createElement('video'); v.muted = true; v.preload = 'auto';
        const ready = wait(v, 'loadeddata', 8000); v.src = url; await ready;
        const n = Math.max(4, Math.min(40, Math.round(src.dur / 0.75)));
        for (let i = 0; i < n; i++) { const t = src.dur * (i + 0.5) / n, seeked = wait(v, 'seeked', 3000); v.currentTime = t; await seeked; take(v, t); }
        v.removeAttribute('src'); v.load();
      }
    } catch (_) { /* an unreadable file still gets a place, with an average score */ } finally { URL.revokeObjectURL(url); }
    measured.set(src.assetId, samples);
    return samples;
  }
  const peaksOf = async (assetId) => { try { return await U.Store.peaks(assetId, S.blobs[assetId]); } catch (_) { return null; } };
  const audible = async (src) => { if (src.kind !== 'video') return false; const pk = await peaksOf(src.assetId); return !!pk && pk.length > 0 && Array.prototype.reduce.call(pk, (n, v) => n + Math.abs(v), 0) / pk.length > 0.04; };

  /* A built-in CC0 track in the style's mood, so the finished video needs no credit. */
  async function soundtrack(st) {
    const L = root.EdMusicLogic; if (!L || !st.music) return null;
    const moods = (D.STYLES[st.style] || D.STYLES.film).moods, found = [];
    for (const mood of moods) (await L.searchTracks('', mood, 0)).forEach((t) => { if (t.provider === 'Genesis') found.push(t); });
    if (!found.length) return null;
    const track = found[st.song % found.length];
    const known = (S.p.director && S.p.director.tracks) || {};
    let assetId = known[track.id];
    if (!assetId || !S.p.assets[assetId] || !S.blobs[assetId]) {
      const file = await L.downloadTrack(track);
      if (!await U.importBlobs([{ blob: file.blob, name: file.name }], { audio: true, at: 0 })) return null;
      const clip = S.sel && M.findClip(S.p, S.sel); if (!clip) return null;
      assetId = clip.c.assetId; M.removeClip(S.p, clip.c.id); S.sel = null;
      S.p.assets[assetId].music = { provider: 'Genesis', providerId: String(track.providerId), title: track.title, artist: track.artist, licence: 'CC0', addedAt: Date.now() };
    }
    const pk = await peaksOf(assetId);
    return { assetId, id: track.id, dur: Number(S.p.assets[assetId].dur) || track.duration || 60, beats: pk ? M.detectBeats(pk) : [] };
  }

  /* One pass. Everything it does is a single Undo. */
  async function direct(words) {
    const read = D.readBrief(words, settings()), st = read.settings;
    draft = st;
    const before = M.snap(S.p), depth = S.hist.u.length;
    const finish = () => { S.hist.u.length = Math.min(S.hist.u.length, depth); S.hist.push(before); S.sel = null; U.changed(); U.fitStage(); U.seekTo(0); };
    const prior = S.p.director;
    if (prior && words && read.restyleOnly) {
      D.restyle(M, S.p, st);
      S.p.director = Object.assign({}, prior, { settings: st });
      finish(); return true;
    }
    const list = sources(); if (!list.length) return false;
    const done = U.busy('');
    try {
      for (const src of list) src.samples = await measure(src);
      const music = await soundtrack(st);
      const made = D.validate(D.plan(st, list, music ? music.beats : []), list);
      if (!made) return false;
      if (music) { for (const src of list) if (await audible(src)) { music.duck = true; break; } }
      D.build(M, S.p, made, list, music);
      S.p.director = { settings: st, sources: list.map((s) => s.assetId), used: Array.from(new Set(made.shots.map((s) => list[s.src].assetId))),
        tracks: Object.assign({}, prior && prior.tracks, music ? { [music.id]: music.assetId } : {}) };
      finish(); return true;
    } finally { done(); }
  }

  /* ---- the pieces ---- */
  const addFootage = () => {
    const input = h('input', { type: 'file', accept: 'video/*,image/*', multiple: true, hidden: true });
    input.addEventListener('change', async () => { const files = [...input.files]; input.remove(); if (!files.length) return; await U.importBlobs(files.map((f) => ({ blob: f, name: f.name })), {}); U.openTool('director'); });
    d.body.append(input); input.click();
  };
  function row(cls, items, chosen, pick) {
    const box = h('div', { class: 'dr-row ' + cls, role: 'radiogroup' });
    items.forEach(([value, label, inside]) => {
      const b = h('button', { type: 'button', class: 'dr-piece', role: 'radio', 'data-v': value, 'aria-label': label, 'aria-checked': String(value === chosen) }, inside);
      b.addEventListener('click', () => { box.querySelectorAll('.dr-piece').forEach((n) => n.setAttribute('aria-checked', String(n === b))); pick(value); });
      box.append(b);
    });
    return box;
  }

  U.PANELS.director = {
    title: 'Direct', keep: true,
    build(body) {
      const st = settings();
      if (!sources().length) {
        const add = h('button', { type: 'button', class: 'dr-add', 'aria-label': 'Add photos and videos' }, U.I('plus', 34));
        add.addEventListener('click', addFootage);
        body.append(h('div', { class: 'dr' }, add));
        return;
      }
      const say = h('input', { type: 'text', class: 'dr-say', maxlength: 400, placeholder: 'Say it…', 'aria-label': 'Describe the edit', autocomplete: 'off' });
      const go = h('button', { type: 'button', class: 'dr-go', 'data-act': 'direct', 'aria-label': 'Direct' }, U.I('wand', 28));
      const run = async () => {
        if (go.disabled) return; go.disabled = true;
        try { if (await direct(say.value.trim())) { U.closeTool(); U.toast('Done · ↶ to go back'); } else U.toast('Add photos or videos first'); }
        catch (e) { U.toast((e && e.message) || 'That did not work. Try again.'); }
        finally { go.disabled = false; }
      };
      go.addEventListener('click', run);
      say.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
      body.append(h('div', { class: 'dr' },
        row('dr-styles', PIECES.map(([id, name, glyph]) => [id, name, [h('i', { 'aria-hidden': 'true' }, glyph), h('small', null, name)]]), st.style, (v) => { settings().style = v; }),
        row('dr-shapes', D.RATIOS.map((r) => [r, r, h('b', { style: 'aspect-ratio:' + r.replace(':', '/') })]), st.ratio, (v) => { settings().ratio = v; }),
        row('dr-lengths', LENGTHS.map((n) => [n, n + ' seconds', String(n)]), st.len, (v) => { settings().len = v; }),
        h('div', { class: 'dr-last' }, say, go)));
    }
  };

  const ROOT = U.kit && U.kit.ROOT;
  if (ROOT && !ROOT.some((r) => r[0] === 'director')) ROOT.unshift(['director', 'Direct', 'wand']);
  if (S.p && U.renderTools) U.renderTools();
  root.EdDirect = { direct, sources };
})(typeof window !== 'undefined' ? window : globalThis);
