import { test, done, assert } from './_t.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateManifest, resolveParams } from '../../core/plugins.js';
const m = JSON.parse(readFileSync(fileURLToPath(new URL('../../plugins/effects/adjust/manifest.json', import.meta.url)), 'utf8'));
test('shipped manifest is valid', () => assert.deepEqual(validateManifest(m), []));
test('rejects bad id, missing licence, default outside range, no pass, duplicate param', () => {
  const bad = validateManifest({ id: 'Bad Id', version: 0, type: 'x', name: '', cost: 'huge', params: [{ id: 'a', type: 'float', min: 0, max: 1, default: 5 }, { id: 'a', type: 'nope' }], passes: [] });
  for (const w of ['id must', 'version', 'unknown type', 'name required', 'cost', 'licence', 'default outside', 'duplicate param', 'unknown type nope', 'at least one pass']) assert.ok(bad.some((b) => b.includes(w)), 'expected: ' + w + ' in ' + bad.join(' | '));
});
test('resolveParams fills defaults and clamps', () => { assert.deepEqual(resolveParams(m, { brightness: 5, contrast: -2 }), { brightness: 1, contrast: 0, saturation: 1 }); });
done();
