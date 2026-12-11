// D11: authors the Genesis colour looks as 17x17x17 .cube 3D LUTs. Deterministic: same input, same bytes.
// Each look is lift/gamma/gain + saturation + a shadow/highlight split tone. Output is ours (licence "own").
const fs = require('fs'), path = require('path');
const N = 17;
const LOOKS = [
  { id: 'none',   name: 'Natural',       about: 'No grade' },
  { id: 'warm',   name: 'Warm',          about: 'Friendly, golden',            gain: [1.04, 1.0, 0.94], sat: 1.06, sh: [0, 0, 0], hi: [0.03, 0.015, 0] },
  { id: 'cool',   name: 'Cool',          about: 'Clean, modern, slightly blue', gain: [0.96, 1.0, 1.05], sat: 0.96, con: 1.03, hi: [0, 0.005, 0.03] },
  { id: 'cinema', name: 'Cinema',        about: 'More contrast, muted colour, warm skin', con: 1.14, sat: 0.88, bri: 0.98, sh: [-0.01, 0.0, 0.025], hi: [0.025, 0.012, 0] },
  { id: 'vivid',  name: 'Vivid',         about: 'Punchy colour for short video', con: 1.06, sat: 1.30 },
  { id: 'soft',   name: 'Soft',          about: 'Gentle, lifted, flattering',   con: 0.94, bri: 1.04, sat: 0.96, lift: 0.02, hi: [0.02, 0.008, 0.005] },
  { id: 'film',   name: 'Film',          about: 'Slight fade and warmth',       con: 1.08, sat: 0.92, lift: 0.03, gain: [1.02, 1.0, 0.96] },
  { id: 'mono',   name: 'Black and white', about: 'Monochrome',                 con: 1.08, sat: 0 },
];
const clamp = (v) => Math.min(1, Math.max(0, v));
function grade(L, r, g, b) {
  let c = [r, g, b];
  if (L.gain) c = c.map((v, i) => v * L.gain[i]);
  if (L.lift) c = c.map((v) => v * (1 - L.lift) + L.lift);
  if (L.bri) c = c.map((v) => v * L.bri);
  if (L.con) c = c.map((v) => (v - 0.5) * L.con + 0.5);
  if (L.sat != null) { const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; c = c.map((v) => y + (v - y) * L.sat); }
  const y = clamp(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
  if (L.sh) c = c.map((v, i) => v + L.sh[i] * (1 - y));
  if (L.hi) c = c.map((v, i) => v + L.hi[i] * y);
  return c.map(clamp);
}
function cube(L) {
  const out = ['# Genesis look: ' + L.name + ' (' + L.about + '). Authored by Genesis, licence: own.', 'TITLE "Genesis ' + L.name + '"', 'LUT_3D_SIZE ' + N, 'DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1 1 1'];
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) out.push(grade(L, r / (N - 1), g / (N - 1), b / (N - 1)).map((v) => v.toFixed(6)).join(' '));
  return out.join('\n') + '\n';
}
if (require.main === module) {
  const dir = path.join(__dirname, '../assets/luts'); fs.mkdirSync(dir, { recursive: true });
  for (const L of LOOKS) fs.writeFileSync(path.join(dir, L.id + '.cube'), cube(L));
  console.log('wrote ' + LOOKS.length + ' LUTs');
}
module.exports = { LOOKS, grade, N };
