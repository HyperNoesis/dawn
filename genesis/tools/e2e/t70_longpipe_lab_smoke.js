// CI GATE: the vendored Longpipe EffectsPipeline boots in real Chromium (software WebGL2), loads OUR mirrored weights
// (all non-local requests are blocked, so a CDN fetch would fail the test), reaches a real GPU backend (not raw passthrough)
// and produces frames. Speed is NOT judged here (SwiftShader); it is printed for information only. Real speed = phone lab.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), FIX = path.join(__dirname, 'fixtures');
const { chromium } = require(process.env.PW_LIB || 'playwright');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
(async () => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
  const srv = http.createServer((q, r) => {
    let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    // Same alias make-www.js creates: f32-named request served from the f16 pack.
    if (!fs.existsSync(f) && /model_[a-z]+\.bin$/.test(f)) f = f.replace(/\.bin$/, '.f16.bin');
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const exe = process.env.CHROME_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p));
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + path.join(FIX, 'webcam_clip.mjpeg')] });
  const ctx = await browser.newContext({ viewport: { width: 480, height: 900 }, serviceWorkers: 'block', permissions: ['camera'] });
  const page = await ctx.newPage(); const pageErrs = []; const blocked = [];
  page.on('pageerror', (e) => pageErrs.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { blocked.push(r.request().url()); r.abort(); });
  await page.goto(base + '/longpipe-lab.html');
  await page.selectOption('#tier', 'xs'); await page.selectOption('#backend', 'webgl2');
  await page.click('#start');
  let log = '';
  for (let i = 0; i < 120; i++) { await page.waitForTimeout(1000); log = await page.textContent('#log'); const er = await page.textContent('#errors'); if (/ready in/.test(log) || /FATAL|start failed/.test(er)) break; }
  const errors = (await page.textContent('#errors')).trim();
  const m = /ready in (\d+) ms (\{.*\})/.exec(log); const info = m ? JSON.parse(m[2]) : null;
  ok('pipeline reached ready', !!m, m ? { ms: +m[1] } : log.slice(-300));
  ok('real GPU backend, not raw passthrough', !!info && info.backend && info.backend !== 'none', info);
  ok('pinned tier xs resolved', !!info && info.preset === 'xs', info && info.preset);
  ok('no fatal errors reported', !/FATAL|start failed/.test(errors), errors.slice(0, 300));
  await page.waitForTimeout(6000);
  const fps = await page.textContent('#fpsOut');
  ok('output frames are being produced', fps !== '-' && parseFloat(fps) > 0, fps);
  ok('no request left the origin (self-hosted)', blocked.length === 0, blocked.slice(0, 5));
  ok('no uncaught page errors', pageErrs.length === 0, pageErrs.slice(0, 3));
  console.log('info only (SwiftShader, not a speed test): out fps', fps, 'cam fps', await page.textContent('#fpsIn'));
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FAIL gate crashed', e); process.exit(1); });
