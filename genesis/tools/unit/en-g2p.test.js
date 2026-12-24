const fs = require('fs'), path = require('path'), assert = require('assert');
const G = require('../../js/ed/en-g2p.js');
(async () => {
  const p = G.make(fs.readFileSync(path.join(__dirname, '../../vendor/cmudict/en.txt'), 'utf8'));
  assert.strictEqual((await p('Hello world', 'en-us'))[0], 'həlˈoʊ wˈɜːld');
  assert.strictEqual(G.num(2026), 'two thousand twenty six');
  assert((await p('Genesis has 25 rooms for Adaeze', 'en'))[0].split(' ').length >= 7);
  console.log('PASS english phonemes');
})();
