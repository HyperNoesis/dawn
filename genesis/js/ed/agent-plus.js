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
  L.HELP += ' I can also do a one-tap "edit it for me", and add a title (say "add a title saying My day").';
})(typeof window !== 'undefined' ? window : globalThis);
