'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = require('../../js/return-to.js');
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const q = (p) => '?next=' + encodeURIComponent(p);

for (const ok of ['call.html?room=abcd-efgh', 'live.html?code=abc123', 'class.html?join=ABCDEFGHJK', 'home.html']) assert.strictEqual(R.valid(ok), ok, ok);
for (const bad of ['https://evil.example/x.html', '//evil.example/call.html', 'javascript:alert(1)', '../call.html', 'auth.html', 'call.html?x=<script>', 'call.htmlx', '', null]) {
  assert.strictEqual(R.valid(bad), '', String(bad));
}

// the note survives a return that has no query (Google), is used once, and expires
const s = mem();
R.remember('call.html?room=abcd-efgh', s, 1000);
assert.strictEqual(R.peek('', s, 2000), 'call.html?room=abcd-efgh');
assert.strictEqual(R.take('', s, 2000), 'call.html?room=abcd-efgh');
assert.strictEqual(R.take('', s, 2000), '');
R.remember('studio.html', s, 1000);
assert.strictEqual(R.peek('', s, 1000 + R.TTL), '');
R.remember('studio.html', s, 1000);
assert.strictEqual(R.take(q('call.html?room=zzzz-zzzz'), s, 2000), 'call.html?room=zzzz-zzzz', 'the address wins');
assert.strictEqual(R.saved(s, 2000), '', 'and the note is cleared');
s.setItem(R.KEY, '{"p":"https://evil.example","t":1000}');
assert.strictEqual(R.peek('', s, 2000), '', 'a tampered note is ignored');
s.setItem(R.KEY, 'not json');
assert.strictEqual(R.peek('', s, 2000), '');

// email links
const loc = (u) => new URL(u);
assert.strictEqual(R.emailRedirect(loc('https://site.example/auth.html' + q('call.html?room=abcd-efgh')), mem()), 'https://site.example/auth.html' + q('call.html?room=abcd-efgh'));
assert.strictEqual(R.emailRedirect(loc('https://u.github.io/dawn/auth.html'), mem()), 'https://u.github.io/dawn/auth.html', 'no pending page: the same address as before');
assert.strictEqual(R.emailRedirect(loc('https://localhost/auth.html'), mem()), '', 'Android app');
assert.strictEqual(R.emailRedirect(loc('capacitor://localhost/auth.html'), mem()), '');

// guard.js writes the note itself, so the key must match
assert(fs.readFileSync(path.join(__dirname, '../../js/guard.js'), 'utf8').includes("setItem('" + R.KEY + "'"), 'guard.js uses the same key');
console.log('PASS invite survives sign-in (return-to)');
