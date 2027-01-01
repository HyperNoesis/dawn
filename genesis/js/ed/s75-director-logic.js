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
    film: { shot: 3.2, tr: 'black', every: 3, move: 2, filter: 'cine', k: 70, moods: ['cinematic'], cap: 'classic' },
    pulse: { shot: 1.4, tr: 'white', every: 4, move: 3, filter: 'punch', k: 70, moods: ['upbeat', 'electronic'], cap: 'bold' },
    memory: { shot: 3.6, tr: 'fade', every: 1, move: 1, filter: 'sunset', k: 55, moods: ['emotional', 'chill'], cap: 'gold' },
    clean: { shot: 2.6, tr: '', every: 0, move: 0, filter: 'vivid', k: 35, moods: ['happy', 'chill'], cap: 'minimal' }
  };
  const LOOK_KEYS = ['warm', 'light', 'mono', 'cuts', 'title', 'captions'];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const defaults = () => ({ style: 'film', ratio: '9:16', len: 30, pace: 1, cuts: 1, warm: 0, light: 0, mono: false, order: 'hook', slow: false, tail: 1, music: true, song: 0, title: '', captions: true });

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

    if (has(/\b(no|without|remove|hide)( the| any)? (captions?|subtitles?)\b/)) set('captions', false);
    else if (has(/\b(captions?|subtitles?)\b/)) set('captions', true);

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
  const median = (list) => { const v = list.slice().sort((a, b) => a - b); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; };
  /* The point of interest of one shot: the middle answer of the frames inside it. */
  function aimOf(samples, from, to) {
    const known = (samples || []).filter((q) => q.x >= 0 && q.y >= 0);
    if (!known.length) return null;
    let inside = known.filter((q) => q.t >= from && q.t <= to);
    if (!inside.length) inside = [known.reduce((a, b) => (Math.abs(b.t - (from + to) / 2) < Math.abs(a.t - (from + to) / 2) ? b : a))];
    return { x: median(inside.map((q) => q.x)), y: median(inside.map((q) => q.y)) };
  }
  const mean = (list) => (list.length ? list.reduce((n, p) => n + p.score, 0) / list.length : 0.5);

  /* ---- following. lums: square frames (size x size, 0..1) taken evenly through one shot. What stays put is the
     background; what differs from it is the subject. Answers [{ p: 0..1 of the shot, x, y: 0..1 of the source }],
     or null when there is nothing safe to follow: a moving camera, nothing moving, or several things at once. */
  function follow(lums, size) {
    const n = lums.length, N = size * size; if (n < 4) return null;
    const back = new Float32Array(N), column = new Array(n);
    for (let i = 0; i < N; i++) { for (let k = 0; k < n; k++) column[k] = lums[k][i]; back[i] = median(column); }
    const found = [];
    for (const lum of lums) {
      let count = 0, total = 0, x = 0, y = 0, xx = 0, yy = 0;
      for (let i = 0; i < N; i++) {
        const w = Math.abs(lum[i] - back[i]) - 0.08; if (w <= 0) continue;
        const u = (i % size + 0.5) / size, v = (Math.floor(i / size) + 0.5) / size;
        count++; total += w; x += w * u; y += w * v; xx += w * u * u; yy += w * v * v;
      }
      if (count > N * 0.3) return null;                          // the whole picture changed: the camera or the light moved
      if (count < N * 0.006) { found.push(null); continue; }
      x /= total; y /= total;
      found.push(Math.sqrt(Math.max(0, xx / total - x * x)) > 0.22 || Math.sqrt(Math.max(0, yy / total - y * y)) > 0.3 ? null : { x, y });
    }
    const seen = found.map((q, i) => (q ? i : -1)).filter((i) => i >= 0);
    if (seen.length < n * 0.7) return null;
    const filled = found.map((q, i) => q || found[seen.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a))]);
    for (let i = 1; i < n; i++) if (Math.abs(filled[i].x - filled[i - 1].x) > 0.35 || Math.abs(filled[i].y - filled[i - 1].y) > 0.35) return null;
    const soft = filled.map((q, i) => {                          // the ends keep their place, the middle loses its jitter
      const a = filled[i - 1], b = filled[i + 1];
      return { p: i / (n - 1), x: a && b ? (a.x + 2 * q.x + b.x) / 4 : q.x, y: a && b ? (a.y + 2 * q.y + b.y) / 4 : q.y };
    });
    const span = (k) => Math.max(...soft.map((q) => q[k])) - Math.min(...soft.map((q) => q[k]));
    return span('x') >= 0.08 || span('y') >= 0.08 ? soft : null;
  }

  /* ---- seeing. A file may carry seen: [{ t, q: 0-10, keep, x, y, what }], a model's notes on some of its moments. ---- */
  const SHEET = 8, SHEETS = 3;            // moments in one picture, pictures in one edit
  const UNSEEN = 0.45;                    // what a moment nobody looked at is taken to be worth
  const shotOf = (settings) => { const s = Object.assign(defaults(), settings), style = STYLES[s.style] || STYLES.film; return clamp(style.shot * s.pace, 0.6, 8); };
  const reachOf = (shot) => Math.max(0.75, shot / 2);
  const between = (cuts, a, b) => (cuts || []).some((c) => { const m = (c[0] + c[1]) / 2; return m > Math.min(a, b) && m < Math.max(a, b); });
  /* the note that speaks for time t: the nearest one in reach, from the same scene */
  function noteAt(m, t, reach) {
    let best = null;
    (m.seen || []).forEach((n) => { if (Math.abs(n.t - t) <= reach && (!best || Math.abs(n.t - t) < Math.abs(best.t - t)) && !between(m.cuts, t, n.t)) best = n; });
    return best;
  }
  /* Which moments to show. Up to `most` are shared out: every file gets one first, then longer files get more.
     What a file was already shown counts towards its share, so a second pass sends little or nothing. Within a
     file the picks are spread across its length, so a dull-looking moment has its chance too. Answers [{ src, t }]. */
  function choose(media, shot, most) {
    const reach = reachOf(shot);
    const files = media.map((m, src) => {
      const all = (m.kind === 'video' ? windows(m.samples || [], m.dur, shot, 200, m.cuts).map((w) => ({ t: w.in + w.dur / 2, score: w.score }))
        : [{ t: 0, score: mean(m.samples || []) }]).filter((c) => c.score > 0);          // black needs no second opinion
      return { src, all, share: 0, best: Math.max(0, ...all.map((c) => c.score)), seen: (m.seen || []).map((n) => n.t), left: all.filter((c) => !noteAt(m, c.t, reach)) };
    });
    for (let room = most || SHEET * SHEETS; room > 0; room--) {
      let f = null, need = -1;
      files.forEach((file) => {
        if (file.share >= file.all.length) return;
        const n = file.share ? Math.sqrt(file.all.length) / (file.share + 1) : 100 + file.best;
        if (n > need) { need = n; f = file; }
      });
      if (!f) break;
      f.share++;
    }
    const out = [];
    files.forEach((f) => {
      const known = f.seen.slice();
      for (let n = f.share - f.seen.length; n > 0 && f.left.length; n--) {
        const far = f.left.map((c) => (known.length ? Math.min(...known.map((t) => Math.abs(t - c.t))) : 0)), widest = Math.max(...far) || 1;
        const worth = f.left.map((c, i) => (known.length ? 0.4 * c.score + 0.6 * far[i] / widest : c.score));
        const c = f.left.splice(worth.indexOf(Math.max(...worth)), 1)[0];
        known.push(c.t); out.push({ src: f.src, t: c.t });
      }
    });
    return out.sort((a, b) => a.src - b.src || a.t - b.t);
  }
  /* A model's answer about `count` numbered tiles, cut down to what can be used. */
  function notes(reply, count) {
    const list = Array.isArray(reply) ? reply : reply && reply.moments;
    if (!Array.isArray(list)) return [];
    const num = (v) => (v === null || v === '' || typeof v === 'boolean' ? NaN : Number(v));
    const unit = (v) => { const n = num(v); return n >= 0 && n <= 1 ? n : null; };
    const out = [], had = new Set();
    list.forEach((e) => {
      const n = e ? num(e.n) : NaN, q = e ? num(e.q) : NaN;
      if (!Number.isInteger(n) || n < 1 || n > count || had.has(n) || !Number.isFinite(q)) return;
      had.add(n);
      out.push({ n, q: clamp(q, 0, 10), keep: e.keep !== false && e.keep !== 'false', x: unit(e.x), y: unit(e.y),
        what: String(e.what || '').toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) });
    });
    return out;
  }
  /* a point given inside a square tile, moved onto the picture drawn in it at from..from+size */
  const onPicture = (v, from, size) => (v === null ? null : clamp((v - from) / size, 0, 1));
  /* Half what the numbers say, half what was seen. Further from a note than its reach, the nearest one in the
     same scene still counts for most of it, or a sharp unseen stretch of a dull scene would beat everything.
     Sharpness must not rescue what was seen to be dull (3 or less); an unusable moment drops out of the running. */
  function weigh(m, reach) {
    return (m.samples || []).map((p) => {
      const near = noteAt(m, p.t, reach), far = near ? null : noteAt(m, p.t, Infinity), n = near || (far && far.keep ? far : null);
      const seen = near ? near.q / 10 : n ? 0.7 * n.q / 10 + 0.3 * UNSEEN : UNSEEN;
      const score = p.score > 0 ? 0.5 * p.score + 0.5 * seen : 0;
      return Object.assign({}, p, { score: score * (!n ? 1 : !n.keep ? 0.25 : n.q <= 3 ? 0.8 : 1) });
    });
  }
  const words = (s) => String(s || '').split(' ').filter((w) => w.length > 2 && !['the', 'and', 'with'].includes(w));
  /* two notes about much the same thing: half their words or more are shared */
  const alike = (a, b) => { const x = words(a), y = words(b), both = x.filter((w) => y.includes(w)).length; return both > 0 && both * 2 >= new Set(x.concat(y)).size; };
  /* where the model saw the subject, in the part of the file a shot shows */
  function seenAim(m, from, to, reach) {
    const placed = (n) => !!n && n.keep && n.x !== null && n.y !== null && n.x >= 0 && n.y >= 0;
    let inside = (m.seen || []).filter((n) => placed(n) && n.t >= from && n.t <= to);
    if (!inside.length) { const n = noteAt(m, (from + to) / 2, reach); if (placed(n)) inside = [n]; }
    return inside.length ? { x: median(inside.map((n) => n.x)), y: median(inside.map((n) => n.y)) } : null;
  }

  /* ---- the plan. media: [{ assetId, kind: 'video'|'image', dur, samples, seen }] · beats: seconds in the song ---- */
  /* ---- listening ---- */
  /* words: [{ text, start, end }] in seconds of the file. A shot may start or end on a word's edge, never inside it. */
  const EDGE = 0.002, PAUSE = 0.6, SENTENCE = 9, LEAD = 0.12, TRAIL = 0.22;

  /* What was heard, cleaned up: real words only (not "[Music]"), in order, none overlapping, all inside the file. */
  function spoken(words, duration) {
    const out = []; let tag = 0;
    (words || []).map((w) => ({ text: String((w && w.text) || '').trim(), start: Math.max(0, +(w && w.start)), end: Math.min(duration, +(w && w.end)) }))
      .filter((w) => w.end > w.start).sort((a, b) => a.start - b.start).forEach((w) => {
        if (/^[[(]/.test(w.text)) tag = 6;                             // a sound written as words; give up on it after six
        if (tag) { tag = /[\])][.,!?]*$/.test(w.text) ? 0 : tag - 1; return; }
        if (!/[\p{L}\p{N}]/u.test(w.text) || /[♪*]/.test(w.text)) return;
        const last = out[out.length - 1];
        if (last && w.start < last.start + 0.02) { last.text += ' ' + w.text; last.end = Math.max(last.end, w.end); return; }
        if (last && w.start < last.end) last.end = w.start;
        out.push(w);
      });
    return out;
  }
  /* Sentences: a new one after a full stop or a pause. A very long one is broken at its biggest breath. */
  function phrases(words) {
    const out = []; let cur = [];
    const add = (list) => {
      const a = list[0].start, b = list[list.length - 1].end;
      if (list.length < 2 || b - a <= SENTENCE) { out.push({ start: a, end: b }); return; }
      let best = 1, worth = -Infinity;
      for (let i = 1; i < list.length; i++) {
        const v = 4 * (list[i].start - list[i - 1].end) + (/[,;:]$/.test(list[i - 1].text) ? 0.5 : 0) - Math.abs(list[i].start - (a + b) / 2) / (b - a);
        if (v > worth) { worth = v; best = i; }
      }
      add(list.slice(0, best)); add(list.slice(best));
    };
    words.forEach((w) => {
      const last = cur[cur.length - 1];
      if (last && (w.start - last.end > PAUSE || /[.!?…]["'”’]?$/.test(last.text))) { add(cur); cur = []; }
      cur.push(w);
    });
    if (cur.length) add(cur);
    return out;
  }
  /* Is this a file where someone is talking, and not just a shout over the action? */
  const talking = (words, duration) => words.length >= 4 && (words.length >= 25 || phrases(words).reduce((n, p) => n + p.end - p.start, 0) >= duration * 0.35);

  /* Shots for talk: whole sentences with a breath either side, and the long silences left out. Best first. */
  function talk(samples, duration, length, words, cuts) {
    const list = phrases(words), out = [];
    for (let i = 0, j = 0; i < list.length; i = j + 1) {
      j = i;                                            // short sentences said one after another stay together
      while (j + 1 < list.length && list[j + 1].start - list[j].end <= PAUSE && list[j + 1].end - list[i].start <= length * 1.5) j++;
      const a = list[i].start, b = list[j].end;
      const before = i ? list[i - 1].end : 0, after = j + 1 < list.length ? list[j + 1].start : duration;
      let from = a - Math.min(LEAD, (a - before) * 0.4), to = b + Math.min(TRAIL, (after - b) * 0.6);
      (cuts || []).forEach(([c0, c1]) => { if (c1 <= a && c1 > from) from = c1; if (c0 >= b && c0 < to) to = c0; });
      if (to - from < MIN_SHOT) { to = Math.min(after, from + MIN_SHOT); from = Math.max(before, to - MIN_SHOT); }
      if (to - from < 0.3) continue;
      const inside = samples.filter((q) => q.t >= from && q.t <= to);
      out.push({ in: from, dur: to - from, lo: from, hi: to, said: true, score: 0.3 + (inside.length ? mean(inside) : 0.5) });
    }
    return out.sort((a, b) => b.score - a.score || a.in - b.in);
  }
  const overlaps = (words, from, to) => words.some((w) => w.start < to - EDGE && w.end > from + EDGE);
  const within = (words, t) => words.find((w) => t > w.start + EDGE && t < w.end - EDGE);
  /* Edges in the middle of a word move outward, so the word is kept whole. */
  function quiet(words, from, to) {
    const a = within(words, from), b = within(words, to);
    return [a ? a.start : from, b ? b.end : to];
  }

  const heardIn = (media) => media.map((m) => (m.kind === 'video' ? spoken(m.words, m.dur) : []));

  function plan(settings, media, beats) {
    const s = Object.assign(defaults(), settings), style = STYLES[s.style] || STYLES.film;
    const shot = shotOf(s), want = Math.max(1, Math.round(s.len / shot));
    const sighted = media.some((m) => m.seen && m.seen.length), reach = reachOf(shot);
    const speech = heardIn(media);
    const per = media.map((m, src) => {
      const samples = sighted ? weigh(m, reach) : m.samples || [];
      const said = talking(speech[src], m.dur) ? talk(samples, m.dur, shot, speech[src], m.cuts) : [];
      const list = m.kind !== 'video' ? [{ src, in: 0, dur: shot, score: mean(samples) }]
        : (said.length ? said : windows(samples, m.dur, shot, sighted ? want * 3 : want, m.cuts)).map((c) => Object.assign({ src }, c));
      if (sighted) list.forEach((c) => { const n = noteAt(m, m.kind === 'video' ? c.in + c.dur / 2 : 0, reach); c.what = n ? n.what : ''; c.junk = !!n && !n.keep; });
      return list;
    });
    /* unusable moments are left out, unless too little else would remain */
    const talky = per.some((l) => l.some((c) => c.said));
    const lenOf = (c) => (media[c.src].kind === 'video' ? c.dur : shot);
    const good = per.reduce((n, l) => n + l.filter((c) => !c.junk).reduce((t, c) => t + (talky ? lenOf(c) : shot), 0), 0);
    const lists = good * 1.6 >= s.len * 0.6 ? per.map((l) => l.filter((c) => !c.junk)) : per;
    const byScore = (a, b) => b.score - a.score;
    /* every file gets a place first, then the next best moments; the same thing again counts for less */
    /* sentences differ in length, so talk is filled by time and everything else by the number of shots */
    const pick = []; let total = 0;
    const full = () => (talky ? total >= s.len - 0.5 : pick.length >= want);
    const take = (c) => { if (full() || (talky && pick.length && total + lenOf(c) > s.len * 1.15)) return false; pick.push(c); total += lenOf(c); return true; };
    lists.map((l) => l[0]).filter(Boolean).sort(byScore).forEach(take);
    const rest = lists.flatMap((l) => l.slice(1)).sort(byScore);
    /* capped, so that footage full of one good thing never loses to something dull */
    const again = rest.map((c) => (sighted ? pick.filter((o) => alike(o.what, c.what)).length : 0));
    while (!full() && rest.length) {
      const worth = rest.map((c, i) => c.score - 0.1 * Math.min(2, again[i]));
      const at = worth.indexOf(Math.max(...worth)), next = rest.splice(at, 1)[0];
      again.splice(at, 1);
      if (take(next) && sighted) rest.forEach((c, i) => { if (alike(next.what, c.what)) again[i]++; });
    }
    pick.sort((a, b) => a.src - b.src || a.in - b.in);
    if (s.order === 'hook' && pick.length > 2) {
      let best = -1; pick.forEach((c, i) => { if (!c.said && (best < 0 || c.score > pick[best].score)) best = i; });   // talk keeps its order
      if (best > 0) pick.unshift(pick.splice(best, 1)[0]);
    }
    const hold = clamp(s.len / ((talky ? total : pick.length * shot) || 1), 1, 1.6);      // little material: hold each shot longer
    return { v: 1, ratio: s.ratio, shots: shotsOf(s, pick, media, beats, hold), look: lookOf(s), title: s.title };
  }
  /* Chosen moments [{ src, in, dur, lo, hi }] given their speed, camera move, crop, transition and length.
     Talk ('said') keeps the edges its words gave it. */
  function shotsOf(s, pick, media, beats, hold) {
    const style = STYLES[s.style] || STYLES.film, shot = shotOf(s), reach = reachOf(shot), speech = heardIn(media);
    const every = !s.cuts || !style.every ? (s.cuts > 1 ? 2 : 0) : Math.max(1, Math.round(style.every / s.cuts));
    let at = 0;
    const made = pick.map((c, i) => {
      const m = media[c.src], video = m.kind === 'video', heard = speech[c.src], last = i === pick.length - 1;
      const speed = s.slow && video && i % 4 === 0 && !overlaps(heard, c.in, c.in + c.dur) ? 0.5 : 1;   // no slow talk
      let dur = c.dur * hold * (last ? s.tail : 1), from = c.in;
      if (c.said) {                                          // the words decide the edges; a long ending only takes silence
        const next = heard.find((w) => w.start >= c.in + c.dur - EDGE);
        dur = c.dur + (last ? Math.max(0, Math.min(c.dur * (s.tail - 1), (next ? next.start : m.dur) - c.in - c.dur)) : 0);
      } else {
        const max = video ? (c.hi - c.lo) / speed : 15;        // never past the end of the scene
        dur = Math.min(dur, max);
        /* land the cut on a hit in the song when one is close */
        let beat = null;
        (beats || []).forEach((b) => { if (beat === null || Math.abs(b - at - dur) < Math.abs(beat - at - dur)) beat = b; });
        if (beat !== null && Math.abs(beat - at - dur) <= shot * 0.35 && beat - at >= 0.6 && beat - at <= max) dur = beat - at;
        if (video) from = clamp(from, c.lo, Math.max(c.lo, c.hi - dur * speed));
        if (heard.length) { const [a, b] = quiet(heard, from, from + dur * speed); from = a; dur = (b - a) / speed; }
      }
      at += dur;
      const motion = !video ? MOTIONS[i % MOTIONS.length] : (style.move && i % style.move === 0 ? MOTIONS[(i / style.move) % MOTIONS.length] : null);
      return { src: c.src, in: from, dur, speed, motion, aim: seenAim(m, video ? from : 0, video ? from + dur * speed : 0, reach) || aimOf(m.samples, video ? from : 0, video ? from + dur * speed : 0), tr: i && every && i % every === 0 ? (style.tr || 'fade') : null };
    });
    /* two shots of the same talk never say the same thing twice */
    const shots = made.filter((c, i) => {
      if (!speech[c.src].length) return true;
      let from = c.in, to = c.in + c.dur * c.speed;
      made.slice(0, i).forEach((o) => {
        const a = o.in, b = o.in + o.dur * o.speed;
        if (o.src !== c.src || o.dropped || from >= b - EDGE || to <= a + EDGE) return;
        if (from >= a) from = b; else to = a;
      });
      c.dropped = to - from < 0.3;
      if (!c.dropped) { c.in = from; c.dur = (to - from) / c.speed; }
      return !c.dropped;
    });
    shots.forEach((c, i) => { const o = shots[i - 1]; if (o && o.src === c.src && Math.abs(o.in + o.dur * o.speed - c.in) < 0.05) c.tr = null; });   // nothing was cut here
    return shots;
  }
  /* the same, for moments a model chose: its order and lengths stand */
  function planFrom(settings, chosen, media, beats) {
    const s = Object.assign(defaults(), settings);
    return { v: 1, ratio: s.ratio, shots: shotsOf(s, chosen, media, beats, 1), look: lookOf(s), title: s.title };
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
      let from = video ? clamp(+c.in || 0, 0, Math.max(0, m.dur - 0.3)) : 0;
      let dur = clamp(+c.dur || 0, 0.3, video ? Math.max(0.3, (m.dur - from) / speed) : 15);
      const heard = video && m.words ? spoken(m.words, m.dur) : [];      // whoever made the plan, no cut lands inside a word
      if (heard.length) { const [a, b] = quiet(heard, from, from + dur * speed); from = a; dur = (b - a) / speed; }
      const aim = c.aim && Number.isFinite(c.aim.x) && Number.isFinite(c.aim.y) ? { x: clamp(c.aim.x, 0, 1), y: clamp(c.aim.y, 0, 1) } : null;
      return { src: c.src, in: from, dur, speed, aim, motion: MOTIONS.includes(c.motion) ? c.motion : null, tr: TRANS.includes(c.tr) ? c.tr : null };
    }).filter(Boolean);
    if (!shots.length) return null;
    const look = p.look || {};
    return { v: 1, ratio: RATIOS.includes(p.ratio) ? p.ratio : '9:16', shots, title: String(p.title || '').slice(0, 60).trim(),
      look: { filter: FILTERS.includes(look.filter) ? look.filter : 'none', k: clamp(+look.k || 0, 0, 100), te: clamp(+look.te || 0, -100, 100), br: clamp(+look.br || 0, -100, 100) } };
  }

  /* ---- say anything: words the phone cannot read go to a model as text. No pictures, no files. ---- */
  const tenth = (v) => Math.round((+v || 0) * 10) / 10;
  const number = (v) => (v === null || v === '' || typeof v === 'boolean' ? NaN : Number(v));
  const PLAIN = /^(clean|film|movie|party|action|birthday|wedding|warm|warmer|cool|cold|bright|dark|music|song|video|videos|photo|photos|seconds?|best|first|last|slow|fast|faster|slower|shot|shots)$/;
  /* the sentence names something seen in the footage, which the local reader cannot act on */
  function namesSeen(text, media) {
    const said = new Set(String(text || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !PLAIN.test(w)));
    return media.some((m) => (m.seen || []).some((n) => words(n.what).some((w) => said.has(w))));
  }
  /* media[i].seen is only there when the person lets the Director see, so the notes only go then */
  function question(text, settings, media) {
    const s = Object.assign(defaults(), settings);
    const files = media.slice(0, 60).map((m, i) => {
      const seen = (m.seen || []).filter((n) => n.keep !== false && n.what).slice(0, 12).map((n) => tenth(n.t) + 's ' + n.what + ' ' + Math.round(n.q) + '/10');
      return i + ': ' + (m.kind === 'video' ? 'video ' + tenth(m.dur) + 's' : 'photo') + (seen.length ? ' | ' + seen.join(', ') : '');
    });
    return 'Someone is having their footage cut into a short video and typed this about what they want: ' + JSON.stringify(String(text).slice(0, 400)) + '\n'
      + 'Their footage, one line per file (number: kind and length, then any moments seen as second, what, quality):\n<data>\n' + files.join('\n') + '\n</data>\n'
      + 'Settings now: ' + JSON.stringify({ style: s.style, ratio: s.ratio, len: s.len, pace: s.pace, cuts: s.cuts, warm: s.warm, light: s.light, mono: s.mono, order: s.order, slow: s.slow, music: s.music }) + '\n'
      + 'Reply {"settings":{},"plan":{"shots":[{"src":0,"in":0,"dur":2}]}}. Turn their words, feelings included, into settings, and give only the ones that change: '
      + 'style "film"|"pulse" (fast, energetic)|"memory" (soft, emotional)|"clean"; ratio "9:16"|"16:9"|"1:1"|"4:5"; len seconds 5 to 180; pace 0.5 (quick cuts) to 2 (slow); '
      + 'cuts 0 (no transitions) to 2 (many); warm and light -40 to 40; mono, slow (slow motion), music true or false; newSong true for a different song; '
      + 'order "hook" (best first) or "time"; tail 1 to 1.8 (a longer ending); title, only words they gave to put on screen.\n'
      + 'Give plan only when they ask for certain moments, an order, or something left out: src is the file number, in the second the shot starts, dur its seconds. Otherwise leave plan out.';
  }
  /* A model's shot list cut down to what the footage can do: real files, each shot inside one scene, no moment
     twice, no longer altogether than was asked. Null when nothing is left. */
  function modelShots(list, settings, media) {
    if (!Array.isArray(list)) return null;
    const s = Object.assign(defaults(), settings), shot = shotOf(s), most = Math.min(180, s.len * 1.25), out = [];
    let total = 0;
    list.slice(0, 200).forEach((c) => {
      const src = c ? number(c.src) : NaN, m = Number.isInteger(src) ? media[src] : null;
      if (!m || most - total < 0.5) return;
      if (m.kind !== 'video') {
        if (out.some((o) => o.src === src)) return;
        const dur = Math.min(clamp(number(c.dur) || shot, 0.6, 8), most - total);
        out.push({ src, in: 0, dur }); total += dur;
        return;
      }
      const at = clamp(number(c.in) || 0, 0, m.dur), spans = scenes(m.dur, m.cuts);
      const [lo, hi] = spans.find((p) => at < p[1]) || spans[spans.length - 1];
      const dur = Math.min(clamp(number(c.dur) || shot, 0.6, 15), hi - lo, most - total), from = clamp(at, lo, Math.max(lo, hi - dur));
      if (dur < 0.3 || out.some((o) => o.src === src && from < o.in + o.dur - 0.05 && from + dur > o.in + 0.05)) return;
      out.push({ src, in: from, dur, lo, hi }); total += dur;
    });
    return out.length ? out : null;
  }
  /* What the model answered, kept only where it makes sense. Answers { settings, changed, shots } or null. */
  function readAnswer(reply, text, previous, media) {
    if (!reply || typeof reply !== 'object') return null;
    const base = Object.assign(defaults(), previous), given = reply.settings && typeof reply.settings === 'object' ? reply.settings : {};
    const s = Object.assign({}, base);
    const within = (key, lo, hi, whole) => { const n = number(given[key]); if (Number.isFinite(n)) s[key] = clamp(whole ? Math.round(n) : n, lo, hi); };
    const one = (key, list) => { if (list.includes(given[key])) s[key] = given[key]; };
    one('style', Object.keys(STYLES)); one('ratio', RATIOS); one('order', ['hook', 'time']);
    within('len', 5, 180, true); within('pace', 0.5, 2); within('cuts', 0, 2); within('warm', -40, 40, true); within('light', -40, 40, true); within('tail', 1, 1.8);
    ['mono', 'slow', 'music'].forEach((key) => { if (typeof given[key] === 'boolean') s[key] = given[key]; });
    if (given.newSong === true) { s.song = base.song + 1; s.music = true; }
    /* words on screen are only ever the person's own */
    const title = typeof given.title === 'string' ? given.title.trim().slice(0, 60) : '';
    const wanted = /\b(title|titled|call|called|name|named|text|write|caption|say|says|saying|put)\b/i.test(text);
    if (title && wanted && String(text).toLowerCase().includes(title.toLowerCase())) s.title = title;
    const changed = Object.keys(s).filter((k) => s[k] !== base[k]);
    const shots = modelShots(reply.plan && reply.plan.shots, s, media);
    return changed.length || shots ? { settings: s, changed, shots } : null;
  }
  /* Three takes on one wish. What was asked for stays; only what was left open is varied. */
  function variants(settings, asked) {
    const s = Object.assign(defaults(), settings), had = asked || [];
    const other = (change) => Object.assign({}, s, change);
    if (!had.includes('style') && !s.mine) return [s].concat(Object.keys(STYLES).filter((id) => id !== s.style).slice(0, 2).map((style) => other({ style })));
    return [s, other({ pace: clamp(s.pace * 0.65, 0.5, 2) }), other({ pace: clamp(s.pace * 1.5, 0.5, 2), order: had.includes('order') ? s.order : 'time' })];
  }

  /* ---- your style: the pieces as they are, plus a font, a colour and a logo, kept as one more piece ---- */
  const MINE_KEYS = ['style', 'ratio', 'len', 'pace', 'cuts', 'warm', 'light', 'mono', 'order', 'slow', 'tail', 'music', 'captions'];
  const RANGE = { len: [5, 180], pace: [0.5, 2], cuts: [0, 2], warm: [-40, 40], light: [-40, 40], tail: [1, 1.8] };
  function keepStyle(settings, brand) {
    const s = Object.assign(defaults(), settings), b = brand || {};
    return { v: 1, settings: MINE_KEYS.reduce((o, k) => Object.assign(o, { [k]: s[k] }), {}), font: String(b.font || '').slice(0, 200),
      color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '', logo: /^data:image\//.test(b.logo) ? b.logo : '' };
  }
  /* what tapping that piece gives. Null when nothing usable was saved. */
  function useStyle(saved, previous) {
    if (!saved || saved.v !== 1 || !saved.settings) return null;
    const out = defaults(), was = saved.settings, now = previous || {};
    MINE_KEYS.forEach((k) => { if (typeof was[k] === typeof out[k]) out[k] = RANGE[k] ? clamp(was[k], RANGE[k][0], RANGE[k][1]) : was[k]; });
    if (!STYLES[out.style]) out.style = 'film';
    if (!RATIOS.includes(out.ratio)) out.ratio = '9:16';
    return Object.assign(out, { title: now.title || '', song: now.song || 0, mine: true, brand: { font: saved.font || '', color: saved.color || '' } });
  }
  /* leaving it for a built-in piece: its look goes with it, the shape and length on screen stay */
  function dropStyle(settings, style) {
    const s = Object.assign(defaults(), settings);
    return s.mine ? Object.assign(defaults(), { style, ratio: s.ratio, len: s.len, title: s.title, song: s.song }) : Object.assign(s, { style });
  }
  /* the saved font, colour and logo, on what the Director itself made. brand: { font, color, logo: assetId } */
  function brandIt(M, p, brand, total) {
    p.tracks.forEach((t) => { t.clips = t.clips.filter((c) => !(c.directed && c.brandLogo)); });
    if (!brand) return;
    const look = {};
    if (brand.font) look.font = brand.font;
    if (brand.color) look.color = brand.color;
    p.tracks.forEach((t) => t.clips.forEach((c) => { if (c.directed && c.type === 'text') { Object.assign(c.text, look); c.branded = !!brand.font; } }));
    if (!brand.logo || !(total > 0)) return;
    const c = M.baseClip({ type: 'image', assetId: brand.logo, start: 0, dur: total, directed: true, brandLogo: true });
    c.tf = Object.assign({}, c.tf, { s: 0.2, x: 0.36, y: -0.4 });
    M.addClip(p, c, { overlay: true });
  }

  /* ---- the executor ---- */
  const dress = (clip, look) => {
    clip.filter = { id: look.filter, k: look.k };
    clip.adj = Object.assign({}, clip.adj, { te: look.te, br: look.br });
  };
  function addTitle(M, p, words, total) {
    p.tracks.forEach((t) => { t.clips = t.clips.filter((c) => !(c.directed && c.type === 'text' && !c.cap)); });
    if (!words) return;
    const title = M.textClip(0, words, { size: 40, stroke: '#000000', strokeW: 4 });
    title.dur = Math.min(3, total); title.tf.y = -0.3; title.directed = true;
    M.addClip(p, title);
  }
  /* Captions from the same words the cuts were made with. C is EdCaptions. */
  function caption(M, C, p, media, style) {
    const lines = [];
    M.mainTrack(p).clips.forEach((c) => {
      const m = c.type === 'video' && media.find((x) => x.assetId === c.assetId); if (!m || !m.words) return;
      const heard = spoken(m.words, Number(m.dur) || Infinity); if (heard.length < 3) return;   // one stray word is usually noise
      const here = heard.filter((w) => (w.start + w.end) / 2 > c.in && (w.start + w.end) / 2 < c.in + c.dur * c.speed);
      const grouped = C.group(here);
      /* a line that runs over by one word takes a second one with it, so no word is left on its own */
      grouped.forEach((line, i) => {
        const before = grouped[i - 1], last = before && before.words[before.words.length - 1];
        if (!last || line.words.length !== 1 || before.words.length < 3 || line.words[0].start - last.end > 0.3 || /[.!?…]$/.test(last.text)) return;
        line.words.unshift(before.words.pop()); line.start = last.start; before.end = Math.min(before.end, last.start - 0.02);
        [before, line].forEach((l) => { l.text = l.words.map((x) => x.text).join(' '); });
      });
      lines.push(...C.place(c, grouped, style));
    });
    lines.forEach((c) => { c.directed = true; M.addClip(p, c); });
    return lines.length;
  }
  /* music: { assetId, dur, duck } or null. Replaces the main track; the person's own extra layers stay. */
  function build(M, p, made, media, music, C, style, brand) {
    const main = M.mainTrack(p), old = new Set(main.clips.map((c) => c.id));
    const talks = (s) => !!s && overlaps(spoken(media[s.src].words, media[s.src].dur), s.in, s.in + s.dur * s.speed);
    /* captions of the shots being replaced go with them */
    const stale = C && media.some((m) => m.words && m.words.length);
    p.tracks.forEach((t) => { t.clips = t.clips.filter((c) => !c.directed && !(stale && c.cap && old.has(c.cap))); });
    p.ratio = made.ratio;
    let at = 0;
    main.clips = made.shots.map((shot) => {
      const m = media[shot.src];
      const c = M.baseClip({ type: m.kind, assetId: m.assetId, start: at, dur: shot.dur, in: shot.in, speed: shot.speed, fit: 'fill', directed: true });
      dress(c, made.look);
      if (shot.tr) c.tr = { type: shot.tr, dur: Math.min(0.5, shot.dur / 3) };
      const moving = shot.path && m.w > 0 && m.h > 0;
      if (shot.motion && !moving) M.applyKfPreset(c, shot.motion);            // following is movement enough
      if (moving) M.followClip(p, c, shot.path, m.w / m.h);
      else if (shot.aim && m.w > 0 && m.h > 0) c.aim = { x: shot.aim.x, y: shot.aim.y, src: m.w / m.h, ratio: null };
      at += shot.dur;
      return c;
    });
    /* short fades where someone is talking, so the first and last word are heard */
    if (main.clips.length) { main.clips[0].fadeIn = talks(made.shots[0]) ? 0.1 : 0.3; main.clips[main.clips.length - 1].fadeOut = talks(made.shots[made.shots.length - 1]) ? 0.2 : 0.5; }
    if (music) M.addClip(p, M.baseClip({ type: 'audio', assetId: music.assetId, start: 0, dur: Math.min(at, music.dur), vol: 0.85,
      duck: music.duck ? 0.6 : 0, fadeOut: Math.min(1.5, at / 4), directed: true }));
    addTitle(M, p, made.title, at);
    if (C) caption(M, C, p, media, style);
    brandIt(M, p, brand, at);
    M.tidy(p);
    return at;
  }
  /* colour, transitions and title only: cuts made by hand are kept */
  function restyle(M, p, settings, media, C, brand) {
    const s = Object.assign(defaults(), settings), style = STYLES[s.style] || STYLES.film, look = lookOf(s);
    const clips = M.mainTrack(p).clips;
    const every = !s.cuts || !style.every ? (s.cuts > 1 ? 2 : 0) : Math.max(1, Math.round(style.every / s.cuts));
    clips.forEach((c, i) => {
      if (c.type !== 'video' && c.type !== 'image') return;
      dress(c, look);
      c.tr = i && every && i % every === 0 ? { type: style.tr || 'fade', dur: Math.min(0.5, c.dur / 3) } : null;
    });
    addTitle(M, p, s.title, clips.reduce((n, c) => Math.max(n, c.start + c.dur), 0));
    if (!s.captions) p.tracks.forEach((t) => { t.clips = t.clips.filter((c) => !(c.directed && c.cap)); });
    else if (C) {
      const ours = p.tracks.flatMap((t) => t.clips).filter((c) => c.cap);
      if (!ours.length) caption(M, C, p, media || [], style.cap);
      else ours.forEach((c) => {
        if (!c.directed) return;
        if (c.branded) { c.text = Object.assign({}, c.text, { font: M.FONTS[0][1] }); delete c.branded; }
        C.applyStyle(c, C.styleOf(style.cap));                                                   // words fixed by hand stay
      });
    }
    brandIt(M, p, brand, clips.reduce((n, c) => Math.max(n, c.start + c.dur), 0));
    M.tidy(p);
  }

  const api = { STYLES, RATIOS, LOOK_KEYS, defaults, readBrief, frame, score, sampleCount, JUMP, change, findCut, scenes, windows, aimOf, follow, SHEET, SHEETS, shotOf, noteAt, choose, notes, onPicture, weigh, alike, spoken, phrases, talking, talk, quiet, caption, plan, planFrom, lookOf, validate, namesSeen, question, modelShots, readAnswer, variants, keepStyle, useStyle, dropStyle, build, restyle };
  root.EdDirectLogic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
