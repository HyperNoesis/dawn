const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..');
const P = require(path.join(root, 'js/pro-plans.js'));
const fn = fs.readFileSync(path.join(root, 'supabase/functions/payments/index.ts'), 'utf8');
for (const [cur, plans] of Object.entries(P.PRICES)) for (const [id, v] of Object.entries(plans))
  assert(new RegExp(cur + ':.*' + id + ': \\[' + v.join(', ').replace(/\./g, '\\.') + '\\]').test(fn), 'server price differs: ' + cur + ' ' + id);
assert.strictEqual(P.price('XXX', 'pro', 'month'), 7.99);
console.log('PASS page and server prices match');
