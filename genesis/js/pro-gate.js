/* The paywall. Off unless VS.config.paywall is true. Locks what carries the Pro mark (js/pro.js, js/ed/pro-tags.js).
   This runs in the browser, so a determined person can get round it: anything that costs money per use must also be checked on the server. */
(function (root) {
  'use strict';
  const RANK = { free: 0, pro: 1, studio: 2 };
  const STUDIO = '.tool-tab[data-target="panel-live"], a[href="call.html"]';
  const STUDIO_HEADINGS = ['use a second phone', 'director mode'];
  /* 'pro', 'studio' or null (free) for the thing that was tapped. */
  function need(el) {
    if (!el || !el.closest) return null;
    if (el.closest(STUDIO)) return 'studio';
    if (el.closest('[data-pro], a[data-gem], button[data-gem]')) return 'pro';
    const control = el.closest('button, input, select, textarea, label, a');
    if (!control) return null;
    if (control.querySelector('[data-gem]') || control.closest('[data-gem]')) return 'pro';
    for (let p = control.parentElement; p && p !== document.body; p = p.parentElement) {
      const h = p.querySelector(':scope > h3[data-gem], :scope > h4[data-gem]');
      if (h) return STUDIO_HEADINGS.indexOf(h.textContent.trim().toLowerCase()) >= 0 ? 'studio' : 'pro';
    }
    return null;
  }
  const allows = (plan, level) => !level || (RANK[plan] || 0) >= RANK[level];
  root.GenesisGate = { need, allows };
  if (typeof module !== 'undefined') module.exports = root.GenesisGate;
  if (typeof document === 'undefined') return;

  const cfg = () => (root.VS && root.VS.config) || {};
  const KEY = 'genesis.plan';
  let plan = 'free';
  try { const c = JSON.parse(localStorage.getItem(KEY)); if (c && c.until > Date.now()) plan = c.plan; } catch (e) {}
  async function refresh() {
    try {
      const auth = root.VS && root.VS.auth;
      if (!cfg().paywall || !auth || auth.mode !== 'supabase') return;
      const t = await auth.getAccessToken(); if (!t) return;
      const r = await fetch(cfg().supabaseUrl + '/rest/v1/subscriptions?select=plan,expires_at&limit=1', { headers: { apikey: cfg().supabaseAnonKey, Authorization: 'Bearer ' + t } });
      if (!r.ok) return;   // offline or unreachable: keep what was last confirmed
      const d = (await r.json())[0], until = d ? Date.parse(d.expires_at) : 0;
      plan = d && until > Date.now() ? d.plan : 'free';
      localStorage.setItem(KEY, JSON.stringify({ plan, until }));
    } catch (e) {}
  }
  function block(e) {
    if (!cfg().paywall) return;
    const level = need(e.target);
    if (allows(plan, level)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === 'click' && root.confirm('This is part of Genesis ' + (level === 'studio' ? 'Studio' : 'Pro') + '. See the plans?')) root.open('subscription.html', '_blank');
  }
  ['click', 'pointerdown', 'change', 'input'].forEach((n) => document.addEventListener(n, block, true));
  if (document.readyState === 'complete') refresh(); else root.addEventListener('load', refresh);
})(typeof window !== 'undefined' ? window : globalThis);
