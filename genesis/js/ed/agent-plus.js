/* Rejuvini AI extras on top of s55-agent-logic.js: one-tap "edit it for me", titles by chat, and everyday Nigerian Pidgin.
   Same rules as the chat: a plan is shown first, Apply is one edit, one Undo. */
(function (root) {
  'use strict';
  const L = root.EdAgentLogic; if (!L || L.plus) return; L.plus = true;
  const base = { parse: L.parse, describe: L.describe, aiPrompt: L.aiPrompt, parseAiReply: L.parseAiReply, applySteps: L.applySteps, suggest: L.suggest };
  const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/^[\s"'\u201c\u2018:-]+|[\s"'\u201d\u2019]+$/g, '').trim().slice(0, 80);
  const PIDGIN = [
    [/\babeg\b/gi, 'please'], [/\b(comot|commot|off) (the )?(sound|voice|audio)\b/gi, 'mute'],
    [/\bmake (am|the video|e) bright( small)?\b/gi, 'make it a bit brighter'], [/\bmake (am|the video|e) fast( small)?\b/gi, 'make it faster'],
    [/\bmake (am|the video|e) slow( small)?\b/gi, 'make it slower'], [/\b(sweet am|make (am|e) fine|edit am( for me)?)\b/gi, 'edit it for me']
  ];
  const TITLE = /\b(?:add|put|write)\s+(?:a |an |the )?(?:title|heading|headline)(?:\s+(?:that says|saying|which says|called)\s+|\s*:\s*|\s+(?=["'\u201c\u2018]))(.+)$/i;
  const AUTO = /\b(auto ?edit|edit (it|this|the video|my video) for me|make (it|this|the video|my video) (look )?(good|great|better|professional|pro|viral))\b/i;

  L.parse = function (input) {
    let s = String(input || '');
    PIDGIN.forEach(([re, to]) => { s = s.replace(re, to); });
    let title = '';
    const m = TITLE.exec(s);
    if (m) { title = clean(m[1]); s = s.slice(0, m.index).replace(/\s*(\band|\bthen|,)\s*$/i, ''); }
    const auto = AUTO.test(s);
    const out = base.parse(auto ? s.replace(AUTO, ' ') : s);
    out.text = String(input || '').trim();
    if (auto) {
      const add = (x) => { if (!out.steps.some((y) => y.act === x.act && y.key === x.key)) out.steps.push(x); };
      add({ act: 'ratio', id: '9:16' }); add({ act: 'filter', id: 'vivid', k: 60 });
      add({ act: 'adjust', key: 'co', delta: 8 }); add({ act: 'adjust', key: 'shp', delta: 10 });
      add({ act: 'fade', in: 0.4, out: 0.4 });
      out.route = out.route || 'captions'; out.unsupported = false; out.matched = true; out.intent = null;
    }
    if (title) { out.steps.push({ act: 'title', text: title }); out.unsupported = false; out.matched = true; out.intent = null; }
    return out;
  };
  L.describe = (s) => (s.act === 'title' ? 'Add the title "' + s.text + '" at the playhead' : base.describe(s));
  L.aiPrompt = (msg, f) => base.aiPrompt(msg, f).replace('Rules: at most 5 actions', '{"act":"title","text":"short words"}  (adds an on-screen title at the playhead; you may write the words)\nRules: at most 5 actions');
  L.parseAiReply = function (j) {
    let a = base.parseAiReply(j);
    const t = j && Array.isArray(j.steps) ? j.steps.find((x) => x && x.act === 'title' && clean(x.text)) : null;
    if (t) { a = a || { reply: '', steps: [], route: null, ideas: [] }; a.steps.push({ act: 'title', text: clean(t.text) }); }
    return a;
  };
  L.applySteps = function (env, p, steps, targets) {
    const res = base.applySteps(env, p, steps.filter((s) => s.act !== 'title'), targets), M = env.M;
    steps.filter((s) => s.act === 'title').forEach((s) => {
      const c = M.textClip(typeof env.t === 'number' ? env.t : 0, s.text, { size: 40, stroke: '#000000', strokeW: 4 });
      c.tf.y = -0.3; M.addClip(p, c); res.changed++;
    });
    return res;
  };
  L.suggest = function (f, o) {
    const list = base.suggest(f, o), used = (o && o.used) || [], q = 'Edit it for me';
    if (f && f.clips && used.indexOf(q) < 0) list.unshift(q);
    return list.slice(0, 5);
  };
  /* what a spoken sentence asks for, in a voice call. `waiting`: a plan is on screen waiting for a yes. */
  const YES = /^(please )?(yes|yeah|yep|sure|okay|ok|oya)?[ ,]*(apply( it| that| am)?|do it|do am|go ahead|make it happen|yes|yeah|yep)( please| now)?$/i;
  const NO = /^(no|nope|not now|cancel( it| that)?|leave it|skip( it| that)?|dont|do not)( thanks| please)?$/i;
  L.voiceCommand = function (said, waiting) {
    const q = String(said || '').toLowerCase().replace(/['\u2019]/g, '').replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) return { kind: 'none' };
    if (waiting && YES.test(q)) return { kind: 'apply' };
    if (waiting && NO.test(q)) return { kind: 'skip' };
    if (/^(what|why|how|who|when|where|is|are|does|did|tell me about)\b/.test(q)) return { kind: 'none' };
    const parsed = L.parse(String(said).replace(/[.!?]+\s*$/, ''));
    if (parsed.intent === 'undo') return { kind: 'undo' };
    return parsed.steps.length || parsed.route ? { kind: 'plan', parsed } : { kind: 'none' };
  };
  /* cuts, zooms and transitions, in typed or spoken words */
  const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, sixty: 60 };
  const NUM = '(\\d+(?::\\d{2})?(?:\\.\\d+)?|' + Object.keys(WORDS).join('|') + ')', UNIT = '(?: ?(seconds?|secs?|s|minutes?|mins?))?';
  const secs = (v, unit) => { const n = WORDS[v] || (v.includes(':') ? v.split(':').reduce((a, x) => a * 60 + +x, 0) : +v); return /^m/.test(unit || '') ? n * 60 : n; };
  const CUT = '\\b(?:cut|trim|remove|delete|chop)(?: off| out)?';
  const END = new RegExp(CUT + ' (?:the )?(first|last|opening|final) ' + NUM + UNIT + '(?![a-z])'), RANGE = new RegExp(CUT + ' (?:(?:the )?(?:part |bit )?)?(?:from |between )?(?:seconds? )?' + NUM + UNIT + ' (?:to|and|until|-) ?' + NUM + UNIT + '(?![a-z])'), KEEP = new RegExp('\\b(?:keep(?: only| just)?|only keep) (?:the )?first ' + NUM + UNIT + '(?![a-z])');
  const TRANSITION = /\b(?:add |put |use )?(?:some |smooth |nice )?(?:(fade|black|white|slide|zoom) )?transitions?\b/, ZOOM = /\bzoom(?:ing)? (in|out)\b|\b(?:add|put) (?:a |some |slow )*zooms?\b/;
  function extras(input) {
    let s = String(input || '').toLowerCase(); const steps = [];
    const take = (re, make) => { const m = re.exec(s); if (!m) return; const step = make(m); if (step) { steps.push(step); s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); } };
    take(KEEP, (m) => ({ act: 'cut', keep: secs(m[1], m[2]) }));
    take(END, (m) => (/first|opening/.test(m[1]) ? { act: 'cut', first: secs(m[2], m[3]) } : { act: 'cut', last: secs(m[2], m[3]) }));
    take(RANGE, (m) => { const a = secs(m[1], m[2] || m[4]), b = secs(m[3], m[4]); return b > a ? { act: 'cut', from: a, to: b } : null; });
    take(TRANSITION, (m) => ({ act: 'transition', id: { slide: 'slideL' }[m[1]] || m[1] || 'fade' }));
    take(ZOOM, (m) => ({ act: 'motion', id: m[1] === 'out' ? 'zoomOut' : 'zoomIn' }));
    return { steps, rest: s };
  }
  const EXTRA = ['cut', 'transition', 'motion'];
  const prev = { parse: L.parse, describe: L.describe, apply: L.applySteps, reply: L.parseAiReply, prompt: L.aiPrompt };
  L.parse = function (input) {
    const x = extras(input); if (!x.steps.length) return prev.parse(input);
    const out = prev.parse(x.rest);
    out.steps.push(...x.steps); out.text = String(input || '').trim(); out.matched = true; out.unsupported = false; out.intent = null;
    return out;
  };
  const time = (n) => (n >= 60 ? Math.floor(n / 60) + ':' + String(Math.round(n % 60)).padStart(2, '0') : n + ' s');
  L.describe = (s) => (s.act === 'cut' ? (s.keep ? 'Keep only the first ' + time(s.keep) : s.first ? 'Cut the first ' + time(s.first) : s.last ? 'Cut the last ' + time(s.last) : 'Cut from ' + time(s.from) + ' to ' + time(s.to))
    : s.act === 'transition' ? 'Add ' + (s.id === 'slideL' ? 'slide' : s.id) + ' transitions between clips' : s.act === 'motion' ? 'Add a slow zoom ' + (s.id === 'zoomOut' ? 'out' : 'in') : prev.describe(s));
  L.applySteps = function (env, p, steps, targets) {
    const res = prev.apply(env, p, steps.filter((s) => !EXTRA.includes(s.act)), targets), M = env.M, D = root.EdDirectorLogic;
    const main = () => (p.tracks.find((t) => t.kind === 'main') || { clips: [] }).clips;
    const total = () => main().reduce((m, c) => Math.max(m, c.start + c.dur), 0);
    steps.filter((s) => s.act === 'cut').forEach((s) => {
      const end = total(), a = s.keep ? s.keep : s.first ? 0 : s.last ? end - s.last : s.from, b = s.keep || s.last ? end : s.first ? s.first : Math.min(end, s.to);
      if (!D || !(a >= 0) || b - a < 0.1 || a >= end || b - a > end - 0.3) { res.notes.push('That cut does not fit a video of ' + time(Math.round(end * 10) / 10) + '.'); return; }
      D.apply(env, p, { cuts: [[a, b]], moments: [], look: [] }); res.changed++;
    });
    const pictures = () => main().filter((c) => c.type === 'video' || c.type === 'image');
    steps.filter((s) => s.act === 'motion').forEach((s) => { pictures().forEach((c) => { M.applyKfPreset(c, s.id); res.changed++; }); });
    steps.filter((s) => s.act === 'transition').forEach((s) => {
      const list = pictures().sort((x, y) => x.start - y.start).slice(1);
      if (!list.length) { res.notes.push('Transitions go between clips. Split or add a clip first.'); return; }
      list.forEach((c) => { c.tr = { type: s.id, dur: 0.4 }; res.changed++; });
    });
    return res;
  };
  /* the same three, when the model is the one asking: checked and clamped before they are believed */
  const checked = (s) => {
    const n = (v) => (typeof v === 'number' && v > 0 && v < 36000 ? v : null);
    if (!s || !EXTRA.includes(s.act)) return null;
    if (s.act === 'motion') return ['zoomIn', 'zoomOut'].includes(s.id) ? { act: 'motion', id: s.id } : null;
    if (s.act === 'transition') return ['fade', 'black', 'white', 'slideL', 'zoom'].includes(s.id) ? { act: 'transition', id: s.id } : null;
    for (const k of ['keep', 'first', 'last']) if (n(s[k])) return { act: 'cut', [k]: s[k] };
    return typeof s.from === 'number' && s.from >= 0 && n(s.to) && s.to > s.from ? { act: 'cut', from: s.from, to: s.to } : null;
  };
  L.parseAiReply = function (j) {
    let a = prev.reply(j);
    const mine = j && Array.isArray(j.steps) ? j.steps.slice(0, 5).map(checked).filter(Boolean) : [];
    if (mine.length) { a = a || { reply: String(j.reply || '').slice(0, 500), steps: [], route: null, ideas: [] }; a.steps.push(...mine); }
    return a;
  };
  L.aiPrompt = (msg, f) => prev.prompt(msg, f).replace('Rules: at most 5 actions', '{"act":"cut","first":seconds} or {"act":"cut","last":seconds} or {"act":"cut","keep":seconds} or {"act":"cut","from":seconds,"to":seconds}\n{"act":"transition","id":"fade|black|white|slideL|zoom"}\n{"act":"motion","id":"zoomIn|zoomOut"}\nRules: at most 5 actions');
  L.HELP += ' I can also do a one-tap "edit it for me", add a title (say "add a title saying My day"), cut or trim ("cut the first 3 seconds"), zoom in, and add transitions.';
})(typeof window !== 'undefined' ? window : globalThis);
