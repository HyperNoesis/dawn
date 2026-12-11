// S34: Admin filters, CSV export (with formula-injection guard), and "Not available" wording.
const path = require('path'), assert = require('assert'), fs = require('fs');
const A = require(path.join(__dirname, '../../js/admin-core.js'));
const now = Date.parse('2026-12-11T12:00:00Z'), day = 864e5, iso = (d) => new Date(now - d * day).toISOString();
const rows = [{ name: 'Ada', email: 'ada@x.com', plan: 'Pro', last_sign_in_at: iso(1), recordings: 3 }, { name: 'Bo', email: 'bo@x.com', last_sign_in_at: iso(30), recordings: 0 }, { name: '=HYPERLINK("x")', email: 'ev@x.com', last_sign_in_at: null }];
assert.strictEqual(A.filterRows(rows, { q: 'ada' }, now).length, 1);
assert.strictEqual(A.filterRows(rows, { plan: 'pro' }, now).length, 1);
assert.strictEqual(A.filterRows(rows, { plan: 'free' }, now).length, 2, 'no plan means Free');
assert.strictEqual(A.filterRows(rows, { active: 'active' }, now).length, 1);
assert.strictEqual(A.filterRows(rows, { active: 'inactive' }, now).length, 2);
const csv = A.toCsv(rows, now); const lines = csv.trim().split('\r\n');
assert.strictEqual(lines[0], 'Name,Email,Plan,Active (7 days),Joined,Last sign-in,Recordings'); assert.strictEqual(lines.length, 4);
assert(lines[3].startsWith('"\'=HYPERLINK(""x"")"'), 'formula cells are neutralised: ' + lines[3]);
assert.strictEqual(A.NOT_AVAILABLE, 'Not available');
const html = fs.readFileSync(path.join(__dirname, '../../admin.html'), 'utf8');
assert(/noindex/.test(html) && /data-theme="light"/.test(html) && /css\/tokens\.css/.test(html) && /skip-link/.test(html));
console.log('PASS admin: filter, CSV, not-available, light hub theme');
