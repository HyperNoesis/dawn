// Soft-edge preservation regression: validates the A/B diagnostic used to detect
// matte hardening between a raw model alpha and a later pipeline stage.
// This is a deterministic synthetic test; it does NOT claim to exercise WebGL,
// a neural model, real hair, camera capture, or Android performance.
'use strict';

const assert = require('assert');
const MatteRefine = require('../../js/providers/matte-refine.js');

const W = 128;
const H = 96;
const raw = new Uint8Array(W * H);

// Synthetic foreground with a soft, anti-aliased perimeter and a narrow
// semi-transparent fringe. The ramp is deliberately deterministic.
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const dx = Math.abs(x - 63.5);
    const dy = Math.abs(y - 47.5);
    const d = Math.max(dx / 30, dy / 34);
    const alpha = Math.max(0, Math.min(1, (1.08 - d) / 0.16));
    raw[y * W + x] = Math.round(alpha * 255);
  }
}

const countSoft = (alpha) => {
  let n = 0;
  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i] > 12 && alpha[i] < 243) n++;
  }
  return n;
};

const original = Uint8Array.from(raw);
const unchanged = MatteRefine.compare(raw, Uint8Array.from(raw), W, H);
assert.strictEqual(unchanged.changedPct, 0, 'identity pass must not change the matte');
assert.strictEqual(unchanged.fractionalKeptPct, 100, 'identity pass must preserve all fractional pixels');

// Deliberately simulate a destructive hard threshold. The critic must detect
// that a downstream stage has removed the soft alpha information.
const hardened = Uint8Array.from(raw, (v) => v >= 128 ? 255 : 0);
const hardenedReport = MatteRefine.compare(raw, hardened, W, H);
assert(countSoft(raw) > 0, 'fixture must contain a meaningful soft-edge band');
assert.strictEqual(countSoft(hardened), 0, 'hard-threshold control must remove fractional pixels');
assert.strictEqual(hardenedReport.fractionalKeptPct, 0, 'A/B diagnostic must expose complete soft-edge loss');
assert(hardenedReport.changedPct > 0, 'A/B diagnostic must report changed pixels');
assert(hardenedReport.meanAbsDiff > 0, 'A/B diagnostic must report alpha error');

// The comparison helper must be observational: it cannot mutate either input.
assert.deepStrictEqual(raw, original, 'raw model alpha must remain immutable');
assert.strictEqual(countSoft(raw), countSoft(original), 'raw soft-edge population must remain unchanged');

console.log(
  'matte-soft-edge-preservation: PASS ' +
  '(raw soft pixels=' + countSoft(raw) +
  ', identity retained=' + unchanged.fractionalKeptPct.toFixed(1) + '%' +
  ', hard-threshold retained=' + hardenedReport.fractionalKeptPct.toFixed(1) + '%)'
);
