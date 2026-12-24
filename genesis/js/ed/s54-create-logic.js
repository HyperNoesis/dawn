/* Step 3.20, the logic (controls: s54-create.js). Rejuvini AI: everything here is pure and runs in Node tests.
   It does the real work ON THE DEVICE: finding short clips, grouping retakes, trimming dead air and ums, scoring thumbnail frames, writing a plain draft post.
   Claude (through the AI gateway) is only ever asked to improve a choice, never to be the only way to get one. Prompts keep the person's words inside tags,
   and every reply is checked here before anything uses it. Words are [{ text, start, end }] in SOURCE seconds, the same shape the caption engine saves. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
  const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 4000);
  const tok = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}']+/gu, '');
  const FILLER = /^(um+|uh+|uhm+|er+|erm|ah+|hmm+|mm+)$/i;
  const STOP = new Set('a about above after again all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its just like me more most my no nor not now of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who why will with would you your yours gonna wanna really actually basically literally thing things know got get going go yeah okay right well one'.split(' '));
  const fmt = (t) => { t = Math.max(0, Math.round(t)); const m = Math.floor(t / 60), s = t % 60; return m + ':' + String(s).padStart(2, '0'); };

  /* ---------- words and sentences ---------- */
  function cleanWords(words) {
    return (words || []).map((w) => ({ text: String(w && w.text != null ? w.text : '').trim(), start: +(w && w.start), end: +(w && w.end) }))
      .filter((w) => w.text && isFinite(w.start) && isFinite(w.end)).map((w) => (w.end < w.start ? { text: w.text, start: w.start, end: w.start + 0.2 } : w)).sort((a, b) => a.start - b.start);
  }
  /* A sentence ends on . ! ? , on a pause over `gap` seconds, or when it runs past `maxWords`. i0..i1 are word indexes, inclusive. */
  function sentences(words, o) {
    o = Object.assign({ gap: 0.8, maxWords: 45 }, o || {}); const out = []; let i0 = 0;
    const flush = (i1) => { const a = words[i0], b = words[i1]; out.push({ i0, i1, start: a.start, end: b.end, n: i1 - i0 + 1, text: words.slice(i0, i1 + 1).map((w) => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1') }); i0 = i1 + 1; };
    for (let i = 0; i < words.length; i++) {
      const w = words[i], nx = words[i + 1];
      if (!nx || /[.!?…]["')\]]*$/.test(w.text) || nx.start - w.end > o.gap || i - i0 + 1 >= o.maxWords) flush(i);
    }
    return out;
  }
  const fillersIn = (words, i0, i1) => { let n = 0; for (let i = i0; i <= i1; i++) if (FILLER.test(tok(words[i].text))) n++; return n; };
  const pausesIn = (words, i0, i1, min) => { let s = 0; for (let i = i0 + 1; i <= i1; i++) { const g = words[i].start - words[i - 1].end; if (g > min) s += g; } return s; };
  const rate = (words, i0, i1) => { const span = words[i1].end - words[i0].start - pausesIn(words, i0, i1, 0.4); return (i1 - i0 + 1) / Math.max(0.5, span); };
  const paceScore = (r) => (r >= 2 && r <= 3.6 ? 1 : r < 2 ? clamp((r - 1) / 1, 0, 1) : clamp((5 - r) / 1.4, 0, 1));
  const stutters = (words, i0, i1) => { let n = 0; for (let i = i0 + 1; i <= i1; i++) { const a = tok(words[i].text), b = tok(words[i - 1].text); if (a && a === b && a.length > 1) n++; } return n; };

  /* ---------- 1. shorts ---------- */
  const HOOK_OPEN = /^(how|why|what|when|where|who|stop|never|don'?t|nobody|no one|everyone|most people|here'?s|here is|the (biggest|best|worst|one|only|real|first|secret|truth|mistake|reason)|imagine|picture this|if you|you (need|should|can|won'?t|have to)|did you|have you|i (was|got|just|used|learned|found|made|lost|spent)|let me)\b/i;
  const WEAK_LEAD = /^(and|so|but|because|then|also|which|that|this|it|they|he|she|those|these|or|yeah|right|okay|ok|well|anyway)\b/i;
  const PAYOFF = /\b(that'?s why|which means|the point is|bottom line|remember|and that'?s|in short|the result|that'?s how|that'?s the)\b/i;
  function hookOf(text) {
    const t = String(text || '').trim(), n = t.split(/\s+/).length; let h = 0.35;
    if (/\?\s*$/.test(t)) h = 0.9; else if (HOOK_OPEN.test(t)) h = 0.75;
    if (/\d/.test(t)) h += 0.08; if (n <= 14) h += 0.07; else if (n > 28) h -= 0.12;
    if (WEAK_LEAD.test(t)) h -= 0.45;
    return clamp(h, 0, 1);
  }
  function titleOf(text, max) {
    let t = String(text || '').replace(/[.!?…\s]+$/, '').trim(); max = max || 60;
    if (t.length > max) { t = t.slice(0, max + 1); const k = t.lastIndexOf(' '); t = (k > max * 0.5 ? t.slice(0, k) : t.slice(0, max)).replace(/[,;:\s]+$/, ''); }
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function scoreWindow(ws, ss, s, e, o) {
    const i0 = ss[s].i0, i1 = ss[e].i1, a = ss[s].start, b = ss[e].end, dur = b - a, first = ss[s].text, last = ss[e].text, n = i1 - i0 + 1, cnt = e - s + 1;
    const hook = hookOf(first);
    let closure = /[.!?…]["')\]]*$/.test(last.trim()) ? 0.85 : 0.45; if (/\b(and|but|so|because|or|then)\W*$/i.test(last)) closure = 0.1; if (PAYOFF.test(last)) closure = Math.min(1, closure + 0.15);
    const pace = paceScore(rate(ws, i0, i1)), dens = clamp(1 - (pausesIn(ws, i0, i1, 0.5) / dur) * 2.2, 0, 1), cl = clamp(1 - (fillersIn(ws, i0, i1) / n) * 8 - (stutters(ws, i0, i1) / n) * 6, 0, 1);
    const marks = ss.slice(s, e + 1).reduce((m, x) => m + (/!/.test(x.text) ? 2 : 0) + (/\?/.test(x.text) ? 1 : 0), 0), energy = clamp(marks / Math.max(1, cnt * 0.7), 0, 1), fit = clamp(1 - Math.abs(dur - o.ideal) / o.ideal, 0, 1);
    const score = 100 * (0.28 * hook + 0.2 * closure + 0.15 * pace + 0.12 * dens + 0.1 * cl + 0.1 * energy + 0.05 * fit);
    const reasons = [], warns = [];
    if (hook >= 0.75) reasons.push(/\?\s*$/.test(first.trim()) ? 'Opens with a question' : 'Opens with a strong hook');
    if (closure >= 0.85) reasons.push('Ends on a finished thought');
    if (pace >= 0.95) reasons.push('Steady, easy pace');
    if (dens >= 0.9) reasons.push('No dead air');
    if (cl >= 0.9) reasons.push('Clean delivery');
    if (energy >= 0.5) reasons.push('Has energy');
    if (WEAK_LEAD.test(first.trim())) warns.push('Starts mid-thought, so a viewer may need the lead-in');
    if (closure < 0.5) warns.push('Ends before the thought is finished');
    const text = ws.slice(i0, i1 + 1).map((w) => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1');
    const prevEnd = i0 > 0 ? ws[i0 - 1].end : 0, nextStart = i1 < ws.length - 1 ? ws[i1 + 1].start : Infinity;
    const start = Math.max(prevEnd + 0.02, a - 0.15), end = Math.min(nextStart - 0.02, b + 0.35);
    return { start: r3(start), end: r3(end), dur: r1(end - start), score: Math.round(score), reasons, warns, text, title: titleOf(first), i0, i1 };
  }
  /* The best non-overlapping windows, best first. o: { min, max, ideal, top, overlap } in seconds. */
  function shortCandidates(words, o) {
    o = Object.assign({ min: 18, max: 58, ideal: 34, top: 6, overlap: 2 }, o || {});
    const ws = cleanWords(words), ss = sentences(ws), all = [];
    for (let s = 0; s < ss.length; s++) for (let e = s; e < ss.length; e++) { const d = ss[e].end - ss[s].start; if (d > o.max) break; if (d >= o.min) all.push(scoreWindow(ws, ss, s, e, o)); }
    all.sort((x, y) => y.score - x.score); const out = [];
    for (const c of all) { if (out.length >= o.top) break; if (out.every((x) => Math.min(x.end, c.end) - Math.max(x.start, c.start) < o.overlap)) out.push(c); }
    out.forEach((c, i) => { c.id = 's' + (i + 1); }); return out;
  }
  const ctext = (t, n) => { t = clean(t, 5000); return t.length <= n ? t : t.slice(0, Math.round(n * 0.7)) + ' ... ' + t.slice(-Math.round(n * 0.25)); };
  function shortsPrompt(cands) {
    const data = cands.map((c) => ({ id: c.id, seconds: Math.round(c.dur), text: ctext(c.text, 520) }));
    return 'These are candidate clips cut from one long video, for TikTok, Reels and YouTube Shorts. Pick the ones most likely to hold a stranger\'s attention in the first 3 seconds and to make sense on their own. ' +
      'Prefer a clear hook, one idea, and a finished thought. Give each pick an honest title of at most 60 characters that matches what is said (no invented claims), and a reason of at most 12 words.\n' +
      '<data>' + JSON.stringify(data) + '</data>\nReply as {"picks":[{"id":"s1","title":"...","why":"...","hook":0-100}]}. Use only ids from the data. At most 5 picks, best first.';
  }
  function parseShortsReply(j, cands) {
    const arr = j && Array.isArray(j.picks) ? j.picks : Array.isArray(j) ? j : null; if (!arr) return null; const seen = new Set(), out = [];
    arr.forEach((p) => {
      const c = p && cands.find((x) => x.id === String(p.id)); if (!c || seen.has(c.id)) return; seen.add(c.id);
      const hk = +p.hook; out.push({ id: c.id, title: clean(p.title, 60) || c.title, why: clean(p.why, 100), hook: isFinite(hk) ? Math.round(clamp(hk, 0, 100)) : null });
    });
    return out.length ? out.slice(0, 5) : null;
  }

  /* ---------- 2. rough cut ---------- */
  const tokens = (t) => String(t || '').split(/\s+/).map(tok).filter((x) => x && !FILLER.test(x));
  const jac = (A, B) => { if (!A.size || !B.size) return 0; let i = 0; A.forEach((x) => { if (B.has(x)) i++; }); return i / (A.size + B.size - i); };
  /* How alike two spoken lines are, 0 to 1. A false start that is the beginning of the retake counts as a retake. */
  function similarity(a, b) {
    const x = tokens(a), y = tokens(b); if (x.length < 3 || y.length < 3) return 0;
    let p = 0; while (p < x.length && p < y.length && x[p] === y[p]) p++;
    if (p >= 3 && p / Math.min(x.length, y.length) >= 0.8) return 0.92;
    const big = (t) => new Set(t.slice(1).map((w, i) => t[i] + ' ' + w));
    return 0.5 * jac(new Set(x), new Set(y)) + 0.5 * jac(big(x), big(y));
  }
  function groupTakes(ss, o) {
    o = Object.assign({ window: 120, thresh: 0.62 }, o || {}); const par = ss.map((_, i) => i), find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
    for (let i = 0; i < ss.length; i++) for (let j = i + 1; j < ss.length; j++) { if (ss[j].start - ss[i].end > o.window) break; if (similarity(ss[i].text, ss[j].text) >= o.thresh) par[find(j)] = find(i); }
    const m = new Map(); ss.forEach((_, i) => { const r = find(i); if (!m.has(r)) m.set(r, []); m.get(r).push(i); });
    return Array.from(m.values()).filter((g) => g.length > 1).map((g, k) => ({ id: 'g' + (k + 1), takes: g.sort((a, b) => a - b) }));
  }
  function scoreTake(ws, ss, idx, group, rank) {
    const s = ss[idx], longest = Math.max.apply(null, group.takes.map((k) => ss[k].n)), end = /[.!?…]["')\]]*$/.test(s.text.trim()) ? 1 : 0.45;
    const frag = s.n < longest * 0.6 ? 0.4 : 0, flu = clamp(1 - (fillersIn(ws, s.i0, s.i1) / s.n) * 6 - (stutters(ws, s.i0, s.i1) / s.n) * 8, 0, 1), pace = paceScore(rate(ws, s.i0, s.i1));
    const dead = pausesIn(ws, s.i0, s.i1, 0.9) > 0 ? 0.8 : 1, late = rank / Math.max(1, group.takes.length - 1);
    return Math.round(100 * clamp(0.34 * end + 0.3 * flu + 0.16 * pace + 0.1 * dead + 0.1 * late - frag, 0, 1));
  }
  function whyTake(ws, ss, idx, group) {
    const s = ss[idx], r = []; if (/[.!?…]["')\]]*$/.test(s.text.trim())) r.push('finished sentence'); if (fillersIn(ws, s.i0, s.i1) === 0 && stutters(ws, s.i0, s.i1) === 0) r.push('no stumbles'); if (s.n >= Math.max.apply(null, group.takes.map((k) => ss[k].n)) * 0.95) r.push('the fullest version'); if (paceScore(rate(ws, s.i0, s.i1)) >= 0.95) r.push('steady pace');
    return r.length ? r.join(', ') : 'the best of the takes';
  }
  const merge = (rs, gap) => { rs.sort((a, b) => a.a - b.a); const out = []; rs.forEach((r) => { if (r.b - r.a <= 0.02) return; const l = out[out.length - 1]; if (l && r.a <= l.b + (gap == null ? 0.05 : gap)) l.b = Math.max(l.b, r.b); else out.push({ a: r.a, b: r.b }); }); return out; };
  const minus = (rs, keep) => { let cur = rs; keep.forEach((k) => { const nx = []; cur.forEach((r) => { if (k.b <= r.a || k.a >= r.b) { nx.push(r); return; } if (k.a > r.a) nx.push({ a: r.a, b: k.a }); if (k.b < r.b) nx.push({ a: k.b, b: r.b }); }); cur = nx; }); return cur; };
  /* o: { retakes, silences, fillers, maxPause, keepPause }. Returns what to cut (source seconds) and what was decided, so the person can review it. */
  function roughCut(words, o) {
    o = Object.assign({ retakes: true, silences: true, fillers: true, maxPause: 0.9, keepPause: 0.35, window: 120, thresh: 0.62 }, o || {});
    const ws = cleanWords(words), ss = sentences(ws), groups = [], cuts = [], keeps = []; let retakesCut = 0, fillerCount = 0, silenceSec = 0;
    if (o.retakes) {
      groupTakes(ss, o).forEach((g) => {
        const sc = g.takes.map((k, r) => scoreTake(ws, ss, k, g, r)), order = sc.map((v, i) => i).sort((a, b) => sc[b] - sc[a]), best = order[0];
        groups.push({ id: g.id, takes: g.takes.map((k, i) => ({ idx: k, start: ss[k].start, end: ss[k].end, text: ss[k].text, score: sc[i] })), pick: best, ambiguous: sc.length > 1 && sc[order[0]] - sc[order[1]] <= 6, reason: whyTake(ws, ss, g.takes[best], g) });
      });
      groups.forEach((g) => g.takes.forEach((t, i) => { if (i === g.pick) { keeps.push({ a: t.start, b: t.end }); return; } const prev = ss[t.idx - 1], next = ss[t.idx + 1]; cuts.push({ a: t.start - (prev ? Math.min(0.15, Math.max(0, t.start - prev.end) / 2) : 0.15), b: t.end + (next ? Math.min(0.15, Math.max(0, next.start - t.end) / 2) : 0.15) }); retakesCut++; }));
    }
    const extra = [];
    if (o.silences) for (let i = 1; i < ws.length; i++) { const g = ws[i].start - ws[i - 1].end; if (g > o.maxPause) extra.push({ a: ws[i - 1].end + o.keepPause / 2, b: ws[i].start - o.keepPause / 2 }); }
    if (o.fillers) ws.forEach((w) => { if (FILLER.test(tok(w.text)) && w.end - w.start < 1.2) { extra.push({ a: Math.max(0, w.start - 0.03), b: w.end + 0.05 }); fillerCount++; } });
    let all = merge(minus(merge(cuts.concat(extra), 0.05), keeps), 0.05);
    for (let i = 1; i < ws.length; i++) { const g = ws[i].start - ws[i - 1].end; if (o.silences && g > o.maxPause) silenceSec += g - o.keepPause; }
    const saved = all.reduce((n, r) => n + (r.b - r.a), 0);
    return { ranges: all.map((r) => ({ a: r3(r.a), b: r3(r.b) })), groups, stats: { retakesCut, silenceSec: r1(silenceSec), fillerCount, savedSec: r1(saved), groups: groups.length } };
  }
  /* Ask Claude only about groups where the on-device scores were too close to call. */
  function judgePrompt(groups) {
    const data = groups.filter((g) => g.ambiguous).slice(0, 12).map((g) => ({ id: g.id, takes: g.takes.map((t, i) => ({ n: i + 1, text: ctext(t.text, 400) })) }));
    if (!data.length) return null;
    return 'A speaker said the same line more than once. For each group choose the single best take: the one that is complete, fluent, and sounds most natural and confident. Do not rewrite anything.\n<data>' + JSON.stringify(data) + '</data>\nReply as {"groups":[{"id":"g1","best":2,"why":"at most 10 words"}]} where best is the take number. Use only ids from the data.';
  }
  function applyJudge(groups, j) {
    const arr = j && Array.isArray(j.groups) ? j.groups : Array.isArray(j) ? j : null; if (!arr) return 0; let n = 0;
    arr.forEach((p) => { const g = p && groups.find((x) => x.id === String(p.id)); const b = Math.round(+p.best) - 1; if (!g || !g.ambiguous || !(b >= 0 && b < g.takes.length)) return; g.pick = b; g.reason = clean(p.why, 80) || g.reason; g.byAI = true; g.ambiguous = false; n++; });
    return n;
  }
  /* The ranges again, after the picks changed (the person tapped another take, or the AI chose). */
  function rangesFor(words, groups, o) {
    o = Object.assign({ silences: true, fillers: true, maxPause: 0.9, keepPause: 0.35 }, o || {});
    const ws = cleanWords(words), ss = sentences(ws), cuts = [], keeps = [];
    groups.forEach((g) => g.takes.forEach((t, i) => { if (i === g.pick) { keeps.push({ a: t.start, b: t.end }); return; } const prev = ss[t.idx - 1], next = ss[t.idx + 1]; cuts.push({ a: t.start - (prev ? Math.min(0.15, Math.max(0, t.start - prev.end) / 2) : 0.15), b: t.end + (next ? Math.min(0.15, Math.max(0, next.start - t.end) / 2) : 0.15) }); }));
    if (o.silences) for (let i = 1; i < ws.length; i++) { const g = ws[i].start - ws[i - 1].end; if (g > o.maxPause) cuts.push({ a: ws[i - 1].end + o.keepPause / 2, b: ws[i].start - o.keepPause / 2 }); }
    if (o.fillers) ws.forEach((w) => { if (FILLER.test(tok(w.text)) && w.end - w.start < 1.2) cuts.push({ a: Math.max(0, w.start - 0.03), b: w.end + 0.05 }); });
    return minus(merge(cuts, 0.05), keeps).filter((r) => r.b - r.a > 0.05).map((r) => ({ a: r3(r.a), b: r3(r.b) }));
  }

  /* ---------- 3. post copy ---------- */
  /* Limits are kept deliberately under what each app allows today, so a copy never gets cut off. */
  const PLATFORMS = [
    { id: 'tiktok', name: 'TikTok', title: false, limit: 2000, tags: [3, 5], hint: 'A hook line, one or two sentences, then a few tags.' },
    { id: 'reels', name: 'Instagram Reels', title: false, limit: 2000, tags: [3, 5], hint: 'A hook line, a short caption, then a few tags.' },
    { id: 'shorts', name: 'YouTube Shorts', title: true, titleLimit: 95, limit: 4500, tags: [2, 3], hint: 'A clear title and a short description.' },
    { id: 'youtube', name: 'YouTube video', title: true, titleLimit: 95, limit: 4500, tags: [3, 5], hint: 'A searchable title and a full description.' },
    { id: 'x', name: 'X', title: false, limit: 270, tags: [0, 2], hint: 'One sharp post. It must fit in 280 characters.' },
    { id: 'linkedin', name: 'LinkedIn', title: false, limit: 2800, tags: [2, 4], hint: 'A strong first line, then short paragraphs.' }
  ];
  const platformOf = (id) => PLATFORMS.find((p) => p.id === id) || PLATFORMS[0];
  const TONES = [['natural', 'Natural'], ['punchy', 'Punchy'], ['professional', 'Professional'], ['friendly', 'Friendly']];
  function transcriptText(words, max) {
    const t = cleanWords(words).map((w) => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1'); max = max || 22000; if (t.length <= max) return t;
    const a = Math.round(max * 0.4), m = Math.round(max * 0.2); const mid = Math.floor(t.length / 2) - Math.floor(m / 2);
    return t.slice(0, a) + ' [...] ' + t.slice(mid, mid + m) + ' [...] ' + t.slice(-(max - a - m));
  }
  function postPrompt(o) {
    const p = platformOf(o.platform), tone = (TONES.find((x) => x[0] === o.tone) || TONES[0])[1].toLowerCase();
    return 'Write a post for ' + p.name + ' about the video whose transcript is below. Tone: ' + tone + '. ' + p.hint + ' Stay true to what is actually said: no invented facts, numbers, results or promises. Write in the language of the transcript. ' +
      'Give 3 different opening lines or titles' + (p.title ? ' (each at most ' + p.titleLimit + ' characters)' : '') + ', one body' + (p.title ? ' (the description)' : '') + ', and ' + (p.tags[1] ? 'between ' + p.tags[0] + ' and ' + p.tags[1] : 'no') + ' hashtags that fit the topic.' +
      (o.note ? '\n<user_text>' + clean(o.note, 400).replace(/[<>]/g, '') + '</user_text>' : '') + '\n<transcript>' + clean(o.text, 24000).replace(/[<>]/g, '') + '</transcript>\nReply as {"titles":["...","...","..."],"body":"...","hashtags":["word","word"]}.';
  }
  const tagify = (arr, max) => { const seen = new Set(), out = []; (Array.isArray(arr) ? arr : []).forEach((t) => { const s = String(t || '').replace(/^#+/, '').replace(/[^\p{L}\p{N}_]+/gu, '').slice(0, 30); if (s && !seen.has(s.toLowerCase())) { seen.add(s.toLowerCase()); out.push('#' + s); } }); return out.slice(0, max); };
  function trimTo(s, n) { s = String(s || '').trim(); if (s.length <= n) return s; const cut = s.slice(0, n - 1), k = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? ')); if (k > n * 0.55) return cut.slice(0, k + 1); const sp = cut.lastIndexOf(' '); return (sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[,;:\s]+$/, '') + '…'; }
  function parsePostReply(j, platformId) {
    if (!j || typeof j !== 'object') return null; const p = platformOf(platformId), tl = p.title ? p.titleLimit : Math.min(p.limit, 140);
    const titles = (Array.isArray(j.titles) ? j.titles : j.title ? [j.title] : []).map((t) => trimTo(clean(t, 400), tl)).filter(Boolean).slice(0, 3), body = clean(Array.isArray(j.body) ? j.body.join('\n') : j.body, 6000);
    const body2 = String(Array.isArray(j.body) ? j.body.join('\n') : j.body || '').replace(/\r/g, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 6000);
    if (!titles.length && !body) return null; return { titles, body: body2, hashtags: tagify(j.hashtags, p.tags[1] || 0) };
  }
  /* The finished text, always inside the platform's limit. For YouTube the title is separate from the description. */
  function composePost(post, titleIdx, platformId) {
    const p = platformOf(platformId), title = post.titles[clamp(titleIdx || 0, 0, Math.max(0, post.titles.length - 1))] || '', tags = post.hashtags.join(' ');
    if (p.title) { const room = p.limit - (tags ? tags.length + 2 : 0); return { title: trimTo(title, p.titleLimit), text: (trimTo(post.body, Math.max(60, room)) + (tags ? '\n\n' + tags : '')).trim() }; }
    const head = title ? title + '\n\n' : '', room = p.limit - head.length - (tags ? tags.length + 2 : 0);
    return { title: '', text: (head + trimTo(post.body, Math.max(40, room)) + (tags ? '\n\n' + tags : '')).trim() };
  }
  function keywords(words, n) {
    const f = new Map(); cleanWords(words).forEach((w) => { const t = tok(w.text); if (t.length >= 4 && !STOP.has(t) && !FILLER.test(t) && !/^\d+$/.test(t)) f.set(t, (f.get(t) || 0) + 1); });
    return Array.from(f.entries()).filter((x) => x[1] >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n || 5).map((x) => x[0]);
  }
  /* A plain draft from the person's own words, no AI. It is labelled as a draft in the interface. */
  function postFallback(words, platformId) {
    const p = platformOf(platformId), ss = sentences(cleanWords(words)), kws = keywords(words, 5); if (!ss.length) return null;
    const ranked = ss.slice().sort((a, b) => hookOf(b.text) - hookOf(a.text)), hook = ranked[0].text, rest = ss.filter((s) => s !== ranked[0]).slice(0, 2).map((s) => s.text).join(' ');
    return { titles: [trimTo(hook, p.title ? p.titleLimit : 120)], body: trimTo(rest || hook, 600), hashtags: tagify(kws, p.tags[1] || 0), draft: true };
  }

  /* ---------- 4. thumbnails ---------- */
  /* stats from a small copy of the frame: { sharp 0..1, bright 0..1, contrast 0..0.5, sat 0..1, face: {x,y,w,h in 0..1}|null|undefined (undefined = this browser cannot look for faces) } */
  function frameScore(s) {
    const exposure = clamp(1 - Math.abs(s.bright - 0.5) / 0.38, 0, 1), contrast = clamp(s.contrast / 0.22, 0, 1), colour = clamp(s.sat / 0.4, 0, 1), sharp = clamp(s.sharp, 0, 1);
    let face = 0.5; const known = s.face !== undefined;
    if (known) { if (!s.face) face = 0.25; else { const a = s.face.w * s.face.h; face = a < 0.02 ? 0.35 : a < 0.06 ? 0.7 : a <= 0.32 ? 1 : 0.75; if (s.face.x < 0.1 || s.face.x > 0.9) face *= 0.8; } }
    const w = known ? { sharp: 0.3, exposure: 0.2, contrast: 0.15, colour: 0.1, face: 0.25 } : { sharp: 0.4, exposure: 0.27, contrast: 0.2, colour: 0.13, face: 0 };
    return Math.round(100 * (w.sharp * sharp + w.exposure * exposure + w.contrast * contrast + w.colour * colour + w.face * face));
  }
  function pickFrames(frames, k, gap) { const out = []; frames.slice().sort((a, b) => b.score - a.score).forEach((f) => { if (out.length < k && out.every((x) => Math.abs(x.t - f.t) >= gap)) out.push(f); }); return out; }
  const POWER = /^(secret|never|stop|truth|mistake|why|how|best|worst|free|easy|fast|real|proof|warning|finally|only|nobody|everyone|changed|stole|won|lost|first|last|new)$/i;
  function headlineFallback(words) {
    const ss = sentences(cleanWords(words)); if (!ss.length) return [];
    const ranked = ss.slice().sort((a, b) => hookOf(b.text) - hookOf(a.text)).slice(0, 3), out = [];
    ranked.forEach((s) => {
      const ts = s.text.replace(/[^\p{L}\p{N}'\s-]+/gu, ' ').split(/\s+/).filter(Boolean), keep = ts.map((w, i) => ({ w, i, v: (POWER.test(w) ? 3 : 0) + (/\d/.test(w) ? 3 : 0) + (STOP.has(w.toLowerCase()) ? 0 : 1) + (w.length > 5 ? 0.5 : 0) }));
      const pick = keep.slice().sort((a, b) => b.v - a.v).slice(0, 3).sort((a, b) => a.i - b.i).map((x) => x.w.toUpperCase()).join(' ');
      const lead = ts.slice(0, 4).join(' ').toUpperCase(); [pick, lead].forEach((h) => { if (h && h.length <= 28 && !out.includes(h)) out.push(h); });
    });
    return out.slice(0, 4);
  }
  function headlinePrompt(text) {
    return 'Write short headlines for a video thumbnail. Each headline is 2 to 4 words, at most 24 characters, and must be true to what is said in the transcript: no invented claims, no all-caps screaming filler. Give 5 different options.\n<transcript>' + clean(text, 3600).replace(/[<>]/g, '') + '</transcript>\nReply as {"headlines":["...","..."]}.';
  }
  function parseHeadlines(j) {
    const arr = j && Array.isArray(j.headlines) ? j.headlines : Array.isArray(j) ? j : null; if (!arr) return null; const out = [];
    arr.forEach((h) => { const t = clean(h, 40).replace(/["“”]/g, ''); if (t && t.length <= 26 && t.split(' ').length <= 5 && !out.includes(t.toUpperCase())) out.push(t.toUpperCase()); });
    return out.length ? out.slice(0, 5) : null;
  }
  /* Where the words go and where the person goes, so the text never covers the face. face is 0..1 in the frame, or null. */
  function thumbLayout(w, h, face) {
    const side = face && face.x < 0.5 ? 'right' : 'left', pad = Math.round(Math.min(w, h) * 0.06), tw = Math.round(w * (w >= h ? 0.5 : 0.86));
    const tx = w >= h ? (side === 'right' ? w - pad - tw : pad) : Math.round((w - tw) / 2), ty = w >= h ? Math.round(h * 0.16) : pad + Math.round(h * 0.04);
    return { side, text: { x: tx, y: ty, w: tw, h: w >= h ? Math.round(h * 0.6) : Math.round(h * 0.26) }, subject: { align: w >= h ? (side === 'right' ? 'left' : 'right') : 'center', bottom: true, scale: w >= h ? 1.04 : 0.92 }, pad };
  }

  /* ---------- 5. backdrops ---------- */
  const RECIPES = [
    { id: 'gold-studio', name: 'Gold studio', mood: 'warm, premium, calm', colors: ['#1a1410', '#3a2a18', '#d6ad70'], layers: [['glow', 0.7, 0.45, 0.7, 2, 0.55], ['rays', 0.7, 0.2, 0.12], ['vignette', 0.6], ['grain', 0.05]] },
    { id: 'midnight', name: 'Midnight blue', mood: 'serious, tech, trust', colors: ['#060b1e', '#13236b', '#4f7cff'], layers: [['glow', 0.3, 0.4, 0.65, 2, 0.5], ['bokeh', 14, 0.1], ['vignette', 0.5], ['grain', 0.04]] },
    { id: 'sunrise', name: 'Sunrise', mood: 'upbeat, bold, energetic', colors: ['#ff7a18', '#ff2e63', '#7b2ff7'], layers: [['rays', 0.5, 1.05, 0.16], ['dots', 22, 0.1], ['vignette', 0.3], ['grain', 0.04]] },
    { id: 'paper', name: 'Clean paper', mood: 'clean, minimal, education', colors: ['#f6f3ee', '#ebe5db', '#cfc3ae'], layers: [['grid', 64, 0.06], ['glow', 0.25, 0.3, 0.6, 0, 0.35], ['vignette', 0.14]] },
    { id: 'neon-grid', name: 'Neon grid', mood: 'gaming, tech, night', colors: ['#07060f', '#2a0a55', '#00e5ff'], layers: [['glow', 0.5, 1, 0.8, 2, 0.55], ['grid', 56, 0.28], ['vignette', 0.5], ['grain', 0.05]] },
    { id: 'spotlight', name: 'Spotlight', mood: 'dramatic, focus', colors: ['#0b0b0d', '#1b1b20', '#6a6a78'], layers: [['glow', 0.5, 0.4, 0.75, 2, 0.5], ['vignette', 0.7], ['grain', 0.05]] },
    { id: 'split-tone', name: 'Teal and orange', mood: 'cinematic, vlog', colors: ['#0a3d4a', '#1f6f78', '#ff8a3d'], layers: [['stripes', 6, 0.08, 0.5], ['glow', 0.85, 0.3, 0.6, 2, 0.4], ['vignette', 0.4], ['grain', 0.04]] },
    { id: 'bokeh-night', name: 'Bokeh night', mood: 'lifestyle, evening, soft', colors: ['#07161a', '#0f3b3f', '#7fe0c8'], layers: [['bokeh', 26, 0.16], ['glow', 0.5, 0.5, 0.7, 1, 0.3], ['vignette', 0.5], ['grain', 0.04]] },
    { id: 'pop-dots', name: 'Pop dots', mood: 'fun, playful, kids', colors: ['#ffd400', '#ffb800', '#ff5a36'], layers: [['dots', 26, 0.22], ['vignette', 0.16]] },
    { id: 'energy', name: 'Energy', mood: 'sport, impact, urgency', colors: ['#120405', '#7a0e1a', '#ff2e3d'], layers: [['stripes', 9, 0.18, 0.4], ['glow', 0.5, 0.55, 0.6, 2, 0.4], ['vignette', 0.5], ['grain', 0.05]] },
    { id: 'newsroom', name: 'Newsroom', mood: 'news, authority, business', colors: ['#06122b', '#0d2a63', '#2f6fff'], layers: [['grid', 90, 0.1], ['rays', 0.1, 0.9, 0.08], ['glow', 0.8, 0.5, 0.6, 2, 0.35], ['vignette', 0.4]] },
    { id: 'noir', name: 'Noir', mood: 'mystery, story, true crime', colors: ['#050505', '#17171a', '#e8e8ee'], layers: [['rays', 0.8, 0.0, 0.14], ['vignette', 0.75], ['grain', 0.07]] }
  ];
  const recipeOf = (id) => RECIPES.find((r) => r.id === id) || RECIPES[0];
  const HEX = /^#[0-9a-f]{6}$/i;
  function backdropPrompt(desc) {
    return 'Choose the best backdrop for a video thumbnail. Pick ONE recipe id from this list and, if it helps, three hex colours (dark, mid, accent) that suit the description.\n<data>' + JSON.stringify(RECIPES.map((r) => ({ id: r.id, mood: r.mood }))) + '</data>\n<user_text>' + clean(desc, 300).replace(/[<>]/g, '') + '</user_text>\nReply as {"recipe":"id","colors":["#rrggbb","#rrggbb","#rrggbb"],"why":"at most 12 words"}.';
  }
  function parseBackdropReply(j) {
    if (!j || typeof j !== 'object' || !RECIPES.some((r) => r.id === j.recipe)) return null; const cols = Array.isArray(j.colors) ? j.colors.map((c) => String(c).trim()).filter((c) => HEX.test(c)) : [];
    return { recipe: j.recipe, colors: cols.length === 3 ? cols : null, why: clean(j.why, 100) };
  }
  /* Small seeded random so a backdrop looks the same every time it is drawn. */
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + clamp(a, 0, 1) + ')'; };
  /* Draws the recipe into any 2D context. o: { colors: [dark, mid, accent], seed } */
  function drawBackdrop(ctx, w, h, recipe, o) {
    o = o || {}; const r = typeof recipe === 'string' ? recipeOf(recipe) : recipe, c = o.colors && o.colors.length === 3 && o.colors.every((x) => HEX.test(x)) ? o.colors : r.colors, rand = rng(o.seed || 7), m = Math.max(w, h);
    const g = ctx.createLinearGradient(0, 0, w * 0.8, h); g.addColorStop(0, c[0]); g.addColorStop(0.6, c[1]); g.addColorStop(1, c[0]); ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    r.layers.forEach((L) => {
      const k = L[0]; ctx.save();
      if (k === 'glow') { const x = L[1] * w, y = L[2] * h, rad = L[3] * m, col = c[L[4]] || c[2], g2 = ctx.createRadialGradient(x, y, 0, x, y, rad); g2.addColorStop(0, rgba(col, L[5])); g2.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h); }
      else if (k === 'rays') { const x = L[1] * w, y = L[2] * h, n = 14; ctx.fillStyle = rgba(c[2], L[3]); for (let i = 0; i < n; i++) { const a0 = (i / n) * Math.PI * 2 + rand() * 0.2, a1 = a0 + (Math.PI / n) * (0.4 + rand() * 0.5); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a0) * m * 1.6, y + Math.sin(a0) * m * 1.6); ctx.lineTo(x + Math.cos(a1) * m * 1.6, y + Math.sin(a1) * m * 1.6); ctx.closePath(); ctx.fill(); } }
      else if (k === 'stripes') { const n = L[1], th = m / (n * 2.2); ctx.fillStyle = rgba(c[2], L[2]); ctx.translate(w / 2, h / 2); ctx.rotate(-0.5); for (let i = -n * 2; i < n * 2; i++) ctx.fillRect(-m, i * th * 2.2, m * 2, th * (L[3] + 0.3)); }
      else if (k === 'grid') { const s = L[1]; ctx.strokeStyle = rgba(c[2], L[2]); ctx.lineWidth = Math.max(1, m / 900); ctx.beginPath(); for (let x = 0; x <= w; x += s) { ctx.moveTo(x, 0); ctx.lineTo(x, h); } for (let y = 0; y <= h; y += s) { ctx.moveTo(0, y); ctx.lineTo(w, y); } ctx.stroke(); }
      else if (k === 'bokeh') { for (let i = 0; i < L[1]; i++) { const x = rand() * w, y = rand() * h, rad = (0.02 + rand() * 0.07) * m, col = rand() > 0.5 ? c[2] : c[1], g2 = ctx.createRadialGradient(x, y, rad * 0.2, x, y, rad); g2.addColorStop(0, rgba(col, L[2])); g2.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); } }
      else if (k === 'dots') { const s = L[1]; ctx.fillStyle = rgba(c[2], L[2]); for (let y = 0, row = 0; y < h + s; y += s, row++) for (let x = (row % 2) * s / 2; x < w + s; x += s) { const f = clamp((x / w + y / h) / 2, 0, 1); ctx.beginPath(); ctx.arc(x, y, s * (0.12 + 0.34 * f), 0, Math.PI * 2); ctx.fill(); } }
      else if (k === 'vignette') { const g2 = ctx.createRadialGradient(w / 2, h / 2, m * 0.25, w / 2, h / 2, m * 0.85); g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,' + clamp(L[1], 0, 1) + ')'); ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h); }
      else if (k === 'grain') { const n = Math.round((w * h) / 90); ctx.fillStyle = 'rgba(255,255,255,' + L[1] + ')'; for (let i = 0; i < n; i++) ctx.fillRect(rand() * w, rand() * h, 1.2, 1.2); }
      ctx.restore();
    });
  }

  root.EdCreateLogic = { clean, fmt, cleanWords, sentences, hookOf, titleOf, shortCandidates, shortsPrompt, parseShortsReply, similarity, groupTakes, roughCut, rangesFor, judgePrompt, applyJudge, PLATFORMS, platformOf, TONES, transcriptText, postPrompt, parsePostReply, composePost, postFallback, keywords, tagify, trimTo, frameScore, pickFrames, headlineFallback, headlinePrompt, parseHeadlines, thumbLayout, RECIPES, recipeOf, backdropPrompt, parseBackdropReply, drawBackdrop, rng };
  if (typeof module !== 'undefined') module.exports = root.EdCreateLogic;
})(typeof window !== 'undefined' ? window : globalThis);
