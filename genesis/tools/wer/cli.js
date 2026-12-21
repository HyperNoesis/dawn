#!/usr/bin/env node
// B33: score caption accuracy from a manifest.
//   node tools/wer/cli.js samples.json [--threshold 0.25] [--min-words 300]
// samples.json: [{ "id": "yo-01", "language": "yoruba", "ref": "<hand-written text>", "hyp": "<text the editor produced>" }]
// Get "hyp" by exporting the captions as SRT/VTT from the editor and pasting the text, or with tools/wer/srt-text.js.
'use strict';
const fs = require('fs');
const { score } = require('./wer');

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i >= 0 ? Number(args[i + 1]) : dflt; };
if (!file) { console.error('usage: node tools/wer/cli.js samples.json [--threshold 0.25] [--min-words 300]'); process.exit(2); }

const samples = JSON.parse(fs.readFileSync(file, 'utf8'));
const res = score(samples, { threshold: opt('threshold', 0.25), minWords: opt('min-words', 300) });
const pct = (x) => (x == null ? 'n/a' : (x * 100).toFixed(1) + '%');
console.log('language'.padEnd(14) + 'clips'.padStart(6) + 'words'.padStart(8) + 'strict WER'.padStart(12) + 'folded WER'.padStart(12) + 'CER'.padStart(8) + '  verdict');
for (const k of Object.keys(res).sort((a, b) => (a === 'ALL') - (b === 'ALL') || a.localeCompare(b))) {
  const g = res[k];
  console.log(k.padEnd(14) + String(g.clips).padStart(6) + String(g.words).padStart(8) + pct(g.strictWer).padStart(12) + pct(g.foldedWer).padStart(12) + pct(g.cer).padStart(8) + '  ' + g.verdict);
}
