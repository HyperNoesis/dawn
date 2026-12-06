'use strict';
const assert = require('assert');
const C = require('../../js/splash-core.js').VS.SplashCore;

// ---- params ----
assert.deepStrictEqual(C.parseParams(''), { stay: false, nosplash: false, force: false, guest: false, route: false });
assert.strictEqual(C.parseParams('?stay=1').stay, true);
assert.strictEqual(C.parseParams('?nosplash=1&guest=1').nosplash, true);
assert.strictEqual(C.parseParams('?splash=force').force, true);
assert.strictEqual(C.parseParams('?stay=0').stay, false, 'only =1 turns a switch on');

// ---- page kinds ----
assert.strictEqual(C.pageKind('/'), 'landing');
assert.strictEqual(C.pageKind('/dawn/genesis/index.html'), 'landing');
assert.strictEqual(C.pageKind('/landing.html'), 'landing');
assert.strictEqual(C.pageKind('/genesis/home.html'), 'home');
assert.strictEqual(C.pageKind('/studio.html'), 'other');
assert.strictEqual(C.pageKind('/auth.html'), 'other');

// ---- lite rule matches the landing page's own rule ----
assert.strictEqual(C.isLite({ saveData: true }), true);
assert.strictEqual(C.isLite({ deviceMemory: 4 }), true, 'Redmi-class phones report 4 GB');
assert.strictEqual(C.isLite({ deviceMemory: 8, hardwareConcurrency: 8 }), false);
assert.strictEqual(C.isLite({ coarsePointer: true, hardwareConcurrency: 4 }), true);
assert.strictEqual(C.isLite({ coarsePointer: false, hardwareConcurrency: 4 }), false, 'a 4-core desktop is not lite');

// ---- account hint ----
const fake = (o) => ({ get length() { return Object.keys(o).length; }, key: (i) => Object.keys(o)[i] || null, getItem: (k) => (k in o ? o[k] : null) });
assert.strictEqual(C.hasAccountHint(fake({})), false);
assert.strictEqual(C.hasAccountHint(fake({ vs_session: JSON.stringify({ email: 'a@b.c' }) })), true, 'local account session');
assert.strictEqual(C.hasAccountHint(fake({ vs_session: 'not json' })), false, 'garbage never throws');
assert.strictEqual(C.hasAccountHint(fake({ vs_session: JSON.stringify({}) })), false);
const NOW = 1_800_000_000_000;
assert.strictEqual(C.hasAccountHint(fake({ 'sb-abc-auth-token': JSON.stringify({ access_token: 'x', expires_at: NOW / 1000 + 600 }) }), NOW), true, 'live supabase session');
assert.strictEqual(C.hasAccountHint(fake({ 'sb-abc-auth-token': JSON.stringify({ access_token: 'x', expires_at: NOW / 1000 - 600 }) }), NOW), false, 'expired with no refresh token');
assert.strictEqual(C.hasAccountHint(fake({ 'sb-abc-auth-token': JSON.stringify({ access_token: 'x', expires_at: NOW / 1000 - 600, refresh_token: 'r' }) }), NOW), true, 'expired but refreshable');
assert.strictEqual(C.hasAccountHint(fake({ 'sb-abc-auth-token': JSON.stringify({ currentSession: { access_token: 'x', expires_at: NOW / 1000 + 5 } }) }), NOW), true, 'older nested format');
assert.strictEqual(C.hasAccountHint(fake({ 'other-auth-token': JSON.stringify({ access_token: 'x' }) })), false, 'only supabase keys count');
assert.strictEqual(C.hasAccountHint(null), false);

// ---- product switch: routing returning visitors is OFF for now, everyone gets splash -> landing ----
assert.strictEqual(C.ROUTE_RETURNING, false, 'for now: splash then landing page for everyone');
{
  const off = { route: false, page: 'landing', params: C.parseParams(''), hasAccount: true, isGuest: true, visits: 4, standalone: false, referrerSameOrigin: false, seenThisSession: false, handoff: false, automation: false };
  let q = C.decide(off);
  assert.deepStrictEqual([q.show, q.mode, q.go], [true, 'short', null], 'switch off: signed-in returning visitor stays on landing with the short splash');
  q = C.decide(Object.assign({}, off, { params: C.parseParams('?route=1') }));
  assert.strictEqual(q.go, 'home.html', '?route=1 turns routing on for one visit');
  q = C.decide(Object.assign({}, off, { params: C.parseParams('?guest=1') }));
  assert.strictEqual(q.go, null, 'switch off: a guest link also lands on the landing page');
}

// ---- decide(): landing (routing switched on) ----
const base = { route: true, page: 'landing', params: C.parseParams(''), hasAccount: false, isGuest: false, visits: 0, standalone: false, referrerSameOrigin: false, seenThisSession: false, handoff: false, automation: false };
const D = (o) => C.decide(Object.assign({}, base, o));
let r = D({});
assert.deepStrictEqual([r.show, r.mode, r.go], [true, 'full', null], 'brand new visitor: full splash, stays on landing');
r = D({ visits: 3 });
assert.deepStrictEqual([r.show, r.mode, r.go], [true, 'short', null], 'returning signed-out visitor: short splash, landing');
r = D({ visits: 3, hasAccount: true });
assert.deepStrictEqual([r.show, r.mode, r.go], [false, 'short', 'home.html'], 'signed-in: sent to Home before the landing page loads, short splash plays there');
r = D({ hasAccount: true });
assert.deepStrictEqual([r.mode, r.go], ['full', 'home.html'], 'first ever visit with an account (new device restore) still gets the full splash, on Home');
r = D({ visits: 2, isGuest: true });
assert.strictEqual(r.go, 'home.html', 'returning guest goes to their studio');
r = D({ params: C.parseParams('?guest=1') });
assert.strictEqual(r.go, 'home.html?guest=1', 'guest link is passed on so requireAuth can set the guest flag');
r = D({ visits: 5, hasAccount: true, referrerSameOrigin: true });
assert.strictEqual(r.go, null, 'clicking the logo inside the app keeps the landing page');
r = D({ visits: 5, hasAccount: true, params: C.parseParams('?stay=1') });
assert.strictEqual(r.go, null, '?stay=1 keeps the landing page');
r = D({ visits: 5, seenThisSession: true });
assert.strictEqual(r.show, false, 'not shown twice in one tab session');
r = D({ visits: 5, seenThisSession: true, hasAccount: true });
assert.deepStrictEqual([r.show, r.go], [false, 'home.html'], 'a redirect still happens even if the splash was already shown in this tab');
r = D({ params: C.parseParams('?nosplash=1'), hasAccount: true });
assert.strictEqual(r.show, false, '?nosplash=1 turns everything off, including the redirect');
r = D({ automation: true });
assert.strictEqual(r.show, false, 'automated browsers (CI audits) never see the splash');
r = D({ automation: true, params: C.parseParams('?splash=force') });
assert.strictEqual(r.show, true, 'unless forced');

// ---- decide(): home / other ----
r = D({ page: 'home', handoff: 'full' });
assert.deepStrictEqual([r.show, r.mode], [true, 'full'], 'Home plays the splash the landing page decided on');
r = D({ page: 'home', handoff: 'short' });
assert.deepStrictEqual([r.show, r.mode], [true, 'short']);
r = D({ page: 'home' });
assert.strictEqual(r.show, false, 'Home in a normal tab is never delayed');
r = D({ page: 'home', standalone: true });
assert.deepStrictEqual([r.show, r.mode], [true, 'short'], 'installed app cold start');
r = D({ page: 'home', standalone: true, seenThisSession: true });
assert.strictEqual(r.show, false);
r = D({ page: 'home', handoff: 'short', automation: true });
assert.deepStrictEqual([r.show, r.mode], [true, 'short'], 'a handoff only exists if the landing page really decided to run the splash, so Home honours it under automation too');
r = D({ page: 'home', handoff: 'short', params: C.parseParams('?nosplash=1') });
assert.strictEqual(r.show, false, '?nosplash=1 still wins on Home');
r = D({ page: 'other', handoff: true });
assert.strictEqual(r.show, false, 'studio, auth and the rest are untouched');

// ---- timings ----
let t = C.timings('full', {});
assert.ok(t.hold + t.exit <= 1800 && t.hold + t.exit >= 1400, 'first-ever splash is about 1.7 s: long enough to read each beat, never near 3 s');
assert.strictEqual(t.exitKind, 'dolly', 'full-power phones and desktops get the camera-through-the-mark exit');
t = C.timings('short', {});
assert.ok(t.hold + t.exit <= 1000, 'returning splash is under a second');
t = C.timings('full', { reduced: true });
assert.deepStrictEqual([t.sweep, t.exitKind], [0, 'fade']);
assert.ok(t.hold + t.exit <= 700, 'reduced motion is quick and still');
t = C.timings('short', { lite: true });
assert.strictEqual(t.exitKind, 'fade', 'lite phones use the cheap fade, not the camera move');

// ---- honest status lines ----
const secure = { secureContext: true, hasMediaDevices: true };
let L = C.statusLines('full', secure, { hasAccount: false, isGuest: false });
assert.deepStrictEqual(L, ['Setting your stage'], 'first visit: one calm line, nothing to say about the camera when it is fine');
L = C.statusLines('full', { deviceMemory: 4, secureContext: true, hasMediaDevices: true }, {});
assert.strictEqual(L.length, 1, 'lite mode is applied silently, it is not announced');
L = C.statusLines('full', { secureContext: false, hasMediaDevices: true }, {});
assert.ok(/secure/.test(L[0]) && L.length === 2, 'says so when the page is not https');
L = C.statusLines('full', { secureContext: true, hasMediaDevices: false }, {});
assert.ok(/not supported/.test(L[0]) && L.length === 2);
assert.deepStrictEqual(C.statusLines('short', secure, { hasAccount: true }), ['Welcome back']);
assert.ok(!/load|download|model/i.test(C.statusLines('full', secure, {}).join(' ')), 'no pretend loading claims');

// ---- stateFrom with fakes ----
const store = (o) => ({ getItem: (k) => (k in o ? o[k] : null), key: () => null, length: 0 });
let st = C.stateFrom({ localStorage: store({ g_visits: '4', vs_guest: '1' }), sessionStorage: store({ g_splash_seen: '1' }), pathname: '/index.html', search: '?stay=1',
  referrer: 'https://x.test/home.html', href: 'https://x.test/index.html', standalone: true, automation: false });
assert.deepStrictEqual([st.page, st.visits, st.isGuest, st.seenThisSession, st.params.stay, st.referrerSameOrigin, st.standalone], ['landing', 4, true, true, true, true, true]);
st = C.stateFrom({ localStorage: store({}), sessionStorage: store({ g_splash_handoff: 'full' }), pathname: '/home.html', search: '', referrer: 'https://google.com/', href: 'https://x.test/home.html' });
assert.deepStrictEqual([st.handoff, st.referrerSameOrigin, st.visits], ['full', false, 0]);
st = C.stateFrom({ localStorage: store({}), sessionStorage: store({ g_splash_handoff: 'garbage' }), pathname: '/home.html', search: '' });
assert.strictEqual(st.handoff, 'short', 'unknown handoff value falls back to the short splash');
st = C.stateFrom({ localStorage: { getItem() { throw new Error('blocked'); }, key() { throw new Error('blocked'); }, length: 1 }, sessionStorage: null, pathname: '/', search: '' });
assert.strictEqual(st.visits, 0, 'blocked storage (private mode) never throws');

console.log('splash-core: routing, timing and honest-status assertions passed');
