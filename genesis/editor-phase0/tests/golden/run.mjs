// Golden-frame test: WebGL2 compositor vs the CPU reference, in headless Chromium (software GL).
// Run: node editor/tests/golden/run.mjs   (skips with a clear message if Chromium/Playwright is unavailable)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
let chromium; try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch (e) { console.log('SKIP golden: playwright not available'); process.exit(0); }
const { renderCPU } = await import('../../engine/render/cpu.js');
const { describeFrame } = await import('../../engine/render/describe.js');
const { resolveParams, validateManifest } = await import('../../core/plugins.js');
const load = (n) => ({ manifest: JSON.parse(readFileSync(here(`../../plugins/effects/${n}/manifest.json`), 'utf8')), glsl: readFileSync(here(`../../plugins/effects/${n}/${n}.glsl`), 'utf8') });
const PLUG = { 'fx.adjust': load('adjust'), 'fx.blur': load('blur') }; const manifest = PLUG['fx.adjust'].manifest, blurM = PLUG['fx.blur'].manifest;
for (const p of Object.values(PLUG)) if (validateManifest(p.manifest).length) { console.log('FAIL manifest', validateManifest(p.manifest)); process.exit(1); }
const W = 96, H = 160;
const grad = new Uint8ClampedArray(32 * 32 * 4); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const o = (y * 32 + x) * 4; grad[o] = x * 8; grad[o + 1] = y * 8; grad[o + 2] = 128 + ((x ^ y) & 1) * 60; grad[o + 3] = 255; }
const sources = { red: { kind: 'solid', color: [0.9, 0.1, 0.1, 1], w: 80, h: 80 }, tex: { kind: 'rgba', w: 32, h: 32, data: grad }, grn: { kind: 'solid', color: [0.1, 0.7, 0.3, 1], w: 100, h: 60 } };
const T = (o = {}) => ({ x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, anchorX: 0.5, anchorY: 0.5, ...o });
const adj = (v) => [{ pluginId: 'fx.adjust', version: 1, params: resolveParams(manifest, v) }];
const L = (assetId, o) => ({ itemId: assetId + Math.random(), source: { assetId }, transform: T(o.t), opacity: o.op ?? 1, blend: o.blend || 'source-over', effects: o.fx || [], fit: o.fit || 'contain', crop: o.crop || { l: 0, t: 0, r: 0, b: 0 }, style: o.style || { radius: 0, borderWidth: 0, borderColor: [1, 1, 1] } });
const blur = (r) => [{ pluginId: 'fx.blur', version: 1, params: resolveParams(blurM, { radius: r }) }];
const cases = {
  'single quad, fit + centre': [L('red', {})],
  'transform: move, scale, rotate 30deg': [L('tex', { t: { x: 0.1, y: -0.1, scaleX: 0.8, scaleY: 0.6, rotation: 30 } })],
  'flip (negative scale) + opacity 0.5 over a layer': [L('grn', {}), L('tex', { t: { scaleX: -0.9 }, op: 0.5 })],
  'multiply and screen blends': [L('tex', {}), L('red', { t: { scaleX: 0.7, scaleY: 0.7 }, blend: 'multiply' }), L('grn', { t: { y: 0.2 }, blend: 'screen', op: 0.8 })],
  'fx.adjust (plugin) brightness/contrast/saturation': [L('tex', { fx: adj({ brightness: 0.1, contrast: 1.3, saturation: 0.4 }) })],
  'cover fit fills the canvas': [L('tex', { fit: 'cover' })],
  'background blur (cover + fx.blur) behind a contained clip': [L('tex', { fit: 'cover', fx: blur(0.08) }), L('tex', { t: { scaleX: 0.9, scaleY: 0.9 } })],
  'background image (cover) behind a clip': [L('grn', { fit: 'cover' }), L('red', { t: { scaleX: 0.6, scaleY: 0.6, rotation: 15 } })],
  'blur with zero radius equals plain': [L('tex', { fx: blur(0) })],
  'crop: left 25%, top 10%, right 5%': [L('tex', { crop: { l: 0.25, t: 0.1, r: 0.05, b: 0 } })],
  'rounded corners (radius 0.4)': [L('tex', { style: { radius: 0.4, borderWidth: 0, borderColor: [1, 1, 1] } })],
  'border 6px, square corners': [L('grn', { style: { radius: 0, borderWidth: 6, borderColor: [1, 0.8, 0.1] } })],
  'crop + rounded + border + rotate + scale': [L('grn', { fit: 'cover' }), L('tex', { crop: { l: 0.1, t: 0.2, r: 0.3, b: 0.1 }, t: { rotation: 20, scaleX: 0.8, scaleY: 0.8, x: 0.05 }, style: { radius: 0.25, borderWidth: 5, borderColor: [0.95, 0.2, 0.4] } })],
  'fully round (radius 1) with blur effect and crop': [L('tex', { crop: { l: 0.2, t: 0, r: 0.2, b: 0 }, style: { radius: 1, borderWidth: 3, borderColor: [1, 1, 1] }, fx: blur(0.05), t: { scaleX: 0.7, scaleY: 0.7 } })],
  'ten stacked layers': Array.from({ length: 10 }, (_, i) => L(i % 2 ? 'tex' : 'grn', { t: { x: i * 0.03 - 0.15, rotation: i * 9, scaleX: 0.6, scaleY: 0.6 }, op: 0.6 }))
};
const browser = await chromium.launch(); const page = await browser.newPage();
const glSrc = readFileSync(here('../../engine/render/gl2.js'), 'utf8').replace('export function createGL2Compositor', 'window.createGL2Compositor = function');
let fail = 0;
const res = await page.evaluate(async ({ glSrc, W, H, cases, sources, plug }) => {
  (0, eval)(glSrc.replace(/\};?\s*$/, '};')); const c = document.createElement('canvas'); c.width = W; c.height = H;
  const gl2 = window.createGL2Compositor(c, plug); if (!gl2) return { unsupported: true };
  const src = JSON.parse(JSON.stringify(sources)); for (const k of Object.keys(src)) if (src[k].kind === 'rgba') src[k].data = new Uint8ClampedArray(Object.values(sources[k].data));
  const out = {}; for (const [name, layers] of Object.entries(cases)) out[name] = Array.from(gl2.render({ canvas: { w: W, h: H }, background: { rgb: [0.05, 0.05, 0.08] }, layers }, src));
  return { out, float: gl2.floatPipeline };
}, { glSrc, W, H, cases, sources: { ...sources, tex: { ...sources.tex, data: Array.from(grad) } }, plug: PLUG }).catch((e) => ({ error: String(e) }));
await browser.close();
if (res.unsupported) { console.log('SKIP golden: WebGL2 unavailable in this Chromium'); process.exit(0); }
if (res.error) { console.log('FAIL golden: ' + res.error); process.exit(1); }
console.log('GPU pipeline: ' + (res.float ? 'RGBA16F' : 'RGBA8'));
for (const [name, layers] of Object.entries(cases)) {
  const cpu = renderCPU({ canvas: { w: W, h: H }, background: { rgb: [0.05, 0.05, 0.08] }, layers }, sources), gpu = res.out[name]; let bad = 0, max = 0;
  for (let i = 0; i < cpu.length; i += 4) { let m = 0; for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(cpu[i + k] - gpu[i + k])); max = Math.max(max, m); if (m > 4) bad++; }
  const frac = bad / (W * H), ok = frac < 0.01; if (!ok) fail++;
  console.log((ok ? '  ok  ' : '  FAIL ') + name + `  (pixels off by >4/255: ${(frac * 100).toFixed(2)}%, worst ${max.toFixed(0)})`);
}
console.log(fail ? fail + ' golden case(s) failed' : 'all golden frames match'); process.exit(fail ? 1 : 0);
