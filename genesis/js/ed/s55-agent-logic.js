/* Step 3.21, the Rejuvini AI chat: logic (controls: s55-agent.js). Pure, runs in Node tests.
   The chat turns what a person types into a short PLAN made only of actions the Editor really has. Most requests are understood on this device, instantly and
   for free. Claude is only asked when nothing here matches, it can only answer with the same actions (every reply is checked and clamped below), and a plan is
   always shown before anything changes. Nothing here claims a thing the Editor cannot do.
   Upgrade (Dec 2026): sizes and amounts in plain words ("a bit warmer", "brighter by 30", "2x speed"), speed, reverse and split, a gentler or stronger look, context-aware ideas,
   short chat memory for Claude, and talk about the chat itself (help, undo, thanks). */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
  const text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);

  const RATIOS = { '9:16': 'Vertical 9:16', '16:9': 'Widescreen 16:9', '1:1': 'Square 1:1', '4:5': 'Feed 4:5' };
  const FILTERS = { none: 'Original', vivid: 'Vivid', warm: 'Golden', cool: 'Frost', cine: 'Cinema', noir: 'Noir', fade: 'Faded', retro: 'Retro', dream: 'Dream', punch: 'Punch', sunset: 'Sunset', mint: 'Mint', moody: 'Moody', pop: 'Pop' };
  const ADJ = { br: 'brightness', co: 'contrast', sa: 'colour', te: 'warmth', ex: 'exposure', hl: 'highlights', sh: 'shadows', vb: 'vibrance', shp: 'sharpness', vi: 'vignette', fa: 'fade' };
  const SPEED_MIN = 0.25, SPEED_MAX = 4;
  const CAPS = { classic: 'Classic', bold: 'Bold', words: 'Word by word', karaoke: 'Karaoke', gold: 'Gold', neon: 'Neon', minimal: 'Minimal' };
  const VIEWS = {
    shorts: { name: 'Shorts', line: 'Find the best moments and make vertical clips' },
    cut: { name: 'Rough cut', line: 'Review ums, dead air and retakes before anything is cut' },
    post: { name: 'Post copy', line: 'Titles, caption and hashtags from what is said' },
    thumb: { name: 'Thumbnails', line: 'Best frames, a headline and a backdrop' },
    backdrop: { name: 'Backdrops', line: 'Designed backdrops and colours' },
    image: { name: 'AI Image', line: 'Make a picture from words, change a frame, or combine pictures (Beta)' },
    captions: { name: 'Captions', line: 'Add captions from the words in your video' }
  };

  /* ---------- understanding what was typed (on this device) ---------- */
  /* how much: "a bit" is half, "a lot" is nearly double; "by 30" or "30%" is exact */
  const SOFT = /\b(slightly|a (little|bit|touch|tad)|little bit|subtle(ly)?|just a (little|bit|touch)|gently)\b/, HARD = /\b(a lot|much|way|very|really|super|heavily|strongly|extremely|so much)\b/;
  function amountOf(t) {
    const m = /\bby (\d{1,3})\s?%?(?!\d)/.exec(t) || /\b(\d{1,3})\s?%/.exec(t);
    if (m) { const n = +m[1]; if (n >= 1 && n <= 100) return { abs: n, mult: 1 }; }
    return { abs: null, mult: has(t, SOFT) ? 0.5 : has(t, HARD) ? 1.8 : 1 };
  }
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
    ['backdrop', /\bbackdrops?\b/],
    ['image', /\b(generate|create|draw|design|imagine|paint)\b.*\b(an?|some)\b.*\b(image|picture|photo|illustration|artwork|poster|wallpaper)s?\b|\bmake (me )?(an?|some) (ai )?(image|picture|photo|illustration|artwork|poster|wallpaper)s?\b|\bai (image|picture|art)\b|\btext to image\b/]
  ];
  const SPEED_WORDS = [[/\b(half|0\.5) ?(speed|rate)\b|\bat half\b|\btwice as slow\b/, 0.5], [/\b(double|2x|twice) ?(the )?(speed|rate)\b|\btwice as fast\b|\bat double\b/, 2], [/\b(slow motion|slow mo|slowmo)\b/, 0.5], [/\b(time ?lapse|hyperlapse)\b/, 4], [/\b(normal|regular|original|real) (speed|time)\b/, 1],
    [/\b(slower|slow (it|this|the (video|clip))? ?down|slow down)\b/, 0.75], [/\b(faster|speed (it|this|the (video|clip))? ?up|speed up|quicker)\b/, 1.5]];
  const UNSUPPORTED = /\b(generate|create|make)\b.*\b(an? )?(ai )?(video from|music|song|avatar|voice clone)\b|\b(text to video|image to video|ai avatar|deepfake|face swap)\b/;

  function parse(input) {
    const t = norm(input), out = { steps: [], route: null, unsupported: false, matched: false, intent: null, text: String(input || '').trim() };
    if (!t.trim()) return out;
    const words = t.trim().split(' ').length;
    if (words <= 6 && has(t, /^ (please )?(undo|go back|revert|take (it|that) back)( that| it| this| the last (one|change))?( please)? $/)) { out.intent = 'undo'; out.matched = true; return out; }

    const capWord = has(t, /\b(captions?|subtitles?)\b/);
    for (const [view, re] of ROUTE_RULES) if (has(t, re)) { out.route = view; break; }
    if (!out.route && capWord && has(t, /\b(add|make|generate|create|turn on|put)\b/) && !CAP_STYLE.some((c) => has(t, c[0]))) out.route = 'captions';
    if (!out.route && capWord && has(t, /\b(add|generate|create|turn on|put)\b/)) out.route = 'captions';
    if (has(t, UNSUPPORTED) && !out.route) { out.unsupported = true; return out; }

    const spec = out.route === 'thumb' || out.route === 'post' || out.route === 'backdrop' || out.route === 'image';
    if (!spec) {
      const r = has(t, /\b9:16\b|\bvertical\b|\bportrait\b|\btiktok (size|format|ratio)\b/) ? '9:16' : has(t, /\b16:9\b|\bhorizontal\b|\blandscape\b|\bwidescreen\b|\byoutube (size|format|ratio)\b/) ? '16:9' : has(t, /\bsquare\b|\b1:1\b/) ? '1:1' : has(t, /\b4:5\b|\bfeed (size|format|post)\b/) ? '4:5' : '';
      if (r && !(out.route === 'shorts' && r === '9:16')) out.steps.push({ act: 'ratio', id: r });
    }
    if (capWord) { for (const [re, id] of CAP_STYLE) if (has(t, re)) { out.steps.push({ act: 'capstyle', id }); break; } }
    if (!spec) {
      const amt = amountOf(t);
      for (const [re, id] of FILTER_RULES) { if (has(t, re) && !(capWord && id === 'warm')) { const k = id === 'none' ? 100 : amt.abs != null ? clamp(amt.abs, 10, 100) : has(t, SOFT) ? 45 : 100; out.steps.push(k === 100 ? { act: 'filter', id } : { act: 'filter', id, k }); break; } }
      if (has(t, /\b(reset|clear|remove) (all )?(the )?(colou?rs?|grade|grading|adjust(ments)?|edits to the (look|colou?r))\b|\breset (the )?(look|colou?rs?)\b/) && !out.steps.some((x) => x.act === 'filter')) out.steps.push({ act: 'resetlook' });
      const seen = {};
      ADJ_RULES.forEach(([re, key, d]) => { if (has(t, re) && !seen[key]) { seen[key] = 1; const dd = amt.abs != null ? Math.sign(d) * clamp(amt.abs, 1, 40) : Math.round(d * amt.mult); out.steps.push({ act: 'adjust', key, delta: clamp(dd, -40, 40) }); } });
      if (has(t, /\b(overexposed|blown out|too much light)\b/) && !seen.ex) { seen.ex = 1; out.steps.push({ act: 'adjust', key: 'ex', delta: -15 }); }
      if (has(t, /\b(underexposed|too little light)\b/) && !seen.ex) { seen.ex = 1; out.steps.push({ act: 'adjust', key: 'ex', delta: 15 }); }
      /* speed: "2x", "1.5x speed", "slow motion", "faster" */
      let sp = null; const sx = /\b(\d{1,3}(?:\.\d{1,2})?) ?x\b/.exec(t) || /\bspeed (?:it |this |the (?:video|clip) )?(?:up |down )?(?:to |by )?(\d{1,2}(?:\.\d{1,2})?)\b/.exec(t);
      const speedCtx = has(t, /\b(speed|faster|slower|fast|slow|play|playback|rate|motion)\b/) || (words <= 4 && !out.steps.some((x) => x.act === 'adjust' || x.act === 'filter'));
      if (sx && +sx[1] > 0 && speedCtx) sp = +sx[1]; else for (const [re, v] of SPEED_WORDS) if (has(t, re)) { sp = v; break; }
      if (sp !== null) out.steps.push({ act: 'speed', to: clamp(Math.round(sp * 100) / 100, SPEED_MIN, SPEED_MAX) });
      if (has(t, /\b(reverse|play (it |this |the (video|clip) )?backwards?|backwards)\b/)) out.steps.push({ act: 'reverse' });
      if (has(t, /\b(split|cut) (it |this |the clip |the video )?(here|at (the )?(playhead|cursor|marker))\b|\bsplit (the |this )?(clip|video)\b/)) out.steps.push({ act: 'split' });
      const vt = /\bvolume (?:to|at) (\d{1,3}) ?%/.exec(t);
      if (vt) out.steps.push({ act: 'volume', to: clamp(+vt[1] / 100, 0, 1.5) });
      else if (has(t, /\b(unmute)\b/)) out.steps.push({ act: 'mute', on: false });
      else if (has(t, /\b(mute|silence the (video|audio|clip))\b/)) out.steps.push({ act: 'mute', on: true });
      else if (has(t, /\b(louder|volume up|turn (it )?up|boost (the )?(volume|audio))\b/)) out.steps.push({ act: 'volume', mult: 1.25 });
      else if (has(t, /\b(quieter|volume down|turn (it )?down|lower (the )?volume|too loud)\b/)) out.steps.push({ act: 'volume', mult: 0.75 });
      const fi = has(t, /\bfade in\b/), fo = has(t, /\bfade out\b/) || has(t, /\bfade (it )?(in and out|both)\b/);
      if (fi || fo || has(t, /\bfade in and out\b/)) out.steps.push({ act: 'fade', in: fi || has(t, /\bin and out\b/) ? 0.5 : 0, out: fo || has(t, /\bin and out\b/) ? 0.5 : 0 });
    }
    out.matched = !!(out.steps.length || out.route);
    /* talk about the chat itself: only when nothing above matched, so "great, make it vertical" is still an edit */
    if (!out.matched && words <= 8 && has(t, /\b(help|what can you do|what do you do|what can i (ask|say)|how do you work|what are you able)\b/)) { out.intent = 'help'; out.matched = true; }
    else if (!out.matched && words <= 5 && has(t, /^ (thanks|thank you|thx|ty|cheers|great|nice|perfect|awesome|cool|love it|good job) /)) { out.intent = 'thanks'; out.matched = true; }
    return out;
  }

  /* ---------- checking anything that might come from Claude ---------- */
  function validate(s) {
    if (!s || typeof s !== 'object') return null;
    switch (s.act) {
      case 'ratio': return RATIOS[s.id] ? { act: 'ratio', id: s.id } : null;
      case 'filter': { if (!Object.prototype.hasOwnProperty.call(FILTERS, s.id)) return null; const k = num(s.k); return k !== null && k >= 10 && k < 100 ? { act: 'filter', id: s.id, k: Math.round(k) } : { act: 'filter', id: s.id }; }
      case 'adjust': { const d = num(s.delta); return ADJ[s.key] && d !== null && d !== 0 ? { act: 'adjust', key: s.key, delta: clamp(Math.round(d), -40, 40) } : null; }
      case 'volume': { const to = num(s.to), m = num(s.mult); return to !== null ? { act: 'volume', to: clamp(to, 0, 1.5) } : m !== null ? { act: 'volume', mult: clamp(m, 0.3, 2) } : null; }
      case 'speed': { const to = num(s.to); return to !== null && to > 0 ? { act: 'speed', to: clamp(Math.round(to * 100) / 100, SPEED_MIN, SPEED_MAX) } : null; }
      case 'reverse': return { act: 'reverse' };
      case 'split': return { act: 'split' };
      case 'resetlook': return { act: 'resetlook' };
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
      case 'filter': return s.id === 'none' ? 'Remove the colour look' : 'Give it the ' + FILTERS[s.id] + ' look' + (s.k && s.k < 100 ? ' (' + (s.k <= 50 ? 'subtle' : s.k + '%') + ')' : '');
      case 'adjust': return (s.delta > 0 ? 'Raise ' : 'Lower ') + ADJ[s.key] + ' by ' + Math.abs(s.delta);
      case 'volume': return s.to != null ? 'Set the volume to ' + Math.round(s.to * 100) + '%' : (s.mult > 1 ? 'Raise' : 'Lower') + ' the volume by about ' + Math.round(Math.abs(s.mult - 1) * 100) + '%';
      case 'speed': return s.to === 1 ? 'Play at normal speed' : (s.to < 1 ? 'Slow down to ' : 'Speed up to ') + s.to + 'x';
      case 'reverse': return 'Play the clip backwards (tap again to undo)';
      case 'split': return 'Split the clip at the playhead';
      case 'resetlook': return 'Clear the colour look and adjustments';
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
    if (!p) return { ratio: '', seconds: 0, clips: 0, captions: false, selected: false, music: false, texts: 0 };
    let clips = 0, caps = false, dur = 0, music = false, texts = 0;
    (p.tracks || []).forEach((t) => (t.clips || []).forEach((c) => { if (c.cap) caps = true; else if (c.type === 'text') texts++; if (c.type === 'video' || c.type === 'image') clips++; if (c.type === 'audio') music = true; dur = Math.max(dur, (c.start || 0) + (c.dur || 0)); }));
    return { ratio: p.ratio || '', seconds: Math.round(dur * 10) / 10, clips, captions: caps, selected: !!(o && o.selected), music, texts };
  }
  /* ideas that fit what is on the timeline right now (shown as chips; each one is understood on this device) */
  function suggest(f, o) {
    f = f || {}; const used = (o && o.used) || [], out = [];
    const add = (x) => { if (x && out.indexOf(x) < 0 && used.indexOf(x) < 0 && out.length < 6) out.push(x); };
    if (!f.clips) { add('What can you do?'); add('Make shorts from this video'); add('Write my post'); return out.slice(0, 4); }
    if (!f.captions) add('Add captions');
    if (f.ratio && f.ratio !== '9:16') add('Make it vertical');
    add('Remove ums and dead air');
    add('Make shorts from this video');
    if (f.captions) add('Make the captions bold');
    add('Warmer and more contrast');
    if (f.seconds > 45) add('Speed it up to 1.5x');
    add('Make a thumbnail'); add('Write my post');
    return out.slice(0, 5);
  }
  function aiPrompt(msg, f) {
    return '<data>Project: shape ' + (f.ratio || 'unknown') + ', ' + f.seconds + ' seconds, ' + f.clips + ' video or picture clips, captions ' + (f.captions ? 'present' : 'not added') + ', music or audio clip ' + (f.music ? 'present' : 'none') + ', ' + (f.texts || 0) + ' text overlays, a clip is ' + (f.selected ? 'selected' : 'not selected') + '.</data>\n' +
      'You are Genesis, the assistant inside a phone video editor. The person is editing a video. Help with their request using ONLY these actions, or answer a question in one to three plain sentences.\n' +
      'Actions (JSON objects):\n' +
      '{"act":"ratio","id":"9:16|16:9|1:1|4:5"}\n{"act":"filter","id":"' + Object.keys(FILTERS).join('|') + '","k":10..100 (optional strength)}\n{"act":"adjust","key":"' + Object.keys(ADJ).join('|') + '","delta":-40..40}\n' +
      '{"act":"resetlook"}  (clears the filter and adjustments)\n' +
      '{"act":"volume","mult":0.3..2}  or  {"act":"volume","to":0..1.5}\n{"act":"mute","on":true|false}\n{"act":"fade","in":0..3,"out":0..3}\n{"act":"speed","to":' + SPEED_MIN + '..' + SPEED_MAX + '}  (1 is normal)\n{"act":"reverse"}\n{"act":"split"}  (at the playhead)\n{"act":"capstyle","id":"' + Object.keys(CAPS).join('|') + '"}\n' +
      '{"act":"open","view":"' + Object.keys(VIEWS).join('|') + '"}  (opens a tool: shorts, rough cut, post copy, thumbnails, backdrops, captions, image = AI Image, which makes or edits pictures from words)\n' +
      'Rules: at most 5 actions, and only the ones the request needs. Choose gentle amounts unless they ask for a lot. If the request is unclear, ask ONE short question and return no actions. ' +
      'If it needs something that is not listed (making new video or music, translating, removing a background), return no actions and say plainly that it cannot be done here. ' +
      'Never say a change was made: the person must approve the plan first.\n' +
      '<user_text>' + text(msg, 600) + '</user_text>\n' +
      'Reply with JSON only: {"reply":"one to three plain sentences","steps":[ ... ],"ideas":["up to three short things they could ask next"]}';
  }
  /* the last few chat lines as alternating messages, so a follow-up like "a bit less" makes sense. Text only; the final message is the full prompt. */
  function buildMessages(hist, prompt) {
    const out = [];
    (hist || []).slice(-6).forEach((m) => {
      const role = m && m.role === 'bot' ? 'assistant' : 'user', c = text(m && m.text, 500); if (!c) return;
      if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += ' ' + c; else out.push({ role, content: c });
    });
    while (out.length && out[0].role !== 'user') out.shift();
    if (out.length && out[out.length - 1].role === 'user') out.pop();
    out.push({ role: 'user', content: prompt });
    return out;
  }
  function parseAiReply(j) {
    if (!j || typeof j !== 'object') return null;
    const reply = text(j.reply, 500); const raw = Array.isArray(j.steps) ? j.steps.slice(0, 5) : [];
    const steps = [], seen = {}; let route = null;
    raw.forEach((x) => { const v = validate(x); if (!v) return; if (v.act === 'open') { route = route || v.view; return; } const k = v.act + (v.key || ''); if (seen[k]) return; seen[k] = 1; steps.push(v); });
    const ideas = Array.isArray(j.ideas) ? j.ideas.map((x) => text(x, 48)).filter((x) => x.length > 2).slice(0, 3) : [];
    return reply || steps.length || route ? { reply, steps, route, ideas } : null;
  }

  /* ---------- doing it: one edit, so one Undo ---------- */
  function applySteps(env, p, steps, targets) {
    const M = env.M, C = env.C, now = typeof env.t === 'number' ? env.t : 0; let changed = 0; const notes = [];
    const vis = (targets || []).filter((c) => c && (c.type === 'video' || c.type === 'image'));
    steps.filter(isEdit).forEach((s) => {
      if (s.act === 'ratio') { if (p.ratio !== s.id) { p.ratio = s.id; changed++; } return; }
      if (s.act === 'capstyle') {
        const st = C && C.styleOf ? C.styleOf(s.id) : null; let n = 0;
        (p.tracks || []).forEach((t) => (t.clips || []).forEach((c) => { if (c.cap && c.text && st) { C.applyStyle(c, st); n++; } }));
        if (n) { changed += n; } else notes.push('There are no captions yet. Add them first, then restyle.'); return;
      }
      if (s.act === 'split') {
        const hit = (targets && targets.length ? targets : []).concat(vis).filter((c) => c && now > c.start + 0.05 && now < c.start + c.dur - 0.05)[0];
        if (hit && M.splitAt && M.splitAt(p, hit.id, now)) changed++; else notes.push('Move the playhead onto the clip first, then ask me to split it.'); return;
      }
      if (!vis.length) { notes.push('Add or select a video first.'); return; }
      vis.forEach((c) => {
        if (s.act === 'filter') { c.filter = { id: s.id, k: s.k || 100 }; changed++; }
        else if (s.act === 'resetlook') { c.filter = { id: 'none', k: 100 }; c.adj = {}; changed++; }
        else if (s.act === 'speed') { if (c.type !== 'video') { notes.push('Speed only changes video clips.'); } else if (M.setSpeed) { const was = c.speed; M.setSpeed(p, c, s.to); if (c.speed !== was) changed++; } }
        else if (s.act === 'reverse') { if (c.type !== 'video') { notes.push('Only video clips can play backwards.'); } else if (M.toggleReverse) { M.toggleReverse(c); changed++; } }
        else if (s.act === 'adjust') { c.adj = c.adj || {}; c.adj[s.key] = clamp((c.adj[s.key] || 0) + s.delta, -100, 100); changed++; }
        else if (s.act === 'volume') { if (c.kf && c.kf.v && c.kf.v.length) { notes.push('A clip has volume keyframes, so its volume was left alone.'); } else { c.vol = s.to != null ? clamp(s.to, 0, 1.5) : clamp((c.vol == null ? 1 : c.vol) * s.mult, 0, 1.5); changed++; } }
        else if (s.act === 'mute') { c.muted = !!s.on; changed++; }
        else if (s.act === 'fade') { const cap = Math.max(0, (c.dur || 0) / 2); if (s.in) c.fadeIn = Math.min(s.in, cap); if (s.out) c.fadeOut = Math.min(s.out, cap); changed++; }
      });
    });
    return { changed, notes: notes.filter((n, i) => notes.indexOf(n) === i) };
  }

  const HELP = 'On this device I can: change the shape (vertical, square, widescreen), give a colour look (say "a bit" or "a lot"), brighten, warm or add contrast ("brighter by 30"), set the volume, fade in or out, change speed ("2x", "slow motion"), play backwards, split at the playhead, restyle captions, and open Shorts, Rough cut, Post copy, Thumbnails or Backdrops. Say "undo" to take the last change back. For anything else, just ask in your own words.';
  const HONEST_NO = 'Making new video, music or voices from a prompt is not part of Rejuvini AI yet, and I will not pretend it is. I can make pictures with AI Image (Beta), and edit and finish what you shot.';
  /* the picture idea inside a request: "generate an image of a lion" -> "a lion" */
  const imageIdea = (t) => { const x = String(t || '').trim(), y = x.replace(/^(please\s+)?((can|could|would) you\s+)?(generate|create|make|draw|design|imagine|paint)\s+(me\s+)?(an?|some)\s+(ai\s+)?(image|picture|photo|illustration|artwork|poster|wallpaper)s?\s*(of|showing|with|for)?\s*/i, '').replace(/[?.!]+$/, '').trim(); return (y.length >= 3 ? y : x).slice(0, 600); };
  const QUICK = ['Remove ums and dead air', 'Make shorts from this video', 'Make it vertical with bold captions', 'Warmer and more contrast', 'Make a thumbnail', 'Write my post'];

  root.EdAgentLogic = { imageIdea, parse, validate, describe, isEdit, facts, suggest, aiPrompt, buildMessages, parseAiReply, applySteps, amountOf, SPEED_MIN, SPEED_MAX, RATIOS, FILTERS, ADJ, CAPS, VIEWS, HELP, HONEST_NO, QUICK, norm };
  if (typeof module !== 'undefined') module.exports = root.EdAgentLogic;
})(typeof window !== 'undefined' ? window : globalThis);
