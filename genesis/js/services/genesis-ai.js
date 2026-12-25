/* GenesisAI: the app-wide front door to the Claude API. Any page can use it:  const r = await GenesisAI.complete({ task: 'assist', prompt: '...' }).
   The API key is NOT here and never will be. It lives on the server (server/ai-gateway.js, env ANTHROPIC_API_KEY). This file only knows
   the gateway address and the person's own sign-in. Every call names a task; the server decides model, size limits and budget.
   Features should work without it and treat it as an upgrade: check `await GenesisAI.available()` first and keep an on-device path. */
(function (root) {
  'use strict';
  const VS = root.VS = root.VS || {};
  const CONSENT_KEY = 'genesis.ai.consent.v1';

  class AIError extends Error { constructor(code, message, extra) { super(message); this.name = 'AIError'; this.code = code; Object.assign(this, extra || {}); } }

  function gatewayUrl() {
    const c = (VS.config || {});
    if (c.aiGatewayUrl) return String(c.aiGatewayUrl).replace(/\/+$/, '');
    const s = String(c.signalingUrl || '');
    return s ? s.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:').replace(/\/+$/, '') : '';
  }
  function imageGatewayUrl() {
    const c = (VS.config || {});
    if (c.imageGatewayUrl) return String(c.imageGatewayUrl).replace(/\/+$/, '');
    return gatewayUrl();
  }
  let health = null, healthAt = 0;
  async function check(opt) {
    const base = gatewayUrl(), f = (opt && opt.fetch) || root.fetch;
    if (!base) return { ready: false, reason: 'none' };
    if (health && Date.now() - healthAt < 60000 && !(opt && opt.fresh)) return health;
    try {
      const r = await f(base + '/api/ai/health', { cache: 'no-store' });
      const j = r.ok ? await r.json() : null;
      health = j && j.ok ? { ready: !!(j.ready && j.budgetLeft), reason: j.ready ? (j.budgetLeft ? '' : 'budget') : 'off', tasks: j.tasks || [] } : { ready: false, reason: 'down' };
    } catch (_) { health = { ready: false, reason: 'offline' }; }
    healthAt = Date.now(); return health;
  }
  const available = async (opt) => (await check(opt)).ready;
  async function token() { try { return VS.auth && VS.auth.getAccessToken ? await VS.auth.getAccessToken() : null; } catch (_) { return null; } }

  /* o: { task, prompt | messages, system?, json?, tier?, signal?, timeoutMs?, fetch? } -> { text, json, usage, remainingToday, model } */
  async function complete(o) {
    const base = gatewayUrl(), f = o.fetch || root.fetch;
    if (!base) throw new AIError('not_ready', 'AI is not set up for this app yet.');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AIError('offline', 'You are offline. This works on your device without AI.');
    const t = await token(); if (!t) throw new AIError('sign_in', 'Sign in to use AI tools.');
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), o.timeoutMs || 70000);
    if (o.signal) o.signal.addEventListener('abort', () => ac.abort(), { once: true });
    let r, j = null;
    try {
      r = await f(base + '/api/ai/complete', { method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
        body: JSON.stringify({ task: o.task, prompt: o.prompt, messages: o.messages, system: o.system, json: !!o.json, tier: o.tier, prefer: o.prefer, image: o.image }) });
      try { j = await r.json(); } catch (_) { /* not json */ }
    } catch (e) { throw new AIError(o.signal && o.signal.aborted ? 'cancelled' : 'offline', o.signal && o.signal.aborted ? 'Cancelled.' : 'Could not reach AI. Check your connection.'); }
    finally { clearTimeout(timer); }
    const good = () => { if (!r.ok || !j || !j.ok) throw new AIError((j && j.code) || 'failed', (j && j.error) || 'AI did not answer. Try again.', { status: r.status }); };
    good();
    const left = j.remainingToday;
    /* agent jobs run in the background: ask every few seconds, for up to eight minutes */
    for (let n = 0; j.pending; n++) {
      if (n >= 96) throw new AIError('failed', 'That is taking too long. Try a smaller task.');
      await new Promise((ok) => { const t = setTimeout(ok, 5000); if (o.signal) o.signal.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
      if (o.signal && o.signal.aborted) throw new AIError('cancelled', 'Stopped.');
      const job = j.pending;
      try { r = await f(base + '/api/ai/agent', { method: 'POST', signal: o.signal && AbortSignal.any ? AbortSignal.any([o.signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify({ job }) }); j = await r.json(); }
      catch (_) { j = { pending: job }; continue; }   // a dropped signal is not a failed job
      good();
    }
    j.remainingToday = left;
    return { sources: j.sources, searches: j.searches, text: j.text, json: j.json, usage: j.usage, remainingToday: j.remainingToday, model: j.model, truncated: !!j.truncated };
  }
  /* One-use tokens for a live voice call. */
  async function live(context) {
    const base = gatewayUrl(), t = await token(); if (!t) throw new AIError('sign_in', 'Sign in to use AI tools.');
    const r = await root.fetch(base + '/api/ai/live', { method: 'POST', signal: AbortSignal.timeout(25000), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify({ context }) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.ok) throw new AIError((j && j.code) || 'failed', (j && j.error) || 'Live voice did not start.');
    return j.sessions;
  }

  /* Anything typed or heard leaves the device only after a clear yes. `what` is one plain sentence naming what is sent. */
  const hasConsent = () => { try { return localStorage.getItem(CONSENT_KEY) === '1'; } catch (_) { return false; } };
  const setConsent = (on) => { try { if (on) localStorage.setItem(CONSENT_KEY, '1'); else localStorage.removeItem(CONSENT_KEY); } catch (_) { /* private mode */ } };

  /* ---- Pictures: FLUX.2 Klein through the same gateway host (server/ai-image.js). Create from words, edit one picture, or combine up to 4. ---- */
  const IMG_CONSENT_KEY = 'genesis.ai.image.consent.v1';
  let imgHealth = null, imgHealthAt = 0;
  async function imageCheck(opt) {
    const base = imageGatewayUrl(), f = (opt && opt.fetch) || root.fetch;
    if (!base) return { ready: false, reason: 'none' };
    if (imgHealth && Date.now() - imgHealthAt < 60000 && !(opt && opt.fresh)) return imgHealth;
    try {
      const r = await f(base + '/api/ai/image/health', { cache: 'no-store' });
      const j = r.ok ? await r.json() : null;
      imgHealth = j && j.ok ? { ready: !!(j.ready && j.budgetLeft), reason: j.reason || (j.ready ? (j.budgetLeft ? '' : 'budget') : 'off'), configured: j.configured || {}, limits: j.limits || {}, neuronsLeft: j.neuronsLeft, model: j.model } : { ready: false, reason: 'down' };
    } catch (_) { imgHealth = { ready: false, reason: 'offline' }; }
    imgHealthAt = Date.now(); return imgHealth;
  }
  const b64Blob = (b64, mime) => { const bin = atob(b64), n = bin.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: mime || 'image/png' }); };
  /* o: { prompt, width?, height?, seed?, guidance?, refs?: [dataUrl x up to 4, each at most 512 px], signal?, timeoutMs?, fetch? } -> { blob, mime, width, height, seed, mode, remainingToday, neuronsLeft } */
  async function image(o) {
    const base = imageGatewayUrl(), f = o.fetch || root.fetch;
    if (!base) throw new AIError('not_ready', 'AI pictures are not set up for this app yet.');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AIError('offline', 'You are offline. AI pictures need a connection.');
    const t = await token(); if (!t) throw new AIError('sign_in', 'Sign in to make AI pictures.');
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), o.timeoutMs || 150000);
    if (o.signal) o.signal.addEventListener('abort', () => ac.abort(), { once: true });
    let r, j = null;
    try {
      r = await f(base + '/api/ai/image', { method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
        body: JSON.stringify({ prompt: o.prompt, width: o.width, height: o.height, seed: o.seed, guidance: o.guidance, refs: o.refs || [] }) });
      try { j = await r.json(); } catch (_) { /* not json */ }
    } catch (e) { throw new AIError(o.signal && o.signal.aborted ? 'cancelled' : 'offline', o.signal && o.signal.aborted ? 'Cancelled.' : 'Could not reach AI. Check your connection.'); }
    finally { clearTimeout(timer); }
    if (!r.ok || !j || !j.ok || !j.image) throw new AIError((j && j.code) || 'failed', (j && j.error) || 'AI did not make a picture. Try again.', { status: r.status });
    imgHealthAt = 0;
    return { blob: b64Blob(j.image, j.mime), mime: j.mime, width: j.width, height: j.height, seed: j.seed, mode: j.mode, remainingToday: j.remainingToday, neuronsLeft: j.neuronsLeft };
  }
  /* Pictures (yours or from your video) leave the device only after a clear yes, asked separately from the text consent above. */
  const hasImageConsent = () => { try { return localStorage.getItem(IMG_CONSENT_KEY) === '1'; } catch (_) { return false; } };
  const setImageConsent = (on) => { try { if (on) localStorage.setItem(IMG_CONSENT_KEY, '1'); else localStorage.removeItem(IMG_CONSENT_KEY); } catch (_) { /* private mode */ } };

  root.GenesisAI = { live, complete, available, check, gatewayUrl, imageGatewayUrl, hasConsent, setConsent, AIError, image, imageCheck, hasImageConsent, setImageConsent };
  if (typeof module !== 'undefined') module.exports = root.GenesisAI;
})(typeof window !== 'undefined' ? window : globalThis);
