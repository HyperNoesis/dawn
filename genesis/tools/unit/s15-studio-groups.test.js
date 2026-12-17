// S15: all 17 Studio tabs sit in four production stages plus Advanced, each tab once.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const tabs = [...rd('studio.html').matchAll(/class="tool-tab[^"]*" data-target="(panel-[a-z]+)"/g)].map((m) => m[1]);
assert.strictEqual(tabs.length, 17, 'Studio has 17 tabs, found ' + tabs.length);
const g = rd('js/studio-ux.js'), block = g.slice(g.indexOf('const GROUPS = ['), g.indexOf('const by = {}'));
const groups = [...block.matchAll(/\['([^']+)', \[([^\]]*)\]\]/g)].map((m) => [m[1], [...m[2].matchAll(/'(panel-[a-z]+)'/g)].map((x) => x[1])]);
assert.strictEqual(groups.length, 5, 'four production stages plus Advanced; found ' + groups.map((x) => x[0]).join(', '));
assert.deepStrictEqual(groups.map(x => x[0]), ['Scene & framing','Camera & sound','Script & content','Output','Advanced']);
const all = groups.flatMap((x) => x[1]); assert.strictEqual(new Set(all).size, all.length, 'a tab is in two groups');
assert.deepStrictEqual([...all].sort(), [...tabs].sort(), 'every tab is in exactly one group');
for (const [n, ids] of groups) assert(ids.length >= 1, n + ' is empty');
console.log('PASS s15: 17 tabs in four production stages plus Advanced: ' + groups.map((x) => x[0] + ' ' + x[1].length).join(', '));
