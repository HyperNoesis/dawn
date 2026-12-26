/* Step 3.10 logic (pure, Node-tested): F330 auto emoji, F337 speaker labels, F338 profanity bleep,
   F339 lyrics timing, F340 script-guided correction. UI: s46-captions.js */
(function (root) {
  'use strict';
  const norm = (w) => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const words = (s) => String(s || '').split(/\s+/).filter(Boolean);

  /* ---------- F330 ---------- */
  const EMO = [['love loved loving heart', '❤️'], ['happy smile joy glad', '😊'], ['laugh funny haha lol hilarious', '😂'], ['fire hot lit', '🔥'], ['money cash dollar dollars rich pay paid', '💰'],
    ['music song sing dance', '🎵'], ['food eat eating hungry dinner lunch', '🍕'], ['coffee tea', '☕'], ['sleep tired sleepy', '😴'], ['sad cry crying tears', '😢'], ['angry mad', '😠'],
    ['wow surprise surprised amazing', '😮'], ['idea think thinking', '💡'], ['time clock late', '⏰'], ['home house', '🏠'], ['car drive driving', '🚗'], ['phone call', '📱'], ['party celebrate celebration', '🎉'],
    ['win won winner champion trophy', '🏆'], ['star stars', '⭐'], ['sun sunny sunshine', '🌞'], ['rain raining', '🌧️'], ['water', '💧'], ['dog puppy', '🐶'], ['cat kitten', '🐱'], ['travel fly flight plane', '✈️'],
    ['book read reading', '📖'], ['work job office', '💼'], ['game play gaming', '🎮'], ['run running', '🏃'], ['strong gym muscle workout', '💪'], ['thanks thank grateful pray', '🙏'], ['yes okay', '👍'],
    ['hello hi hey welcome', '👋'], ['beautiful pretty gorgeous', '😍'], ['cold freezing', '🥶'], ['world global', '🌍'], ['birthday', '🎂'], ['gift present', '🎁'], ['camera photo picture', '📸'], ['video film movie', '🎬'],
    ['learn school study', '📚'], ['health doctor medicine', '🩺'], ['fast quick speed', '⚡'], ['tip secret', '🤫'], ['new', '✨'], ['warning careful danger', '⚠️']];
  const EMAP = new Map(); EMO.forEach(([ks, e]) => ks.split(' ').forEach((k) => EMAP.set(k, e)));
  const ALL_EMOJI = Array.from(new Set(EMO.map((x) => x[1])));
  const hasEmoji = (s) => ALL_EMOJI.some((e) => String(s).includes(e));
  /* one emoji per caption, after the text, for the first word that has one. Already has one: unchanged. */
  function addEmoji(str) {
    const s = String(str || '').trim(); if (!s || hasEmoji(s)) return s;
    for (const w of words(s)) { const e = EMAP.get(norm(w)); if (e) return s + ' ' + e; }
    return s;
  }
  const stripEmoji = (str) => ALL_EMOJI.reduce((s, e) => s.split(' ' + e).join('').split(e).join(''), String(str || '')).trim();

  /* ---------- F338 ---------- */
  const BAD = new Set('fuck fucks fucked fucking fucker motherfucker shit shits shitty bullshit bitch bitches asshole assholes bastard bastards dick piss pissed cunt damn goddamn dammit crap'.split(' '));
  const isBad = (w) => BAD.has(norm(w));
  /* f***, keeping punctuation around the word */
  const mask = (w) => String(w).replace(/[\p{L}\p{N}]+/gu, (m) => (BAD.has(m.toLowerCase()) ? m[0] + '*'.repeat(m.length - 1) : m));
  function badWordIndexes(str) { return words(str).map((w, i) => (isBad(w) ? i : -1)).filter((i) => i >= 0); }
  const maskText = (str) => words(str).map((w) => (isBad(w) ? mask(w) : w)).join(' ');
  /* [start, end] of word i of a caption: recorded timing when there is, else spread by letters */
  function wordTime(cap, i) {
    const ws = words(cap.text.str);
    if (cap.words && cap.words.length === ws.length) return [cap.start + cap.words[i][0], cap.start + cap.words[i][1]];
    const len = ws.map((w) => w.length + 1), tot = len.reduce((a, b) => a + b, 0), before = len.slice(0, i).reduce((a, b) => a + b, 0);
    return [cap.start + cap.dur * before / tot, cap.start + cap.dur * (before + len[i]) / tot];
  }
  /* 16-bit mono WAV: silence with a 1 kHz tone at each [start, end] (seconds) */
  function bleepWav(spans, total, rate) {
    rate = rate || 16000; const n = Math.max(1, Math.ceil(total * rate)), pcm = new Int16Array(n);
    spans.forEach(([a, b]) => { const i0 = Math.max(0, Math.floor(a * rate)), i1 = Math.min(n, Math.ceil(b * rate)), fade = Math.min(80, (i1 - i0) >> 1);
      for (let i = i0; i < i1; i++) { const env = Math.min(1, (i - i0) / fade, (i1 - i) / fade); pcm[i] = Math.round(Math.sin(2 * Math.PI * 1000 * i / rate) * 0.45 * 32767 * env); } });
    const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true); new Int16Array(buf, 44).set(pcm); return new Uint8Array(buf);
  }

  /* ---------- F337 ---------- */
  const PALETTE = ['#FFD966', '#7DD3FC', '#F9A8D4', '#86EFAC'];
  /* a new speaker when the pause before a caption is at least `gap` seconds; 2 to 4 speakers take turns. A guess: the person checks it. */
  function guessSpeakers(caps, gap, n) {
    gap = gap == null ? 0.8 : gap; n = Math.max(2, Math.min(4, n || 2)); let cur = 0; const out = [];
    caps.forEach((c, i) => { if (i && c.start - (caps[i - 1].start + caps[i - 1].dur) >= gap) cur = (cur + 1) % n; out.push(cur); });
    return out;
  }
  const labelOf = (cap) => (cap.spk && String(cap.text.str).startsWith(cap.spk + ': ') ? cap.spk : null);
  const letters = (s) => Array.from(String(s).replace(/\s+/g, '')).length;
  /* put "Name: " in front; colour the label. null removes it. Word timing no longer matches, so it is dropped. */
  function setSpeaker(cap, name, color) {
    const old = labelOf(cap), body = old ? cap.text.str.slice(old.length + 2) : cap.text.str, oldN = old ? words(old + ':').length : 0, hadWords = cap.words && cap.words.length === words(cap.text.str).length;
    const rest = hadWords ? cap.words.slice(oldN) : null;
    cap.text.spans = (cap.text.spans || []).filter((s) => !s.spk); delete cap.spk;
    if (!name) { cap.text.str = body; if (rest) cap.words = rest; else delete cap.words; if (!cap.text.spans.length) delete cap.text.spans; return; }
    const shift = letters(name + ':'), old2 = old ? letters(old + ':') : 0, n = words(name + ':').length;
    cap.text.spans = [{ a: 0, b: shift, color, bold: true, spk: true }].concat(cap.text.spans.map((s) => Object.assign({}, s, { a: s.a - old2 + shift, b: s.b - old2 + shift })));
    cap.text.str = name + ': ' + body; cap.spk = name;
    if (rest) { const t0 = rest.length ? rest[0][0] : 0; cap.words = Array.from({ length: n }, () => [0, Math.min(0.01, t0)]).concat(rest); } else delete cap.words;
  }

  /* ---------- F339 and F340: line a written text up with spoken words ---------- */
  const similar = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));
  /* script: strings; heard: [{text,start,end}] -> [{start,end}] per script word (heard words are matched in order; the rest are spaced out between neighbours) */
  function align(script, heard) {
    const n = script.length, m = heard.length, out = new Array(n).fill(null); if (!n) return out;
    const A = script.map(norm), B = heard.map((h) => norm(h.text)), pairs = [];
    if (m && n * m <= 4e6) {
      const W = m + 1, D = new Int32Array((n + 1) * W);
      for (let i = 1; i <= n; i++) D[i * W] = -2 * i; /* speech before or after the written words costs nothing */
      for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i * W + j] = Math.max(D[(i - 1) * W + j - 1] + (similar(A[i - 1], B[j - 1]) ? 4 : -1), D[(i - 1) * W + j] - 2, D[i * W + j - 1] - 2);
      let i = n, j = 1; for (let q = 1; q <= m; q++) if (D[n * W + q] > D[n * W + j]) j = q;
      while (i > 0 && j > 0) {
        const s = similar(A[i - 1], B[j - 1]);
        if (D[i * W + j] === D[(i - 1) * W + j - 1] + (s ? 4 : -1)) { pairs.push([i - 1, j - 1]); i--; j--; }
        else if (D[i * W + j] === D[(i - 1) * W + j] - 2) i--; else j--;
      }
      pairs.reverse();
    }
    pairs.forEach(([i, j]) => { out[i] = { start: heard[j].start, end: heard[j].end }; });
    const t0 = m ? heard[0].start : 0, t1 = m ? heard[m - 1].end : n * 0.3;
    let i = 0;
    while (i < n) {
      if (out[i]) { i++; continue; }
      let k = i; while (k < n && !out[k]) k++;
      const run = k - i, a = i > 0 ? out[i - 1].end : (k < n ? Math.max(0, out[k].start - run * 0.3) : t0), b = k < n ? out[k].start : (i > 0 ? a + run * 0.3 : t1);
      const span = Math.max(b - a, run * 0.08);
      for (let q = 0; q < run; q++) out[i + q] = { start: a + span * q / run, end: a + span * (q + 1) / run };
      i = k;
    }
    return out;
  }
  /* F339: lyric lines (text with line breaks) -> [{ text, start, end, words }] */
  function lyricLines(lyrics, heard) {
    const lines = String(lyrics || '').split(/\r?\n/).map((l) => words(l)).filter((l) => l.length), flat = [].concat(...lines), at = align(flat, heard || []); let k = 0;
    const out = lines.map((ws) => { const w = at.slice(k, k + ws.length).map((x) => ({ start: x.start, end: x.end })); k += ws.length; return { text: ws.join(' '), start: w[0].start, end: w[w.length - 1].end, words: w }; });
    out.forEach((l, i) => { const next = out[i + 1]; if (next && l.end < next.start) l.end = Math.min(next.start, l.end + 1.5); if (l.end - l.start < 0.4) l.end = l.start + 0.4; });
    return out;
  }
  /* F340: captions [{start, dur, text:{str}, words?}] and a script -> the text each caption should have (null = leave it). Timing is kept. */
  function correctCaptions(caps, script) {
    const heard = [], who = [];
    caps.forEach((c, ci) => words(c.text.str).forEach((w, i) => { const t = wordTime(c, i); heard.push({ text: w, start: t[0], end: t[1] }); who.push(ci); }));
    const sw = words(script), at = align(sw, heard), texts = caps.map(() => []);
    sw.forEach((w, i) => {
      const mid = (at[i].start + at[i].end) / 2; let best = -1, d = Infinity;
      caps.forEach((c, ci) => { const dd = mid >= c.start && mid <= c.start + c.dur ? 0 : Math.min(Math.abs(mid - c.start), Math.abs(mid - c.start - c.dur)); if (dd < d) { d = dd; best = ci; } });
      if (best >= 0) texts[best].push(w);
    });
    return texts.map((t, i) => (t.length && t.join(' ') !== caps[i].text.str ? t.join(' ') : null));
  }

  root.EdCaptionLogic = { EMO, norm, addEmoji, stripEmoji, hasEmoji, isBad, mask, maskText, badWordIndexes, wordTime, bleepWav, PALETTE, guessSpeakers, labelOf, setSpeaker, align, lyricLines, correctCaptions };
  if (typeof module !== 'undefined') module.exports = root.EdCaptionLogic;
})(typeof window !== 'undefined' ? window : globalThis);
