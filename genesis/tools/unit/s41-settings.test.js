const assert = require('assert'), X = require('../../js/ed/s41-settings.js'), L = require('../../js/ed/s121-logic.js');
assert(X.T.every((r) => r.length === 4 && r.every(Boolean)));
assert.strictEqual(new Set(X.T.map((r) => r[0])).size, X.T.length, 'no duplicate keys');
assert.strictEqual(X.table('en').size, 0); assert.strictEqual(X.table('fr').get('Export'), 'Exporter');
assert.strictEqual(X.pickLang('', 'pt-BR'), 'pt'); assert.strictEqual(X.pickLang('', 'de'), 'en'); assert.strictEqual(X.pickLang('es', 'fr'), 'es');
assert(X.lowData('on')); assert(!X.lowData('off', { saveData: true })); assert(X.lowData('auto', { saveData: true })); assert(X.lowData('auto', { effectiveType: 'slow-2g' })); assert(!X.lowData('auto', { effectiveType: '4g' }));
assert(L.saverActive('auto', { hot: true })); assert(!L.saverActive('off', { hot: true }));
console.log('s41 settings ok');
