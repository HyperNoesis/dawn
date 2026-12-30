/* Rejuvini Director, the part with no screen: reads a wish, scores frames, picks the best moments, writes an
   edit plan and builds it on the timeline. A model-written plan must have the same shape and passes the same
   validate(). See docs/DIRECTOR.md. */
(function (root) {
  'use strict';
  const RATIOS = ['9:16', '16:9', '1:1', '4:5'];
  const MOTIONS = ['zoomIn', 'zoomOut', 'panL', 'panR', 'drift'];
  const TRANS = ['fade', 'black', 'white', 'zoom', 'slideL'];
  const FILTERS = ['none', 'vivid', 'warm', 'cool', 'cine', 'noir', 'fade', 'retro', 'dream', 'punch', 'sunset', 'mint', 'moody', 'pop'];
  /* shot = seconds; every = a transition on every n-th cut; move = a camera move on every n-th video shot */
  const STYLES = {
    film: { shot: 3.2, tr: 'black', every: 3, move: 2, filter: 'cine', k: 70, moods: ['cinematic'] },
    pulse: { shot: 1.4, tr: 'white', every: 4, move: 3, filter: 'punch', k: 70, moods: ['upbeat', 'electronic'] },
    memory: { shot: 3.6, tr: 'fade', every: 1, move: 1, filter: 'sunset', k: 55, moods: ['emotional', 'chill'] },
    clean: { shot: 2.6, tr: '', every: 0, move: 0, filter: 'vivid', k: 35, moods: ['happy', 'chill'] }
  };
  const LOOK_KEYS = ['warm', 'light', 'mono', 'cuts', 'title'];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const defaults = () => ({ style: 'film', ratio: '9:16', len: 30, pace: 1, cuts: 1, warm: 0, light: 0, mono: false, order: 'hook', slow: false, tail: 1, music: true, song: 0, title: '' });

  /* ---- the wish ---- */
  function readBrief(text, previous) {
    const s = Object.assign(defaults(), previous), raw = String(text || ''), hit = [];
    const set = (key, value) => { s[key] = value; if (!hit.includes(key)) hit.push(key); };
    const quoted = raw.match(/["“]([^"”]{1,60})["”]/);
    if (quoted) set('title', quoted[1].trim());
    const t = raw.toLowerCase().replace(/["“][^"”]*["”]/g, ' ');
    const has = (re) => re.test(t);

    /* the first feel named wins: "a cinematic film with an emotional ending" is a film */
    const named = [['film', /\b(cinematic|film|movie|orchestral|epic|dramatic)\b/], ['pulse', /\b(hype|energetic|sports?|viral|trailer|montage|party|action)\b/],
      ['memory', /\b(memor(y|ies)|nostalgi\w*|dreamy|wedding|birthday|emotional|romantic)\b/], ['clean', /\b(clean|simple|vlog|natural|documentary)\b/]]
      .map(([id, re]) => [id, t.search(re)]).filter((x) => x[1] >= 0).sort((a, b) => a[1] - b[1]);
    if (named.length) set('style', named[0][0]);

    const ratio = t.match(/\b(9:16|16:9|1:1|4:5)\b/);
    if (ratio) set('ratio', ratio[1]);
    else if (has(/\b(vertical|reels?|tiktok|shorts)\b/)) set('ratio', '9:16');
    else if (has(/\b(youtube video|landscape|widescreen|horizontal)\b/)) set('ratio', '16:9');
    else if (has(/\bsquare\b/)) set('ratio', '1:1');

    const mins = t.match(/(\d+(?:\.\d+)?)[\s-]*(?:minutes?|mins?)\b/), secs = t.match(/(\d{1,3})[\s-]*(?:seconds?|secs?|s)\b/);
    if (mins) set('len', clamp(Math.round(+mins[1] * 60), 5, 180));
    else if (secs) set('len', clamp(+secs[1], 5, 180));
    if (has(/\bend(ing)?\b[^.,]*\blonger\b|\blonger\b[^.,]*\bend(ing)?\b/)) set('tail', 1.8);
    else if (has(/\blonger\b/)) set('len', clamp(Math.round(s.len * 1.4), 5, 180));
    else if (has(/\bshorter\b/)) set('len', clamp(Math.round(s.len * 0.7), 5, 180));

    if (has(/\b(faster|snappier|quicker|more energy)\b/)) set('pace', clamp(s.pace * 0.75, 0.5, 2));
    else if (has(/\b(slower|calmer|relaxed|breathe|less energy)\b/)) set('pace', clamp(s.pace * 1.35, 0.5, 2));
    if (has(/\bslow[\s-]?mo(tion)?\b/)) set('slow', !has(/\b(no|without|remove)\b[^.,]*\bslow[\s-]?mo/));

    if (has(/\b(no|without|remove)( the| all)? transitions?\b/)) set('cuts', 0);
    else if (has(/\b(fewer|less) transitions?\b|\btoo many transitions\b|transitions?\b[^.]*\btoo (frequent|many|much)\b/)) set('cuts', 0.5);
    else if (has(/\bmore transitions?\b/)) set('cuts', 2);

    if (has(/\bwarm(er)?\b/)) set('warm', clamp(s.warm + 15, -40, 40));
    else if (has(/\b(cool|cold)(er)?\b/)) set('warm', clamp(s.warm - 15, -40, 40));
    if (has(/\bbright(er)?\b/)) set('light', clamp(s.light + 10, -40, 40));
    else if (has(/\bdark(er)?\b/)) set('light', clamp(s.light - 10, -40, 40));
    if (has(/\bblack (and|&) white\b|\bmonochrome\b/)) set('mono', true);
    else if (has(/\b(colou?r back|in colou?r)\b/)) set('mono', false);

    if (has(/\bchronological\b|\bin order\b/)) set('order', 'time');
    else if (has(/\b(best|strongest|breathtaking)\b[^.]*\b(first|start|open)|\b(start|open)\w*\b[^.]*\b(best|strongest|breathtaking)\b/)) set('order', 'hook');

    if (has(/\b(no|without) (music|song|soundtrack)\b/)) set('music', false);
    else if (has(/\b(change|different|another|new)\b[^.,]{0,12}\b(music|song|track|soundtrack)\b/)) { set('song', s.song + 1); set('music', true); }
    else if (has(/\badd (some )?music\b/)) set('music', true);

    return { settings: s, hit, restyleOnly: hit.length > 0 && hit.every((k) => LOOK_KEYS.includes(k)) };
  }

  /* ---- what a frame is worth ---- */
  function frame(px, w, h, previous) {
    const n = w * h, lum = new Float32Array(n); let sum = 0;
    for (let i = 0; i < n; i++) { const k = i * 4; lum[i] = (0.21 * px[k] + 0.72 * px[k + 1] + 0.07 * px[k + 2]) / 255; sum += lum[i]; }
    const light = sum / n; let dev = 0, edge = 0, move = 0;
    const cols = new Array(w).fill(0), rows = new Array(h).fill(0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; dev += (lum[i] - light) ** 2;
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        const e = Math.abs(4 * lum[i] - lum[i - 1] - lum[i + 1] - lum[i - w] - lum[i + w]);
        edge += e; cols[x] += e; rows[y] += e;
      }
      if (previous) move += Math.abs(lum[i] - previous[i]);
    }
    return { light, contrast: Math.sqrt(dev / n), sharp: edge / ((w - 2) * (h - 2)), move: previous ? move / n : 0, x: centre(cols), y: centre(rows), lum };
  }
  /* Where along one axis the detail is, 0..1. The middle value is taken off first, so even background texture
     does not pull the answer to the centre. A flat frame answers 0.5. */
  function centre(profile) {
    const inner = profile.slice(1, -1), mid = inner.slice().sort((a, b) => a - b)[inner.length >> 1];
    let total = 0, at = 0;
    inner.forEach((v, i) => { const extra = Math.max(0, v - mid); total += extra; at += extra * (i + 1.5); });
    return total > 0.5 ? at / total / profile.length : 0.5;
  }

  /* ---- scene boundaries ---- */
  const JUMP = 0.1, MIN_SHOT = 0.6;
  const change = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) n += Math.abs(a[i] - b[i]); return n / a.length; };
  /* Two sampled frames differ a lot. Halve the gap to see whether it is a cut (the jump stays) or only movement
     (the jump fades). Answers [last time of the old scene, first of the new], or null. lumAt: async (t) => lum */
  async function findCut(a, la, b, lb, lumAt) {
    while (b - a > 0.15) {
      const m = (a + b) / 2, lm = await lumAt(m);
      if (change(la, lm) >= change(lm, lb)) { b = m; lb = lm; } else { a = m; la = lm; }
    }
    return change(la, lb) > JUMP ? [a, b] : null;
  }
  /* The stretches between boundaries. cuts: [[from, to]] spans that no shot may cross. */
  function scenes(duration, cuts) {
    const out = []; let from = 0;
    (cuts || []).slice().sort((a, b) => a[0] - b[0]).forEach((c) => { if (c[0] - from >= MIN_SHOT) out.push([from, c[0]]); from = Math.max(from, c[1]); });
    if (duration - from >= MIN_SHOT) out.push([from, duration]);
    return out.length ? out : [[0, duration]];       // cuts everywhere: no scene is long enough to hold a shot
  }
  function score(f) {
    if (f.light < 0.06 || f.light > 0.97) return 0;                    // black or blown out
    const exposure = 1 - Math.min(1, Math.abs(f.light - 0.5) * 2);
    const move = f.move < 0.2 ? Math.min(1, f.move / 0.06) : 0.4;      // some life, not a whip pan
    return 0.45 * Math.min(1, f.sharp / 0.2) + 0.25 * exposure + 0.15 * Math.min(1, f.contrast / 0.25) + 0.15 * move;
  }

  /* Frames to look at in one video: one every 0.75 s, up to 40. With many videos they share a budget, so a
     big batch still finishes quickly on a phone. */
  const sampleCount = (duration, videos) => Math.max(4, Math.min(40, Math.max(8, Math.floor(240 / Math.max(1, videos))), Math.round(duration / 0.75)));

  /* The best non-overlapping stretches of one video, best first, each inside one scene. samples: [{ t, score }] */
  function windows(samples, duration, length, max, cuts) {
    const split = !!(cuts && cuts.length), all = [];
    scenes(duration, cuts).forEach(([lo, hi]) => {
      const here = samples.filter((q) => q.t >= lo && q.t <= hi);
      if (hi - lo <= length + 0.05) {                  // the whole scene is one shot; a short one counts for less
        all.push({ in: lo, dur: hi - lo, lo, hi, score: mean(here) * (split ? 0.6 + 0.4 * Math.min(1, (hi - lo) / length) : 1) });
        return;
      }
      (here.length ? here : [{ t: (lo + hi) / 2, score: 0.5 }]).forEach((p) => {
        const start = clamp(p.t - length / 2, lo, hi - length);
        const inside = here.filter((q) => q.t >= start && q.t <= start + length);
        all.push({ in: start, dur: length, lo, hi, score: inside.length ? mean(inside) : p.score });
      });
    });
    all.sort((a, b) => b.score - a.score || a.in - b.in);
    const out = [];
    for (const c of all) { if (out.length >= max) break; if (out.every((o) => c.in + c.dur <= o.in + 0.01 || c.in >= o.in + o.dur - 0.01)) out.push(c); }
    return out;
  }
  /* The point of interest of one shot: the middle answer of the frames inside it. */
  function aimOf(samples, from, to) {
    const known = (samples || []).filter((q) => q.x >= 0 && q.y >= 0);
    if (!known.length) return null;
    let inside = known.filter((q) => q.t >= from && q.t <= to);
    if (!inside.length) inside = [known.reduce((a, b) => (Math.abs(b.t - (from + to) / 2) < Math.abs(a.t - (from + to) / 2) ? b : a))];
    const median = (k) => { const v = inside.map((q) => q[k]).sort((a, b) => a - b); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; };
    return { x: median('x'), y: median('y') };
  }
  const mean = (list) => (list.length ? list.reduce((n, p) => n + p.score, 0) / list.length : 0.5);

  /* ---- the plan. media: [{ assetId, kind: 'video'|'image', dur, samples }] · beats: seconds in the song ---- */
  function plan(settings, media, beats) {
    const s = Object.assign(defaults(), settings), style = STYLES[s.style] || STYLES.film;
    const shot = clamp(style.shot * s.pace, 0.6, 8), want = Math.max(1, Math.round(s.len / shot));
    const per = media.map((m, src) => (m.kind === 'video'
      ? windows(m.samples || [], m.dur, shot, want, m.cuts).map((c) => Object.assign({ src }, c))
      : [{ src, in: 0, dur: shot, score: mean(m.samples || []) }]));
    const byScore = (a, b) => b.score - a.score;
    /* every file gets a place first, then the next best moments */
    const pick = per.map((l) => l[0]).filter(Boolean).sort(byScore).concat(per.flatMap((l) => l.slice(1)).sort(byScore)).slice(0, want);
    pick.sort((a, b) => a.src - b.src || a.in - b.in);
    if (s.order === 'hook' && pick.length > 2) {
      let best = 0; pick.forEach((c, i) => { if (c.score > pick[best].score) best = i; });
      pick.unshift(pick.splice(best, 1)[0]);
    }
    const hold = clamp(s.len / (pick.length * shot || 1), 1, 1.6);      // little material: hold each shot longer
    const every = !s.cuts || !style.every ? (s.cuts > 1 ? 2 : 0) : Math.max(1, Math.round(style.every / s.cuts));
    let at = 0;
    const shots = pick.map((c, i) => {
      const m = media[c.src], video = m.kind === 'video';
      const speed = s.slow && video && i % 4 === 0 ? 0.5 : 1;
      let dur = (video ? c.dur : shot) * hold * (i === pick.length - 1 ? s.tail : 1), from = c.in;
      const max = video ? (c.hi - c.lo) / speed : 15;        // never past the end of the scene
      dur = Math.min(dur, max);
      /* land the cut on a hit in the song when one is close */
      let beat = null;
      (beats || []).forEach((b) => { if (beat === null || Math.abs(b - at - dur) < Math.abs(beat - at - dur)) beat = b; });
      if (beat !== null && Math.abs(beat - at - dur) <= shot * 0.35 && beat - at >= 0.6 && beat - at <= max) dur = beat - at;
      if (video) from = clamp(from, c.lo, Math.max(c.lo, c.hi - dur * speed));
      at += dur;
      const motion = !video ? MOTIONS[i % MOTIONS.length] : (style.move && i % style.move === 0 ? MOTIONS[(i / style.move) % MOTIONS.length] : null);
      return { src: c.src, in: from, dur, speed, motion, aim: aimOf(m.samples, video ? from : 0, video ? from + dur * speed : 0), tr: i && every && i % every === 0 ? (style.tr || 'fade') : null };
    });
    return { v: 1, ratio: s.ratio, shots, look: lookOf(s), title: s.title };
  }
  function lookOf(settings) {
    const s = Object.assign(defaults(), settings), style = STYLES[s.style] || STYLES.film;
    return { filter: s.mono ? 'noir' : style.filter, k: s.mono ? 100 : style.k, te: s.warm, br: s.light };
  }

  /* Only real operations on real footage survive. */
  function validate(p, media) {
    if (!p || p.v !== 1 || !Array.isArray(p.shots)) return null;
    const shots = p.shots.slice(0, 200).map((c) => {
      const m = c && media[c.src]; if (!m) return null;
      const video = m.kind === 'video', speed = video ? clamp(+c.speed || 1, 0.25, 4) : 1;
      const from = video ? clamp(+c.in || 0, 0, Math.max(0, m.dur - 0.3)) : 0;
      const dur = clamp(+c.dur || 0, 0.3, video ? Math.max(0.3, (m.dur - from) / speed) : 15);
      const aim = c.aim && Number.isFinite(c.aim.x) && Number.isFinite(c.aim.y) ? { x: clamp(c.aim.x, 0, 1), y: clamp(c.aim.y, 0, 1) } : null;
      return { src: c.src, in: from, dur, speed, aim, motion: MOTIONS.includes(c.motion) ? c.motion : null, tr: TRANS.includes(c.tr) ? c.tr : null };
    }).filter(Boolean);
    if (!shots.length) return null;
    const look = p.look || {};
    return { v: 1, ratio: RATIOS.includes(p.ratio) ? p.ratio : '9:16', shots, title: String(p.title || '').slice(0, 60).trim(),
      look: { filter: FILTERS.includes(look.filter) ? look.filter : 'none', k: clamp(+look.k || 0, 0, 100), te: clamp(+look.te || 0, -100, 100), br: clamp(+look.br || 0, -100, 100) } };
  }

  /* ---- the executor ---- */
  const dress = (clip, look) => {
    clip.filter = { id: look.filter, k: look.k };
    clip.adj = Object.assign({}, clip.adj, { te: look.te, br: look.br });
  };
  function addTitle(M, p, words, total) {
    p.tracks.forEach((t) => { t.clips = t.clips.filter((c) => !(c.directed && c.type === 'text')); });
    if (!words) return;
    const title = M.textClip(0, words, { size: 40, stroke: '#000000', strokeW: 4 });
    title.dur = Math.min(3, total); title.tf.y = -0.3; title.directed = true;
    M.addClip(p, title);
  }
  /* music: { assetId, dur, duck } or null. Replaces the main track; the person's own extra layers stay. */
  function build(M, p, made, media, music) {
    p.tracks.forEach((t) => { t.clips = t.clips.filter((c) => !c.directed); });
    const main = M.mainTrack(p);
    p.ratio = made.ratio;
    let at = 0;
    main.clips = made.shots.map((shot) => {
      const m = media[shot.src];
      const c = M.baseClip({ type: m.kind, assetId: m.assetId, start: at, dur: shot.dur, in: shot.in, speed: shot.speed, fit: 'fill', directed: true });
      dress(c, made.look);
      if (shot.tr) c.tr = { type: shot.tr, dur: Math.min(0.5, shot.dur / 3) };
      if (shot.motion) M.applyKfPreset(c, shot.motion);
      if (shot.aim && m.w > 0 && m.h > 0) c.aim = { x: shot.aim.x, y: shot.aim.y, src: m.w / m.h, ratio: null };
      at += shot.dur;
      return c;
    });
    if (main.clips.length) { main.clips[0].fadeIn = 0.3; main.clips[main.clips.length - 1].fadeOut = 0.5; }
    if (music) M.addClip(p, M.baseClip({ type: 'audio', assetId: music.assetId, start: 0, dur: Math.min(at, music.dur), vol: 0.85,
      duck: music.duck ? 0.6 : 0, fadeOut: Math.min(1.5, at / 4), directed: true }));
    addTitle(M, p, made.title, at);
    M.tidy(p);
    return at;
  }
  /* colour, transitions and title only: cuts made by hand are kept */
  function restyle(M, p, settings) {
    const s = Object.assign(defaults(), settings), style = STYLES[s.style] || STYLES.film, look = lookOf(s);
    const clips = M.mainTrack(p).clips;
    const every = !s.cuts || !style.every ? (s.cuts > 1 ? 2 : 0) : Math.max(1, Math.round(style.every / s.cuts));
    clips.forEach((c, i) => {
      if (c.type !== 'video' && c.type !== 'image') return;
      dress(c, look);
      c.tr = i && every && i % every === 0 ? { type: style.tr || 'fade', dur: Math.min(0.5, c.dur / 3) } : null;
    });
    addTitle(M, p, s.title, clips.reduce((n, c) => Math.max(n, c.start + c.dur), 0));
    M.tidy(p);
  }

  const api = { STYLES, RATIOS, LOOK_KEYS, defaults, readBrief, frame, score, sampleCount, JUMP, change, findCut, scenes, windows, aimOf, plan, lookOf, validate, build, restyle };
  root.EdDirectLogic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
