/* Step 3.21, the Genesis AI chat: logic (controls: s55-agent.js). Pure, runs in Node tests.
   The chat turns what a person types into a short PLAN made only of actions the Editor really has. Most requests are understood on this device, instantly and
   for free. Claude is only asked when nothing here matches, it can only answer with the same actions (every reply is checked and clamped below), and a plan is
   always shown before anything changes. Nothing here claims a thing the Editor cannot do. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
  const text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);

  const RATIOS = { '9:16': 'Vertical 9:16', '16:9': 'Widescreen 16:9', '1:1': 'Square 1:1', '4:5': 'Feed 4:5' };
  const FILTERS = { none: 'Original', vivid: 'Vivid', warm: 'Golden', cool: 'Frost', cine: 'Cinema', noir: 'Noir', fade: 'Faded', retro: 'Retro', dream: 'Dream', punch: 'Punch', sunset: 'Sunset', mint: 'Mint', moody: 'Moody', pop: 'Pop' };
  const ADJ = { br: 'brightness', co: 'contrast', sa: 'colour', te: 'warmth', ex: 'exposure', hl: 'highlights', sh: 'shadows', vb: 'vibrance', shp: 'sharpness', vi: 'vignette', fa: 'fade' };
  const CAPS = { classic: 'Classic', bold: 'Bold', words: 'Word by word', karaoke: 'Karaoke', gold: 'Gold', neon: 'Neon', minimal: 'Minimal' };
  const VIEWS = {
    shorts: { name: 'Shorts', line: 'Find the best moments and make vertical clips' },
    cut: { name: 'Rough cut', line: 'Review ums, dead air and retakes before anything is cut' },
    post: { name: 'Post copy', line: 'Titles, caption and hashtags from what is said' },
    thumb: { name: 'Thumbnails', line: 'Best frames, a headline and a backdrop' },
    backdrop: { name: 'Backdrops', line: 'Designed backdrops and colours' },
    captions: { name: 'Captions', line: 'Add captions from the words in your video' }
  };

  /* ---------- understanding what was typed (on this device) ---------- */
  const norm = (s) => ' ' + String(s || '').toLowerCase().replace(/b\s*&\s*w/g, 'black and white').replace(/[“”"']/g, '').replace(/[^a-z0-9:%.+\- ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  const has = (t, re) => re.test(t);

  const FILTER_RULES = [
    [/\b(cinematic|cinema|movie look|film look)\b/, 'cine'], [/\b(black and white|monochrome|noir|greyscale|grayscale)\b/, 'noir'], [/\b(vivid|vibrant|colou?rful)\b/, 'vivid'],
    [/\b(golden|golden hour)\b/, 'warm'], [/\b(frost|icy|cold look|cool look)\b/, 'cool'], [/\b(faded|matte)\b/, 'fade'], [/\b(retro|vintage|old school)\b/, 'retro'],
    [/\b(dreamy|dream look|soft glow)\b/, 'dream'], [/\b(punchy|punch look)\b/, 'punch'], [/\bsunset\b/, 'sunset'], [/\bmint\b/, 'mint'], [/\b(moody|dark mood)\b/, 'moody'],
    [/\b(no filter|remove (the )?filter|original look|reset (the )?look)\b/, 'none']
  ];
  const ADJ_RULES = [
    [/\b(brighter|lighter|too dark|brighten|lift the shadows)\b/, 'br', 15], [/\b(darker|too bright|dim it|tone (it )?down the light)\b/, 'br', -15],
    [/\b(more contrast|higher contrast|punchier contrast)\b/, 'co', 15], [/\b(less contrast|lower contrast|flatter)\b/, 'co', -15],
    [/\b(more saturated|more colou?r|richer colou?r)\b/, 'sa', 20], [/\b(less saturated|desaturate|muted colou?rs?|less colou?r)\b/, 'sa', -20],
    [/\b(warmer|more warmth|warm it up)\b/, 'te', 20], [/\b(cooler|colder|cool it down)\b/, 'te', -20],
    [/\b(sharper|sharpen|crisper)\b/, 'shp', 25], [/\b(vignette)\b/, 'vi', 25]
  ];
  const CAP_STYLE = [[/\b(word by word|pop in|pop up)\b/, 'words'], [/\bkaraoke\b/, 'karaoke'], [/\bneon\b/, 'neon'], [/\b(gold|golden)\b/, 'gold'], [/\bbold\b/, 'bold'], [/\b(minimal|clean|simple|subtle)\b/, 'minimal'], [/\b(classic|plain)\b/, 'classic']];
  const ROUTE_RULES = [
    ['cut', /\b(ums?|uhs?|filler words?|dead air|silences?|long pauses?|retakes?|rough cut|tighten (it|this|the video)|remove (the )?(mistakes|bloopers)|cut (out )?the pauses)\b/],
    ['thumb', /\bthumbnails?\b/],
    ['shorts', /(\b(make|create|find|pick|get|cut|turn|extract|generate)\b.*\b(shorts?|clips|highlights|reels|viral moments|best moments)\b)|\b(best moments|highlights|viral moments)\b/],
    ['post', /\b(hashtags?|titles?|description|post copy|what should i post|write (me )?(a |the )?(post|caption for|description))\b/],
    ['backdrop', /\bbackdrops?\b/]
  ];
  const UNSUPPORTED = /\b(generate|create|make)\b.*\b(an? )?(ai )?(image|picture|photo|video from|music|song|avatar|voice clone)\b|\b(text to video|image to video|ai avatar|deepfake|face swap)\b/;

  function parse(input) {
    const t = norm(input), out = { steps: [], route: null, unsupported: false, matched: false, text: String(input || '').trim() };
    if (!t.trim()) return out;
    const capWord = has(t, /\b(captions?|subtitles?)\b/);
    for (const [view, re] of ROUTE_RULES) if (has(t, re)) { out.route = view; break; }
    if (!out.route && capWord && has(t, /\b(add|make|generate|create|turn on|put)\b/) && !CAP_STYLE.some((c) => has(t, c[0]))) out.route = 'captions';
    if (!out.route && capWord && has(t, /\b(add|generate|create|turn on|put)\b/)) out.route = 'captions';
    if (has(t, UNSUPPORTED) && !out.route) { out.unsupported = true; return out; }

    const spec = out.route === 'thumb' || out.route === 'post' || out.route === 'backdrop';
    if (!spec) {
      const r = has(t, /\b9:16\b|\bvertical\b|\bportrait\b|\btiktok (size|format|ratio)\b/) ? '9:16' : has(t, /\b16:9\b|\bhorizontal\b|\blandscape\b|\bwidescreen\b|\byoutube (size|format|ratio)\b/) ? '16:9' : has(t, /\bsquare\b|\b1:1\b/) ? '1:1' : has(t, /\b4:5\b|\bfeed (size|format|post)\b/) ? '4:5' : '';
      if (r && !(out.route === 'shorts' && r === '9:16')) out.steps.push({ act: 'ratio', id: r });
    }
    if (capWord) { for (const [re, id] of CAP_STYLE) if (has(t, re)) { out.steps.push({ act: 'capstyle', id }); break; } }
    if (!spec) {
      for (const [re, id] of FILTER_RULES) { if (has(t, re) && !(capWord && id === 'warm')) { out.steps.push({ act: 'filter', id }); break; } }
      const seen = {};
      ADJ_RULES.forEach(([re, key, d]) => { if (has(t, re) && !seen[key]) { seen[key] = 1; out.steps.push({ act: 'adjust', key, delta: d }); } });
      if (has(t, /\b(unmute)\b/)) out.steps.push({ act: 'mute', on: false });
      else if (has(t, /\b(mute|silence the (video|audio|clip))\b/)) out.steps.push({ act: 'mute', on: true });
      else if (has(t, /\b(louder|volume up|turn (it )?up|boost (the )?(volume|audio))\b/)) out.steps.push({ act: 'volume', mult: 1.25 });
      else if (has(t, /\b(quieter|volume down|turn (it )?down|lower (the )?volume|too loud)\b/)) out.steps.push({ act: 'volume', mult: 0.75 });
      const fi = has(t, /\bfade in\b/), fo = has(t, /\bfade out\b/) || has(t, /\bfade (it )?(in and out|both)\b/);
      if (fi || fo || has(t, /\bfade in and out\b/)) out.steps.push({ act: 'fade', in: fi || has(t, /\bin and out\b/) ? 0.5 : 0, out: fo || has(t, /\bin and out\b/) ? 0.5 : 0 });
    }
    out.matched = !!(out.steps.length || out.route);
    return out;
  }

  /* ---------- checking anything that might come from Claude ---------- */
  function validate(s) {
    if (!s || typeof s !== 'object') return null;
    switch (s.act) {
      case 'ratio': return RATIOS[s.id] ? { act: 'ratio', id: s.id } : null;
      case 'filter': return Object.prototype.hasOwnProperty.call(FILTERS, s.id) ? { act: 'filter', id: s.id } : null;
      case 'adjust': { const d = num(s.delta); return ADJ[s.key] && d !== null && d !== 0 ? { act: 'adjust', key: s.key, delta: clamp(Math.round(d), -40, 40) } : null; }
      case 'volume': { const m = num(s.mult); return m !== null ? { act: 'volume', mult: clamp(m, 0.3, 2) } : null; }
      case 'mute': return { act: 'mute', on: !!s.on };
      case 'fade': { const a = clamp(num(s.in) || 0, 0, 3), b = clamp(num(s.out) || 0, 0, 3); return a || b ? { act: 'fade', in: a, out: b } : null; }
      case 'capstyle': return CAPS[s.id] ? { act: 'capstyle', id: s.id } : null;
      case 'open': return VIEWS[s.view] ? { act: 'open', view: s.view } : null;
      default: return null;
    }
  }
  function describe(s) {
    switch (s.act) {
      case 'ratio': return 'Change the shape to ' + RATIOS[s.id];
      case 'filter': return s.id === 'none' ? 'Remove the colour look' : 'Give it the ' + FILTERS[s.id] + ' look';
      case 'adjust': return (s.delta > 0 ? 'Raise ' : 'Lower ') + ADJ[s.key] + ' by ' + Math.abs(s.delta);
      case 'volume': return (s.mult > 1 ? 'Raise' : 'Lower') + ' the volume by about ' + Math.round(Math.abs(s.mult - 1) * 100) + '%';
      case 'mute': return s.on ? 'Mute the clip sound' : 'Turn the clip sound back on';
      case 'fade': return 'Fade ' + [s.in ? 'in' : '', s.out ? 'out' : ''].filter(Boolean).join(' and ') + ' (' + Math.max(s.in || 0, s.out || 0) + ' s)';
      case 'capstyle': return 'Restyle your captions: ' + CAPS[s.id];
      case 'open': return 'Open ' + VIEWS[s.view].name;
      default: return '';
    }
  }
  const isEdit = (s) => s.act !== 'open';

  /* ---------- the plain facts Claude may see (no names, no video, no audio) ---------- */
  function facts(p, o) {
    if (!p) return { ratio: '', seconds: 0, clips: 0, captions: false, selected: false };
    let clips = 0, caps = false, dur = 0;
    (p.tracks || []).forEach((t) => (t.clips || []).forEach((c) => { if (c.cap) caps = true; if (c.type === 'video' || c.type === 'image') clips++; dur = Math.max(dur, (c.start || 0) + (c.dur || 0)); }));
    return { ratio: p.ratio || '', seconds: Math.round(dur * 10) / 10, clips, captions: caps, selected: !!(o && o.selected) };
  }
  function aiPrompt(msg, f) {
    return '<data>Project: shape ' + (f.ratio || 'unknown') + ', ' + f.seconds + ' seconds, ' + f.clips + ' video or picture clips, captions ' + (f.captions ? 'present' : 'not added') + ', a clip is ' + (f.selected ? 'selected' : 'not selected') + '.</data>\n' +
      'The person is editing a video. Help with their request using ONLY these actions, or answer a question in one to three plain sentences.\n' +
      'Actions (JSON objects):\n' +
      '{"act":"ratio","id":"9:16|16:9|1:1|4:5"}\n{"act":"filter","id":"' + Object.keys(FILTERS).join('|') + '"}\n{"act":"adjust","key":"' + Object.keys(ADJ).join('|') + '","delta":-40..40}\n' +
      '{"act":"volume","mult":0.3..2}\n{"act":"mute","on":true|false}\n{"act":"fade","in":0..3,"out":0..3}\n{"act":"capstyle","id":"' + Object.keys(CAPS).join('|') + '"}\n' +
      '{"act":"open","view":"' + Object.keys(VIEWS).join('|') + '"}  (opens a tool: shorts, rough cut, post copy, thumbnails, backdrops, captions)\n' +
      'Rules: at most 5 actions. If the request needs something that is not listed (making new images, video or music, translating, removing a background), return no actions and say plainly that it cannot be done here. ' +
      'Never say a change was made: the person must approve the plan first.\n' +
      '<user_text>' + text(msg, 600) + '</user_text>\n' +
      'Reply with JSON only: {"reply":"one to three plain sentences","steps":[ ... ]}';
  }
  function parseAiReply(j) {
    if (!j || typeof j !== 'object') return null;
    const reply = text(j.reply, 500); const raw = Array.isArray(j.steps) ? j.steps.slice(0, 5) : [];
    const steps = [], seen = {}; let route = null;
    raw.forEach((x) => { const v = validate(x); if (!v) return; if (v.act === 'open') { route = route || v.view; return; } const k = v.act + (v.key || ''); if (seen[k]) return; seen[k] = 1; steps.push(v); });
    return reply || steps.length || route ? { reply, steps, route } : null;
  }

  /* ---------- doing it: one edit, so one Undo ---------- */
  function applySteps(env, p, steps, targets) {
    const M = env.M, C = env.C; let changed = 0; const notes = [];
    const vis = (targets || []).filter((c) => c && (c.type === 'video' || c.type === 'image'));
    steps.filter(isEdit).forEach((s) => {
      if (s.act === 'ratio') { if (p.ratio !== s.id) { p.ratio = s.id; changed++; } return; }
      if (s.act === 'capstyle') {
        const st = C && C.styleOf ? C.styleOf(s.id) : null; let n = 0;
        (p.tracks || []).forEach((t) => (t.clips || []).forEach((c) => { if (c.cap && c.text && st) { C.applyStyle(c, st); n++; } }));
        if (n) { changed += n; } else notes.push('There are no captions yet. Add them first, then restyle.'); return;
      }
      if (!vis.length) { notes.push('Add or select a video first.'); return; }
      vis.forEach((c) => {
        if (s.act === 'filter') { c.filter = { id: s.id, k: 100 }; changed++; }
        else if (s.act === 'adjust') { c.adj = c.adj || {}; c.adj[s.key] = clamp((c.adj[s.key] || 0) + s.delta, -100, 100); changed++; }
        else if (s.act === 'volume') { if (c.kf && c.kf.v && c.kf.v.length) { notes.push('A clip has volume keyframes, so its volume was left alone.'); } else { c.vol = clamp((c.vol == null ? 1 : c.vol) * s.mult, 0, 1.5); changed++; } }
        else if (s.act === 'mute') { c.muted = !!s.on; changed++; }
        else if (s.act === 'fade') { const cap = Math.max(0, (c.dur || 0) / 2); if (s.in) c.fadeIn = Math.min(s.in, cap); if (s.out) c.fadeOut = Math.min(s.out, cap); changed++; }
      });
    });
    return { changed, notes: notes.filter((n, i) => notes.indexOf(n) === i) };
  }

  const HELP = 'On this device I can: change the shape (vertical, square, widescreen), give a colour look, brighten, warm or add contrast, change the volume, fade in or out, restyle captions, and open Shorts, Rough cut, Post copy, Thumbnails or Backdrops. For anything else, turn on Genesis AI below and ask.';
  const HONEST_NO = 'Making new images, video or music from a prompt is not part of Genesis AI yet, and I will not pretend it is. I can edit and finish what you shot.';
  const QUICK = ['Remove ums and dead air', 'Make shorts from this video', 'Make it vertical with bold captions', 'Warmer and more contrast', 'Make a thumbnail', 'Write my post'];

  root.EdAgentLogic = { parse, validate, describe, isEdit, facts, aiPrompt, parseAiReply, applySteps, RATIOS, FILTERS, ADJ, CAPS, VIEWS, HELP, HONEST_NO, QUICK, norm };
  if (typeof module !== 'undefined') module.exports = root.EdAgentLogic;
})(typeof window !== 'undefined' ? window : globalThis);
