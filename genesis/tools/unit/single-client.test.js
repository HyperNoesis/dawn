// One Supabase client per page. Two clients refresh the same stored session and race (the profile page comment says so), so the providers share window.__gsSb.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let made = 0; globalThis.window = { supabase: { createClient: () => ({ id: ++made }) } };
const load = (f) => new Function('window', rd(f) + '; return typeof SupabaseAuthProvider !== "undefined" ? SupabaseAuthProvider : SupabaseStorageProvider;')(globalThis.window);
const Auth = new Function('window', rd('js/providers/auth-provider.js') + '; return SupabaseAuthProvider;')(globalThis.window);
const Store = new Function('window', rd('js/providers/storage-provider.js') + '; return SupabaseStorageProvider;')(globalThis.window);
const a = new Auth('https://x.supabase.co', 'k'), s = new Store('https://x.supabase.co', 'k');
assert.strictEqual(made, 1, 'auth and storage must share one client, made ' + made); assert.strictEqual(a.client, s.client);
for (const f of ['admin.html']) assert(/__gsSb/.test(rd(f)), f + ' reuses the shared client');
const all = fs.readdirSync(root).filter((n) => n.endsWith('.html')).concat(fs.readdirSync(path.join(root, 'js')).filter((n) => n.endsWith('.js')).map((n) => 'js/' + n));
for (const f of all) if (/createClient\(/.test(rd(f)) && !/__gsSb|supabase-loader/.test(rd(f))) assert.fail(f + ' makes its own Supabase client');
console.log('PASS single Supabase client per page');
