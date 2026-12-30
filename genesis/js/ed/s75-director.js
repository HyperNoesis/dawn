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
  const MEASURE = 2;                                 // bump when the way a frame is measured changes
  const STOPPED = { name: 'AbortError' };
  let draft = null, draftFor = '', running = false;

  /* true when the event arrived, false when it timed out */
  const wait = (el, ev, ms) => new Promise((ok) => { const done = (fired) => { clearTimeout(t); ok(fired); }, t = setTimeout(() => done(false), ms || 5000); el.addEventListener(ev, () => done(true), { once: true }); });
  const check = (signal) => { if (signal.aborted) throw STOPPED; };
  /* lets Cancel cut a slow wait short. Only for work that does not touch the project. */
  const until = (signal, promise) => new Promise((ok, no) => {
    if (signal.aborted) { no(STOPPED); return; }
    const stop = () => no(STOPPED); signal.addEventListener('abort', stop, { once: true });
    promise.then(ok, no).finally(() => signal.removeEventListener('abort', stop));
  });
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
      .map((id) => ({ assetId: id, kind: S.p.assets[id].kind === 'image' ? 'image' : 'video', dur: Number(S.p.assets[id].dur) || 3, w: S.p.assets[id].w, h: S.p.assets[id].h }));
  }

  /* What was measured is saved on the asset, so it survives a reload. Assets are outside Undo. */
  function saved(assetId) {
    const m = S.p.assets[assetId] && S.p.assets[assetId].measure;
    return m && m.v === MEASURE && Array.isArray(m.s) && m.s.length ? { samples: m.s.map((p) => ({ t: p[0], score: p[1], x: p[2], y: p[3] })), cuts: m.c || [] } : null;
  }
  const known = (assetId) => saved(assetId) || measured.get(assetId);
  const stepsFor = (src, videos) => (known(src.assetId) || src.kind === 'image' ? 1 : D.sampleCount(src.dur, videos));

  /* Answers { samples, cuts } */
  async function measure(src, videos, signal, tick) {
    check(signal);
    const ready = known(src.assetId);
    if (ready) { tick(1); return ready; }
    const size = 48, cv = d.createElement('canvas'); cv.width = cv.height = size;
    const g = cv.getContext('2d', { willReadFrequently: true }), url = URL.createObjectURL(S.blobs[src.assetId]), samples = [], lums = [], cuts = [];
    let video = null, clean = true;
    const look = (el, previous) => { g.drawImage(el, 0, 0, size, size); return D.frame(g.getImageData(0, 0, size, size).data, size, size, previous); };
    const take = (el, t) => { const f = look(el, lums[lums.length - 1]); lums.push(f.lum); samples.push({ t, score: D.score(f), x: f.x, y: f.y }); tick(1); };
    try {
      if (src.kind === 'image') { const img = new Image(); const loaded = wait(img, 'load'); img.src = url; clean = await until(signal, loaded); take(img, 0); }
      else {
        const v = video = d.createElement('video'); v.muted = true; v.preload = 'auto';
        const loaded = wait(v, 'loadeddata', 8000); v.src = url; clean = await until(signal, loaded);
        const seek = async (t) => { const seeked = wait(v, 'seeked', 3000); v.currentTime = t; if (!await until(signal, seeked)) clean = false; };
        const lumAt = async (t) => { await seek(t); return look(v).lum; };
        const n = D.sampleCount(src.dur, videos);
        for (let i = 0; i < n; i++) { const t = src.dur * (i + 0.5) / n; await seek(t); take(v, t); }
        /* boundaries: the ends are looked at too, so a cut near the start or finish is not missed */
        const first = Math.min(0.05, samples[0].t / 2), last = Math.max(src.dur - 0.1, samples[n - 1].t);
        const times = [first].concat(samples.map((p) => p.t), last), seen = [await lumAt(first)].concat(lums, [await lumAt(last)]);
        const jumps = [];
        for (let i = 1; i < times.length; i++) { const by = D.change(seen[i - 1], seen[i]); if (by > D.JUMP) jumps.push({ i, by }); }
        jumps.sort((a, b) => b.by - a.by);
        const most = Math.max(2, Math.min(12, Math.floor(48 / Math.max(1, videos))));
        for (let k = 0; k < jumps.length; k++) {
          const i = jumps[k].i;
          if (k < most) { const found = await D.findCut(times[i - 1], seen[i - 1], times[i], seen[i], lumAt); if (found) cuts.push(found); }
          else if (jumps[k].by > D.JUMP * 2) cuts.push([times[i - 1], times[i]]);       // no time to narrow it: keep clear of the whole gap
        }
      }
    } catch (e) { if (e === STOPPED) throw e; clean = false; /* an unreadable file still gets a place, with an average score */ }
    finally { if (video) { video.removeAttribute('src'); video.load(); } URL.revokeObjectURL(url); }
    const result = { samples, cuts };
    measured.set(src.assetId, result);
    /* a file that stalled is not saved, so a later session measures it again */
    if (clean && samples.length) {
      const r = (v) => +v.toFixed(3);
      S.p.assets[src.assetId].measure = { v: MEASURE, s: samples.map((p) => [r(p.t), r(p.score), r(p.x), r(p.y)]), c: cuts.map((c) => c.map(r)) };
      U.queueSave();
    }
    return result;
  }
  const peaksOf = async (assetId) => { try { return await U.Store.peaks(assetId, S.blobs[assetId]); } catch (_) { return null; } };
  const audible = async (src) => { if (src.kind !== 'video') return false; const pk = await peaksOf(src.assetId); return !!pk && pk.length > 0 && Array.prototype.reduce.call(pk, (n, v) => n + Math.abs(v), 0) / pk.length > 0.04; };

  /* A built-in CC0 track in the style's mood, so the finished video needs no credit. */
  async function soundtrack(st, signal) {
    const L = root.EdMusicLogic; if (!L || !st.music) return null;
    const moods = (D.STYLES[st.style] || D.STYLES.film).moods, found = [];
    for (const mood of moods) (await until(signal, L.searchTracks('', mood, 0))).forEach((t) => { if (t.provider === 'Genesis') found.push(t); });
    if (!found.length) return null;
    const track = found[st.song % found.length];
    const known = (S.p.director && S.p.director.tracks) || {};
    let assetId = known[track.id];
    if (!assetId || !S.p.assets[assetId] || !S.blobs[assetId]) {
      const file = await until(signal, L.downloadTrack(track));
      if (!await U.importBlobs([{ blob: file.blob, name: file.name }], { audio: true, at: 0 })) return null;
      const clip = S.sel && M.findClip(S.p, S.sel); if (!clip) return null;
      assetId = clip.c.assetId; M.removeClip(S.p, clip.c.id); S.sel = null;
      S.p.assets[assetId].music = { provider: 'Genesis', providerId: String(track.providerId), title: track.title, artist: track.artist, licence: 'CC0', addedAt: Date.now() };
    }
    const pk = await peaksOf(assetId);
    return { assetId, id: track.id, dur: Number(S.p.assets[assetId].dur) || track.duration || 60, beats: pk ? M.detectBeats(pk) : [] };
  }

  /* A ring that fills, with a cross in the middle. No words, no numbers. */
  function ring(cancel) {
    const fill = h('i', { class: 'dr-ring', role: 'progressbar', 'aria-label': 'Directing', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' });
    const stop = h('button', { type: 'button', class: 'dr-stop', 'data-act': 'direct-cancel', 'aria-label': 'Cancel' }, U.I('x', 26));
    const m = U.modal([h('div', { class: 'dr-wait' }, fill, stop)], { lock: true });
    const press = () => { stop.disabled = true; cancel(); };
    stop.addEventListener('click', press);
    stop.addEventListener('keydown', (e) => { if (e.key === 'Escape') press(); });
    stop.focus();
    let shown = 0;
    return { close: m.close, set: (part) => { shown = Math.max(shown, Math.min(1, part)); fill.style.setProperty('--p', shown); fill.setAttribute('aria-valuenow', String(Math.round(shown * 100))); } };
  }

  /* One pass. Everything it does is a single Undo. Cancel, or a failure, puts the project back as it was.
     Returns true when done, false with nothing to cut, 'stopped' after Cancel. */
  async function direct(words) {
    if (running) return 'stopped';
    const read = D.readBrief(words, settings()), st = read.settings;
    draft = st;
    const before = M.snap(S.p), depth = S.hist.u.length, undoWas = S.hist.u.slice(), redoWas = S.hist.r.slice(), selWas = S.sel;
    const finish = () => { S.hist.u.length = Math.min(S.hist.u.length, depth); S.hist.push(before); S.sel = null; U.changed(); U.fitStage(); U.seekTo(0); };
    const prior = S.p.director;
    if (prior && words && read.restyleOnly) {
      D.restyle(M, S.p, st);
      S.p.director = Object.assign({}, prior, { settings: st });
      finish(); return true;
    }
    const list = sources(); if (!list.length) return false;
    const had = new Set(Object.keys(S.p.assets));
    /* take back anything the pass added along the way (the soundtrack) */
    const revert = () => {
      const added = Object.keys(S.p.assets).filter((id) => !had.has(id));
      if (!added.length && M.snap(S.p) === before) return;
      added.forEach((id) => { delete S.p.assets[id]; delete S.blobs[id]; Promise.resolve(U.Store.delMedia(id)).catch(() => {}); });
      M.restore(S.p, before); S.hist.u = undoWas; S.hist.r = redoWas; S.sel = selWas; U.changed(); U.fitStage();
    };
    const control = new AbortController(), signal = control.signal;
    const shown = ring(() => control.abort());
    const videos = list.filter((src) => src.kind === 'video').length;
    const extra = 4, total = list.reduce((n, src) => n + stepsFor(src, videos), 0) + extra;
    let steps = 0;
    const tick = (n) => { steps += n; shown.set(steps / total); };
    let built = false;
    running = true;
    try {
      for (const src of list) Object.assign(src, await measure(src, videos, signal, tick));
      const music = await soundtrack(st, signal); tick(extra - 1);
      check(signal);
      const made = D.validate(D.plan(st, list, music ? music.beats : []), list);
      if (!made) return false;
      if (music) { for (const src of list) if (await until(signal, audible(src))) { music.duck = true; break; } }
      check(signal);
      D.build(M, S.p, made, list, music);
      S.p.director = { settings: st, sources: list.map((s) => s.assetId), used: Array.from(new Set(made.shots.map((s) => list[s.src].assetId))),
        tracks: Object.assign({}, prior && prior.tracks, music ? { [music.id]: music.assetId } : {}) };
      built = true; tick(1);
      finish(); return true;
    } catch (e) {
      if (e === STOPPED) return 'stopped';
      throw e;
    } finally { if (!built) revert(); running = false; shown.close(); }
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
        try {
          const done = await direct(say.value.trim());
          if (done === 'stopped') { U.openTool('director'); U.toast('Stopped'); }
          else if (done) { U.closeTool(); U.toast('Done · ↶ to go back'); }
          else U.toast('Add photos or videos first');
        }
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
