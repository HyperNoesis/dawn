/* English words to phonemes for the voice model, from the CMU dictionary (BSD). Replaces phonemizer, which carries eSpeak NG (GPL-3.0).
   make(dictionaryText) -> phonemize(text, 'en-us' | 'en') -> Promise<[string]>. Words not in the dictionary are guessed from spelling. */
(function (root) {
  'use strict';
  const P = { AA: 'ɑː', AE: 'æ', AH: 'ʌ', AO: 'ɔː', AW: 'aʊ', AY: 'aɪ', EH: 'ɛ', ER: 'ɜː', EY: 'eɪ', IH: 'ɪ', IY: 'iː', OW: 'oʊ', OY: 'ɔɪ', UH: 'ʊ', UW: 'uː',
    B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'dʒ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p', R: 'ɹ', S: 's', SH: 'ʃ', T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ' };
  const vowel = (a) => !!a && /\d$/.test(a);
  function ipa(arpa, us) {
    const a = arpa.split(' ');
    return a.map((x, i) => {
      const s = x.slice(-1), k = /\d/.test(s) ? x.slice(0, -1) : x;
      if (k === 'R' && !us && !vowel(a[i + 1])) return '';
      let v = P[k] || '';
      if (k === 'AH' && s === '0') v = 'ə';
      if (k === 'ER' && s === '0') v = us ? 'ɚ' : 'ə';
      if (k === 'IY' && s === '0') v = 'i';
      if (k === 'OW' && !us) v = 'əʊ';
      return (s === '1' ? 'ˈ' : s === '2' ? 'ˌ' : '') + v;
    }).join('');
  }
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = ' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  function num(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[n / 10 | 0] + (n % 10 ? ' ' + ONES[n % 10] : '');
    if (n < 1000) return ONES[n / 100 | 0] + ' hundred' + (n % 100 ? ' and ' + num(n % 100) : '');
    for (const [v, w] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= v) return num(Math.floor(n / v)) + ' ' + w + (n % v ? ' ' + num(n % v) : '');
    return '';
  }
  const numbers = (t) => t.replace(/(\d),(?=\d{3})/g, '$1').replace(/\d+(\.\d+)?/g, (m) => {
    const [i, f] = m.split('.');
    const whole = i.length > 12 || (i.length > 1 && i[0] === '0') ? i.split('').map((c) => ONES[c]).join(' ') : num(Number(i));
    return ' ' + whole + (f ? ' point ' + f.split('').map((c) => ONES[c]).join(' ') : '') + ' ';
  });
  // spelling guess for names and new words
  const RULES = [['tion', 'SH AH0 N'], ['igh', 'AY1'], ['ch', 'CH'], ['sh', 'SH'], ['th', 'TH'], ['ph', 'F'], ['wh', 'W'], ['ck', 'K'], ['ng', 'NG'], ['qu', 'K W'],
    ['ee', 'IY1'], ['ea', 'IY1'], ['oo', 'UW1'], ['ai', 'EY1'], ['ay', 'EY1'], ['oa', 'OW1'], ['ou', 'AW1'], ['ow', 'OW1'], ['oi', 'OY1'], ['oy', 'OY1'], ['ar', 'AA1 R'], ['er', 'ER0'], ['or', 'AO1 R'],
    ['a', 'AA1'], ['b', 'B'], ['c', 'K'], ['d', 'D'], ['e', 'EH1'], ['f', 'F'], ['g', 'G'], ['h', 'HH'], ['i', 'IY1'], ['j', 'JH'], ['k', 'K'], ['l', 'L'], ['m', 'M'], ['n', 'N'], ['o', 'OW1'], ['p', 'P'], ['q', 'K'], ['r', 'R'], ['s', 'S'], ['t', 'T'], ['u', 'UW1'], ['v', 'V'], ['w', 'W'], ['x', 'K S'], ['y', 'Y'], ['z', 'Z']];
  function guess(w) {
    const out = [];
    for (let i = 0; i < w.length;) {
      const r = RULES.find(([s]) => w.startsWith(s, i));
      if (!r) { i++; continue; }
      if (!(w[i] === w[i - 1] && r[0].length === 1 && !/[aeiou]/.test(w[i]))) out.push(r[1]);
      i += r[0].length;
    }
    return out.join(' ');
  }
  function make(text) {
    const dict = new Map(text.split('\n').map((l) => l.split('\t')));
    const say = (raw, us) => {
      const w = raw.toLowerCase().replace(/’/g, "'");
      const hit = dict.get(w) || dict.get(w.replace(/^'+|'+$/g, ''));
      if (hit) return ipa(hit, us);
      if (/^[A-Z]{2,5}$/.test(raw)) return w.split('').map((c) => ipa(dict.get(c + '.') || dict.get(c) || guess(c), us)).join('');
      return ipa(guess(w), us);
    };
    return async (t, ph) => [numbers(String(t).replace(/&/g, ' and ').replace(/%/g, ' percent ').normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
      .match(/[A-Za-z'’]+/g)].map((ws) => (ws || []).map((w) => say(w, ph === 'en-us')).filter(Boolean).join(' '));
  }
  const api = { make, ipa, num };
  root.EdG2P = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
