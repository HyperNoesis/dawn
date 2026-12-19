/* Smoke test for the Genesis AI chat (s55-agent.js): a tiny fake page, the real model, a fake gateway. Run: node tests/s55-agent-ui.test.js (from the genesis folder). */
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
/* ---- chat wiring ---- */
const hist = new M.History(); S.hist = hist; let undone = 0, changedN = 0, fits = 0; const toolCalls = [];
const btnUndo = { click() { undone++; const s = hist.undo(M.snap(S.p)); if (s) M.restore(S.p, s); } };
const realDoc = global.document;
global.document = Object.assign({}, realDoc, { getElementById: () => null, querySelector: () => null });
Object.assign(global.EdUI, { changed: () => { changedN++; }, fitStage: () => { fits++; }, openTool: (id) => { toolCalls.push(id); S.tool = id; }, closeTool: () => { S.tool = null; } });
global.EdUI.hooks.afterTools = global.EdUI.hooks.afterTools || [];
global.document.getElementById = (i) => (i === 'btnUndo' ? btnUndo : null);
require('../js/ed/s55-agent-logic.js'); require('../js/ed/s55-agent.js');
const A = global.EdAgent, PA = PANELS.agent, E = global.EdCreate;
const body = () => { const b = h('div'); PA.build(b); return b; };
global.GenesisAI = { check: async () => ({ ready: true, reason: '' }), hasConsent: () => true, setConsent() {}, complete: async (o) => { global.__aiCalls = (global.__aiCalls || []).concat(o); return { text: '', usage: {}, truncated: false, json: global.__aiJson }; } };

(async () => {
  await t('Genesis AI is one entry in the tool row and the old one is gone', () => {
    assert.strictEqual(global.EdUI.kit.ROOT.filter((r) => r[0] === 'agent').length, 1); assert(!global.EdUI.kit.ROOT.some((r) => r[0] === 'genai'));
    const out = [['smart', 'Smart tools', 'sparkles']]; global.EdUI.hooks.clipActions.forEach((f) => f(clip, out)); assert.strictEqual(out.filter((o) => o[0] === 'agent').length, 1); assert(!out.some((o) => o[0] === 'genai'));
  });
  await t('empty chat offers starting points and an input, and all five tools stay one tap away', () => {
    S.tool = 'agent'; const b = body(); assert(/What should I do with your video/.test(textOf(b))); assert(findAll(b, (x) => x.attrs['data-quick']).length >= 5);
    assert(find(b, (x) => x.attrs['data-ag'] === 'input')); assert(byAct(b, 'ag-send')); assert(byAct(b, 'ag-all'));
  });
  await t('typing a request shows a plan and changes NOTHING until Apply', async () => {
    const before = M.snap(S.p); await A.send('make it vertical with a cinematic look and a bit louder'); await settle();
    assert.strictEqual(M.snap(S.p), before, 'no change before Apply'); const b = body(); assert(/Nothing changes until you tap Apply/.test(textOf(b)));
    assert(/Vertical 9:16/.test(textOf(b)) && /Cinema look/.test(textOf(b))); assert(byAct(b, 'ag-apply') && byAct(b, 'ag-skip')); assert.strictEqual((global.__aiCalls || []).length, 0, 'a plain request never calls the API');
  });
  await t('Apply is one edit with one Undo, and Undo restores it', async () => {
    const b = body(); const u0 = hist.u.length; await click(byAct(b, 'ag-apply'));
    assert.strictEqual(S.p.ratio, '9:16'); assert.strictEqual(clip.filter.id, 'cine'); assert.strictEqual(hist.u.length, u0 + 1, 'exactly one history step'); assert(fits >= 1 && changedN >= 1);
    const b2 = body(); assert(/Applied as one edit/.test(textOf(b2))); await click(byAct(b2, 'ag-undo')); assert.strictEqual(undone, 1); assert.strictEqual(S.p.ratio, '16:9'); assert.strictEqual(M.mainTrack(S.p).clips[0].filter.id, 'none', 'the filter is back after Undo'); assert(/Undone/.test(textOf(body())));
  });
  await t('Not now leaves the project alone', async () => {
    await A.send('make it black and white'); const before = M.snap(S.p); await click(byAct(body(), 'ag-skip')); assert.strictEqual(M.snap(S.p), before); assert(/Skipped. Nothing changed/.test(textOf(body())));
  });
  await t('asking for a tool opens it instead of pretending', async () => {
    await A.send('remove the ums'); const b = body(); const open = find(b, (x) => x.attrs['data-act'] === 'ag-open' && x.attrs['data-view'] === 'cut'); assert(open); await click(open);
    assert(toolCalls.includes('genai')); assert.strictEqual(E.ST.view, 'cut');
  });
  await t('what it cannot do is said plainly and costs nothing', async () => {
    const n0 = (global.__aiCalls || []).length; await A.send('generate an image of a lion'); await settle(); assert(/AI Image/.test(textOf(body())), 'points to AI Image'); await A.send('make an ai avatar of me'); await settle(); assert(/not part of Genesis AI yet/.test(textOf(body()))); assert.strictEqual((global.__aiCalls || []).length, n0);
  });
  await t('an open question goes to Claude, and only checked actions come back', async () => {
    global.__aiJson = { reply: 'Try lifting the shadows a little.', steps: [{ act: 'adjust', key: 'sh', delta: 999 }, { act: 'wipe_project' }] }; const n0 = (global.__aiCalls || []).length;
    await A.send('why does my video look flat?'); await settle(); assert.strictEqual((global.__aiCalls || []).length, n0 + 1); assert.strictEqual(global.__aiCalls[n0].task, 'assist');
    assert(!/Interview/.test(global.__aiCalls[n0].prompt), 'no file names are sent'); const b = body(); assert(/lifting the shadows/.test(textOf(b))); assert(/Raise shadows by 40/.test(textOf(b))); assert(!/wipe/.test(textOf(b)));
    await click(byAct(b, 'ag-skip'));
  });
  await t('when AI is off an open question gets the honest help text, not a guess', async () => {
    global.GenesisAI.check = async () => ({ ready: false, reason: 'off' }); E.ST.aiAt = 0; await A.send('what is the best time to post?'); await settle(); assert(/On this device I can/.test(textOf(body())));
  });
  await t('edits that need a video say so before doing anything', async () => {
    const keep = S.p; S.p = M.newProject('Empty', '16:9'); await A.send('make it brighter'); assert(/Add a video to the timeline first/.test(textOf(body()))); S.p = keep;
  });
  await t('there is no Genesis button in the top bar, and the tool row badge is small', async () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../js/ed/s55-agent.js'), 'utf8');
    assert(!/ag-fab|id: 'btnAgent'|#studio \.top/.test(src), 'nothing is added to the top bar');
    const css = require('fs').readFileSync(require('path').join(__dirname, '../css/s55-agent.css'), 'utf8'); assert(!/\.ag-fab|\.hx-ask/.test(css), 'the glowing button and the Home card styles are gone');
    assert(/genesis-logo-atelier\.png/.test(src) && !/genesis-q-(blue|navy)/.test(src), 'the real Genesis logo is used');
    const chip = /\.ag-chip\{[^}]*width:(\d+)px;height:(\d+)px/.exec(css); assert(chip && +chip[1] <= 26 && +chip[2] <= 26, 'badge is small');
  });
  await t('each change in a plan has a tick, and Apply only does the ticked ones', async () => {
    global.GenesisAI.check = async () => ({ ready: true, reason: '' }); S.p.ratio = '16:9'; clip.filter = { id: 'none', k: 100 };
    await A.send('make it vertical with a cinematic look'); let b = body(); const boxes = findAll(b, (x) => x.attrs['data-step'] !== undefined); assert.strictEqual(boxes.length, 2, 'one tick per change');
    boxes[1].checked = false; (boxes[1].listeners.change || []).forEach((f) => f({ target: boxes[1] })); await settle(); b = body();
    const ap = byAct(b, 'ag-apply'); assert(/Apply 1 of 2/.test(textOf(ap)), textOf(ap)); await click(ap);
    assert.strictEqual(S.p.ratio, '9:16'); assert.notStrictEqual(clip.filter.id, 'cine', 'the unticked change did not happen');
  });
  await t('"undo that" in the chat takes the last applied plan back', async () => {
    await A.send('undo that'); await settle(); assert.strictEqual(S.p.ratio, '16:9'); assert(/undone/i.test(textOf(body())));
    await A.send('undo that'); await settle(); assert(/nothing of mine to undo/.test(textOf(body())));
  });
  await t('help and thanks answer in the chat and cost nothing', async () => {
    const n0 = (global.__aiCalls || []).length; await A.send('what can you do?'); await A.send('thanks'); await settle();
    assert(/split at the playhead/.test(textOf(body())) && /Anytime/.test(textOf(body()))); assert.strictEqual((global.__aiCalls || []).length, n0);
  });
  await t('Claude is given the last few chat lines, and its follow-up ideas show as chips', async () => {
    global.__aiJson = { reply: 'A softer grade could help.', steps: [], ideas: ['Make it a bit warmer', 'Add captions'] }; const n0 = (global.__aiCalls || []).length;
    await A.send('how do I make this feel calmer?'); await settle(); const call = global.__aiCalls[n0];
    assert(Array.isArray(call.messages) && call.messages[0].role === 'user' && call.messages[call.messages.length - 1].role === 'user', 'messages alternate and end with the person');
    for (let i = 1; i < call.messages.length; i++) assert.notStrictEqual(call.messages[i].role, call.messages[i - 1].role);
    assert(!/Interview/.test(JSON.stringify(call.messages)), 'no file names are sent'); assert(call.messages.length >= 3, 'earlier chat lines are included');
    const chips = findAll(body(), (x) => x.attrs['data-idea']); assert.deepStrictEqual(chips.map((x) => textOf(x)), ['Make it a bit warmer', 'Add captions']);
  });
  console.log('\n' + n + ' checks passed'); if (fails.length) process.exit(1);
})();
