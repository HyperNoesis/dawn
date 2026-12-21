// B33: word error rate (WER) and character error rate (CER) for caption accuracy checks.
// Pure functions, no browser or network. Used by tools/wer/cli.js and tools/unit/b33-wer.test.js.
//
// Two scores are reported because Yoruba (and some Igbo) text carries tone marks and under-dots:
//   strict : tone marks and under-dots must match the reference.
//   folded : those marks are removed from both sides first, so a model that gets the words right
//            but drops the marks is not scored as wrong. Read both: folded shows what was heard,
//            strict shows what a reader would see.
'use strict';

function normalise(text, opts) {
  opts = opts || {};
  let s = String(text == null ? '' : text).normalize('NFC').toLowerCase();
  if (opts.fold) s = s.normalize('NFD').replace(/[\u0300-\u036f\u0323]/g, '').normalize('NFC');
  // Keep letters, digits and apostrophes inside words; everything else becomes a space.
  s = s.replace(/[^\p{L}\p{N}\p{M}']+/gu, ' ').replace(/(^|\s)'+|'+(\s|$)/g, '$1$2').trim();
  return s;
}

function tokens(text, opts) {
  const n = normalise(text, opts);
  return n ? n.split(/\s+/) : [];
}

// Edit distance with counts of substitutions, deletions and insertions.
function align(ref, hyp) {
  const n = ref.length, m = hyp.length;
  const d = [];
  for (let i = 0; i <= n; i++) { d.push(new Array(m + 1).fill(0)); d[i][0] = i; }
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = ref[i - 1] === hyp[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  let i = n, j = m, S = 0, D = 0, I = 0;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1)) {
      if (ref[i - 1] !== hyp[j - 1]) S++;
      i--; j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { D++; i--; }
    else { I++; j--; }
  }
  return { S, D, I, dist: d[n][m], n };
}

function wer(reference, hypothesis, opts) {
  const r = tokens(reference, opts), h = tokens(hypothesis, opts);
  const a = align(r, h);
  // With an empty reference there is nothing to divide by: report null, not a made-up number.
  return { words: r.length, S: a.S, D: a.D, I: a.I, errors: a.dist, wer: r.length ? a.dist / r.length : null };
}

function cer(reference, hypothesis, opts) {
  const r = Array.from(normalise(reference, opts).replace(/\s+/g, ' '));
  const h = Array.from(normalise(hypothesis, opts).replace(/\s+/g, ' '));
  const a = align(r, h);
  return { chars: r.length, errors: a.dist, cer: r.length ? a.dist / r.length : null };
}

// samples: [{ id, language, ref, hyp }]. Totals are pooled (total errors / total words), not an
// average of per-clip rates, so a long clip counts for more than a short one.
function score(samples, opts) {
  opts = opts || {};
  const by = {};
  const add = (key, s) => {
    const g = by[key] || (by[key] = { clips: 0, words: 0, strictErrors: 0, foldedErrors: 0, S: 0, D: 0, I: 0, chars: 0, charErrors: 0 });
    const ws = wer(s.ref, s.hyp), wf = wer(s.ref, s.hyp, { fold: true }), c = cer(s.ref, s.hyp);
    g.clips++; g.words += ws.words; g.strictErrors += ws.errors; g.foldedErrors += wf.errors;
    g.S += ws.S; g.D += ws.D; g.I += ws.I; g.chars += c.chars; g.charErrors += c.errors;
  };
  for (const s of samples) { add(s.language || 'unknown', s); add('ALL', s); }
  const out = {};
  const threshold = opts.threshold == null ? 0.25 : opts.threshold;
  for (const k of Object.keys(by)) {
    const g = by[k];
    const strict = g.words ? g.strictErrors / g.words : null;
    const folded = g.words ? g.foldedErrors / g.words : null;
    out[k] = Object.assign({}, g, {
      strictWer: strict, foldedWer: folded, cer: g.chars ? g.charErrors / g.chars : null,
      // Verdict uses strict WER. Too few words is "not enough data", never a pass.
      verdict: g.words < (opts.minWords || 300) ? 'NOT ENOUGH DATA' : (strict <= threshold ? 'WITHIN TARGET' : 'POOR: consider fine-tuning'),
    });
  }
  return out;
}

module.exports = { normalise, tokens, align, wer, cer, score };
