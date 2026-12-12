import { filterCommands, wheelValue } from '../../ui/components/kit-advanced.js';
import { test, done } from './_t.js';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { ICONS, icon } from '../../ui/components/icons.js';

const css = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const tokens = css('../../../css/tokens.css');
const block = tokens.slice(tokens.indexOf(':root[data-surface="workbench"]{'));
const tok = n => block.match(new RegExp(`--${n}:(#[0-9A-Fa-f]{6})`))[1];
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
  .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(tok(a)), lum(tok(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('text contrast is at least 4.5:1', () => {
  const pairs = [['on-key', 'key'], ['on-pro', 'pro']];
  for (const f of ['tx', 'tx-2']) for (const b of ['wb-0', 'wb-1', 'wb-2', 'wb-3', 'wb-4']) pairs.push([f, b]);
  for (const t of ['video', 'image', 'audio', 'text', 'effect', 'sticker', 'adjust']) pairs.push(['on-pic', 'c-' + t]);
  for (const [f, b] of pairs) assert.ok(ratio(f, b) >= 4.5, `${f} on ${b}: ${ratio(f, b).toFixed(2)}`);
});
test('control contrast is at least 3:1', () => {
  for (const [f, b] of [['wb-input', 'wb-1'], ['focus', 'wb-4'], ['key', 'wb-4']])
    assert.ok(ratio(f, b) >= 3, `${f} on ${b}: ${ratio(f, b).toFixed(2)}`);
});
test('kit CSS has no raw colours', () => assert.doesNotMatch(css('../../ui/components/kit.css'), /#[0-9a-f]{3,8}\b|rgba?\(/i));
test('every icon renders', () => { for (const n of Object.keys(ICONS)) assert.match(icon(n), /<path d="M/); });
test('command search and wheel maths', () => {
  assert.deepEqual(filterCommands([{ label: 'Split clip' }, { label: 'Paste' }], 'clip sp'), [{ label: 'Split clip' }]);
  assert.deepEqual(wheelValue(0, -60, 60), { hue: 90, amount: 1 });
});
done('ui kit');
