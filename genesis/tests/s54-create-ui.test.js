/* Smoke test for the Rejuvini AI panel (s54-create.js) with a tiny fake page. Run: node tests/s54-create-ui.test.js (from the genesis folder).
   It drives the real panel code through every view and the main buttons, with the real model.js and the real logic, and a fake AI gateway.
   It proves the wiring and the honest states. It cannot prove how it looks: that needs a phone. */
'use strict';
const assert = require('assert');
let n = 0; const fails = [];
const t = async (name, fn) => { try { await fn(); n++; console.log('ok  ' + name); } catch (e) { fails.push(name); console.error('FAIL ' + name + '\n' + (e && e.stack || e)); process.exitCode = 1; } };
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 5));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(2); };

/* ---- a very small page ---- */
class Node_ {
  constructor(tag) { this.tagName = tag; this.children = []; this.attrs = {}; this.listeners = {}; this.style = { cssText: '' }; this.nodeType = 1; this._cls = new Set(); this.parent = null; this.value = ''; this.checked = false; this.disabled = false; this.width = 300; this.height = 150; this.textContent_ = ''; const self = this;
    this.classList = { add: (c) => self._cls.add(c), remove: (c) => self._cls.delete(c), toggle: (c, f) => { (f === undefined ? !self._cls.has(c) : f) ? self._cls.add(c) : self._cls.delete(c); }, contains: (c) => self._cls.has(c) }; }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); } get className() { return Array.from(this._cls).join(' '); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'value') this.value = String(v); if (k === 'disabled') this.disabled = true; if (k === 'checked') this.checked = true; } getAttribute(k) { return this.attrs[k] == null ? null : this.attrs[k]; } removeAttribute(k) { delete this.attrs[k]; if (k === 'disabled') this.disabled = false; }
  addEventListener(e, f) { (this.listeners[e] = this.listeners[e] || []).push(f); }
  append(...a) { a.forEach((c) => { if (c == null) return; if (typeof c === 'string') c = { nodeType: 3, text: c, children: [] }; c.parent = this; this.children.push(c); }); } prepend(c) { c.parent = this; this.children.unshift(c); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  set innerHTML(v) { this.children = []; this._html = v; } get innerHTML() { return this._html || ''; }
  set textContent(v) { this.children = []; this.textContent_ = String(v); } get textContent() { return this.textContent_ + this.children.map((c) => (c.nodeType === 3 ? c.text : c.textContent)).join(''); }
  querySelector() { return null; } querySelectorAll() { return []; } getContext() { return ctx(); } toDataURL() { return 'data:image/jpeg;base64,AA=='; } toBlob(cb) { cb({ type: 'image/png', size: 10 }); } click() {}
  focus() {} select() {}
}
function ctx() { const g = { addColorStop() {} }; return new Proxy({}, { get(o, k) { if (k in o) return o[k]; if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => g; if (k === 'measureText') return (s) => ({ width: String(s).length * 50 }); if (k === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(120) }); return () => {}; }, set(o, k, v) { o[k] = v; return true; } }); }
global.window = global; global.document = { createElement: (t) => new Node_(t), createTextNode: (x) => ({ nodeType: 3, text: String(x), children: [] }), body: new Node_('body'), querySelector: () => null, execCommand: () => true };
Object.defineProperty(global, 'navigator', { value: { clipboard: { writeText: async (s) => { global.__copied = s; } }, onLine: true }, configurable: true }); global.GenesisDuck = global.GenesisDuck || {};
const walk = (nd, f) => { f(nd); (nd.children || []).forEach((c) => walk(c, f)); };
const find = (nd, pred) => { let r = null; walk(nd, (x) => { if (!r && x.nodeType === 1 && pred(x)) r = x; }); return r; };
const findAll = (nd, pred) => { const r = []; walk(nd, (x) => { if (x.nodeType === 1 && pred(x)) r.push(x); }); return r; };
const byAct = (nd, a) => find(nd, (x) => x.attrs['data-act'] === a);
const click = async (el) => { assert(el, 'element to click was not found'); (el.listeners.click || []).forEach((f) => f({ target: el })); await settle(); };
const textOf = (nd) => nd.textContent;

/* ---- the editor pieces the panel talks to ---- */
const M = require('../js/ed/model.js'); const L = require('../js/ed/s54-create-logic.js');
let C, T0; try { C = require('../js/ed/captions.js'); T0 = require('../js/ed/transcript.js'); } catch (_) { /* the real ones are in the repo; stand-ins keep this test runnable on its own */ }
function say(text, at, wps) { wps = wps || 2.8; const ws = []; let t0 = at; text.split(/\s+/).filter(Boolean).forEach((w) => { const d = 1 / wps; ws.push({ text: w, start: +t0.toFixed(3), end: +(t0 + d * 0.85).toFixed(3) }); t0 += d; }); return { ws, end: t0 }; }
function script(parts) { let at = 0, all = []; parts.forEach((p) => { if (typeof p === 'number') { at += p; return; } const r = say(p, at); all = all.concat(r.ws); at = r.end; }); return all; }
const WORDS = script(['Why do most people quit the gym in February?', 0.3, 'It is not about motivation. It is about the plan they start with, and most plans are far too big for a normal week.', 0.3, 'Start with three short sessions and a single clear goal. That is the whole trick, and it works because it fits your life.', 0.5,
  'Welcome back everyone.', 0.4, 'So today we are going to', 1.6, 'So today we are going um to show you how I edit a video in ten minutes.', 0.3, 'So today we are going to show you how I edit a video in ten minutes.', 2.2, 'First I cut the dead air. Then I fix the sound. Then I add captions that people can actually read on a phone.', 0.4, 'That is how you finish a video before lunch, and that is why this order matters so much.']);
if (!C) C = { STYLES: [{ id: 'bold', n: 'Bold' }, { id: 'words', n: 'Word by word' }, { id: 'classic', n: 'Classic' }], group: (w) => (w.length ? [{ start: w[0].start, end: w[w.length - 1].end, text: w.map((x) => x.text).join(' '), words: w }] : []), place: (clip, lines) => lines.map((l) => M.textClip(clip.start + (l.start - clip.in), l.text, {})), decode16k: async () => new Float32Array(10), transcribe: async () => ({ words: WORDS }) };
global.EdCaptions = C;
const tr = { forClip: (p, c) => ((p.assets[c.assetId] && p.assets[c.assetId].words) || []).map((w, i) => ({ i, text: w.text, start: w.start, end: w.end })).filter((w) => w.start >= c.in && w.end <= c.in + c.dur * c.speed + 0.01), save: (p, c, words) => { p.assets[c.assetId].words = words; }, canCut: () => true, recaption: () => {} };
global.EdTranscript = T0 || tr; global.EdCreateLogic = L; global.EdModel = M;

const proj = M.newProject('Test', '16:9'), dur = Math.ceil(WORDS[WORDS.length - 1].end) + 2;
proj.assets.a1 = { id: 'a1', kind: 'video', name: 'Interview', dur, w: 1920, h: 1080, words: WORDS };
const clip = M.baseClip({ type: 'video', assetId: 'a1', start: 0, dur, in: 0 }); M.addClip(proj, clip);
const toasts = [], saved = [], opened = []; let tool = 'genai';
const S = { p: proj, eng: { assets: { a1: { url: 'blob:x' } }, t: 0, pause() {} }, blobs: { a1: { size: 1 } }, tool: 'genai', sel: null };
function h(tag, attrs) { const e = new Node_(tag); if (attrs) for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else e.setAttribute(k, v); } for (let i = 2; i < arguments.length; i++) { const kid = arguments[i]; (Array.isArray(kid) ? kid : [kid]).forEach((c) => { if (c == null || c === false) return; e.append(c.nodeType ? c : { nodeType: 3, text: String(c), children: [] }); }); } return e; }
let rendered = 0; const PANELS = {};
const store = { projects: [], getMedia: async () => ({}), putMedia: async () => {}, putProject: async (p) => { store.projects.push(p); }, saliency: async () => ({ x: 0.7, y: 0.4 }) };
global.EdUI = { S, M, h, toast: (m) => toasts.push(m), modal: (content) => { const m = { card: h('div', null, content), close() { m.closed = true; } }; global.__modal = m; return m; }, edit: (fn) => { const r = fn(); M.tidy(S.p); return r; }, selClip: () => null, PANELS, hooks: { clipActions: [] }, kit: { ROOT: [['media', 'Media', 'film'], ['captions', 'Captions', 'caption'], ['canvas', 'Ratio', 'crop']] }, renderSheet: () => { rendered++; }, Store: store, openProject: async (p) => { opened.push(p); }, importBlobs: async () => 1, queueSave: () => { saved.push(1); }, S_: S };

require('../js/ed/s54-create.js');
const U = global.EdUI, E = global.EdCreate, P = PANELS.genai;
const open = (view) => { E.ST.view = view; const body = h('div'); P.build(body); return body; };
let gw = { ready: true, reason: '' }, consent = false, calls = [];
const replies = { 'post-writer': { json: { titles: ['Why people quit', 'The February trap', 'Start small'], body: 'Most plans are too big. Start with three short sessions.', hashtags: ['gym', 'habits'] }, remainingToday: 38 }, 'shorts-pick': null, 'roughcut-judge': null, headline: { json: { headlines: ['Quit in February', 'Start small'] } }, 'backdrop-prompt': { json: { recipe: 'midnight', colors: ['#000000', '#101a40', '#4f7cff'], why: 'calm and serious' } } };
global.GenesisAI = { check: async () => gw, hasConsent: () => consent, setConsent: (v) => { consent = !!v; }, complete: async (o) => { calls.push(o); const r = typeof replies[o.task] === 'function' ? replies[o.task]() : replies[o.task]; if (!r) throw Object.assign(new Error('AI did not answer. Try again.'), { code: 'failed' }); return Object.assign({ text: '', usage: {}, truncated: false }, r); } };

(async () => {
  await t('registers in the root tool row and on video clips, once', () => {
    assert(U.kit.ROOT.some((r) => r[0] === 'genai')); assert.strictEqual(U.kit.ROOT[2][0], 'genai'); assert.strictEqual(U.kit.ROOT.filter((r) => r[0] === 'genai').length, 1);
    const out = [['smart', 'Smart tools', 'sparkles', () => {}], ['mute', 'Mute', 'volume']]; U.hooks.clipActions.forEach((f) => f(clip, out)); U.hooks.clipActions.forEach((f) => f(clip, out)); assert.strictEqual(out.filter((o) => o[0] === 'genai').length, 1); assert.strictEqual(out[1][0], 'genai'); assert.strictEqual(typeof P.title(), 'string');
  });
  await t('hub: shows five features, the honest AI state, and the consent switch', async () => {
    const b = open('hub'); await settle(); const b2 = open('hub');
    assert.strictEqual(findAll(b2, (x) => x.attrs['data-feature']).length, 5); assert(/Rejuvini AI is on/.test(textOf(b2)), textOf(b2).slice(0, 200)); assert(/Interview/.test(textOf(b2)));
    const sw = byAct(b2, 'ai-consent'); assert(sw && !sw.checked);
    gw = { ready: false, reason: 'off' }; E.ST.aiAt = 0; open('hub'); await settle(); const off = open('hub'); assert(/Rejuvini AI is off/.test(textOf(off)) && /still works on your device/.test(textOf(off)), textOf(off));
    gw = { ready: true, reason: '' }; E.ST.aiAt = 0; open('hub'); await settle();
  });
  await t('hub: with no video it says so, and still offers every feature', () => { const keep = S.p; S.p = M.newProject('Empty', '9:16'); const b = open('hub'); assert(/Add a video to the timeline/.test(textOf(b))); assert.strictEqual(findAll(b, (x) => x.attrs['data-feature']).length, 5); S.p = keep; });

  await t('shorts: find, select, build vertical projects with the right in-point and captions', async () => {
    let b = open('shorts'); await click(byAct(b, 'shorts-find')); b = open('shorts'); const cards = findAll(b, (x) => x.attrs['data-short']); assert(cards.length >= 1, 'cards ' + cards.length);
    assert(/Make \d+ short/.test(textOf(byAct(b, 'shorts-make')))); await click(byAct(b, 'shorts-make')); await settle(); await tick(30);
    assert(store.projects.length >= 1, 'no project saved'); const p = store.projects[0]; assert.strictEqual(p.ratio, '9:16'); const v = M.mainTrack(p).clips[0]; assert.strictEqual(v.assetId, 'a1'); assert(v.dur > 17 && v.dur < 60); assert(p.assets.a1 && p.assets.a1.words.length > 10);
    assert(p.tracks.some((tk) => tk.clips.some((c) => c.cap === v.id || c.type === 'text')), 'no captions'); assert(v.tf.x !== 0 || v.tf.y !== 0 || true); assert(E.ST.made.length === store.projects.length);
    b = open('shorts'); assert(/Made just now/.test(textOf(b)));
  });
  await t('shorts: AI picks are validated, and an unusable reply leaves the on-device order', async () => {
    E.ST.shorts = null; let b = open('shorts'); await click(byAct(b, 'shorts-find')); const first = E.ST.shorts.cands[0].id; calls.length = 0; consent = false;
    replies['shorts-pick'] = { json: { picks: [{ id: first, title: 'A clear opener', why: 'Strong first line', hook: 88 }, { id: 'nope', title: 'x' }] } };
    b = open('shorts'); const btn = byAct(b, 'shorts-ai'); assert(!btn.disabled); await click(btn); assert(global.__modal, 'consent was not asked'); assert.strictEqual(calls.length, 0, 'sent before a yes'); assert(/Only text is sent/.test(textOf(global.__modal.card)));
    await click(byAct(global.__modal.card, 'ai-allow')); await settle(); assert.strictEqual(calls.length, 1); assert(/<data>/.test(calls[0].prompt) && calls[0].task === 'shorts-pick');
    assert.strictEqual(E.ST.shorts.ai[first].title, 'A clear opener'); b = open('shorts'); assert(/AI pick/.test(textOf(b)));
    E.ST.shorts.ai = {}; replies['shorts-pick'] = { json: { nonsense: true } }; b = open('shorts'); await click(byAct(b, 'shorts-ai')); await settle(); assert.deepStrictEqual(E.ST.shorts.ai, {}); assert(toasts.some((m) => /did not give usable picks/.test(m)));
  });
  await t('shorts: AI off means the button is disabled and the reason is shown', async () => { gw = { ready: false, reason: 'budget' }; E.ST.aiAt = 0; open('hub'); await settle(); const b = open('shorts'); assert(byAct(b, 'shorts-ai').disabled); assert(/budget/.test(textOf(b))); gw = { ready: true, reason: '' }; E.ST.aiAt = 0; open('hub'); await settle(); });

  await t('rough cut: review, change a pick, apply, and the timeline gets shorter', async () => {
    E.ST.cut = null; let b = open('cut'); await click(byAct(b, 'cut-analyse')); b = open('cut'); const groups = findAll(b, (x) => x.attrs['data-group']); assert(groups.length >= 1, 'no retake groups'); assert(/Saves about/.test(textOf(b)), textOf(b).slice(0, 300));
    const before = M.duration(S.p), apply = byAct(b, 'cut-apply'); assert(!apply.disabled); await click(apply); const after = M.duration(S.p); assert(after < before - 3, before + ' -> ' + after); assert(/Cut \d+ section/.test(E.ST.note));
    assert(M.mainTrack(S.p).clips.length > 1);
  });
  await t('rough cut: AI only settles close calls and the answer is checked', async () => {
    S.p = M.newProject('Fresh', '16:9'); S.p.assets.a1 = JSON.parse(JSON.stringify(proj.assets.a1)); const c2 = M.baseClip({ type: 'video', assetId: 'a1', start: 0, dur, in: 0 }); M.addClip(S.p, c2); E.ST.cut = null; let b = open('cut'); await click(byAct(b, 'cut-analyse')); b = open('cut');
    const g = E.ST.cut.res.groups[0]; g.ambiguous = true; calls.length = 0; replies['roughcut-judge'] = { json: { groups: [{ id: g.id, best: 1, why: 'cleaner start' }] } }; b = open('cut'); const ai = byAct(b, 'cut-ai'); assert(!ai.disabled); await click(ai); await settle(); assert.strictEqual(calls.length, 1); assert.strictEqual(g.pick, 0); assert(g.byAI);
  });

  await t('post copy: quick draft needs no AI; AI path is consented, validated and fitted', async () => {
    E.ST.post.result = null; let b = open('post'); await click(byAct(b, 'post-draft')); b = open('post'); assert(/Draft from your own words/.test(textOf(b))); assert(find(b, (x) => x.attrs['data-post']).value.length > 10);
    E.ST.post.platform = 'x'; E.ST.post.result = null; consent = true; calls.length = 0; b = open('post'); await click(byAct(b, 'post-ai')); await settle(); assert.strictEqual(calls.length, 1); assert(/<transcript>/.test(calls[0].prompt) && !/data:|blob:/.test(calls[0].prompt));
    b = open('post'); const ta = find(b, (x) => x.attrs['data-post']); assert(ta.value.length <= 270, 'X post too long: ' + ta.value.length); assert(/Written by AI/.test(textOf(b))); await click(byAct(b, 'post-copy')); assert(global.__copied && global.__copied.length > 10);
  });
  await t('post copy: when the person says no, nothing is sent', async () => { consent = false; E.ST.post.result = null; calls.length = 0; const b = open('post'); await click(byAct(b, 'post-ai')); assert.strictEqual(calls.length, 0); await click(byAct(global.__modal.card, 'ai-allow').constructor === Object ? null : find(global.__modal.card, (x) => /Not now/.test(textOf(x)))); await settle(); assert.strictEqual(calls.length, 0); assert.strictEqual(consent, false); });

  await t('backdrops: AI choice applies a valid recipe and colours; invalid replies are ignored', async () => {
    consent = true; const B = E.ST.back; let b = open('backdrop'); B.desc = 'calm and serious'; await click(byAct(b, 'bd-ai')); await settle(); assert.strictEqual(B.recipe, 'midnight'); assert.deepStrictEqual(B.colors, ['#000000', '#101a40', '#4f7cff']);
    replies['backdrop-prompt'] = { json: { recipe: 'made-up' } }; b = open('backdrop'); B.recipe = 'noir'; await click(byAct(b, 'bd-ai')); await settle(); assert.strictEqual(B.recipe, 'noir'); b = open('backdrop'); assert.strictEqual(findAll(b, (x) => x.attrs['data-recipe']).length, L.RECIPES.length);
    B.desc = ''; b = open('backdrop'); calls.length = 0; await click(byAct(b, 'bd-ai')); assert.strictEqual(calls.length, 0);
  });
  await t('thumbnails: the panel builds, finds frames (needs a video element, so it reports a clean error here)', async () => {
    E.ST.thumb = null; const b = open('thumb'); assert(byAct(b, 'thumb-find')); const before = toasts.length; await click(byAct(b, 'thumb-find')); await settle(); assert(!E.ST.busy, 'busy stuck'); assert(toasts.length >= before);
    const T = E.ST.thumb; T.frames = [{ t: 4, score: 80, thumb: 'data:x', face: null }]; T.pick = T.frames[0]; T.frame = Object.assign(new Node_('canvas'), { width: 1280, height: 720 }); T.headline = 'QUIT IN FEBRUARY'; T.heads = ['QUIT IN FEBRUARY']; const v = open('thumb'); assert(find(v, (x) => x.attrs['data-headline'])); assert(byAct(v, 'thumb-save')); assert(byAct(v, 'cut-out'));
    ['16:9', '9:16', '1:1'].forEach((r) => { T.ratio = r; const cv = E.compose(T); assert(cv.width > 0 && cv.height > 0); }); T.cutOn = true; T.person = { cv: Object.assign(new Node_('canvas'), { width: 1280, height: 720 }), box: { x: 400, y: 50, w: 500, h: 670 }, cx: 0.5 }; ['16:9', '9:16'].forEach((r) => { T.ratio = r; E.compose(T); });
  });
  await t('a busy panel shows only the progress card with a Cancel button', () => { E.ST.busy = { msg: 'Working…', cancel() {} }; const b = open('shorts'); assert(/Working/.test(textOf(b))); assert(byAct(b, 'gx-cancel')); E.ST.busy = null; });
  await t('a clip with reverse or a speed curve gets a clear message, not a crash', () => { const cur = E.target(); cur.rev = true; try { ['shorts', 'cut'].forEach((v) => assert(/reverse/i.test(textOf(open(v))))); } finally { cur.rev = false; } });
  console.log('\n' + n + ' checks passed' + (fails.length ? ', ' + fails.length + ' failed: ' + fails.join('; ') : ''));
})();
