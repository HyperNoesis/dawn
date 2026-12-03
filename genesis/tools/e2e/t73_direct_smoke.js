// CI GATE (Direct page): same as t70 but through genesis/direct.html (stock pipeline, scene background, record). The vendored Longpipe EffectsPipeline boots in real Chromium (software WebGL2), loads OUR mirrored weights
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
  await page.goto(base + '/direct.html');
  await page.click('#start');
  let err = '';
  for (let i = 0; i < 120; i++) { await page.waitForTimeout(1000); err = (await page.textContent('#err')).trim(); const badge = await page.textContent('#badge'); if (/FATAL|failed|Could not/.test(err) || /\u00b7/.test(badge) && await page.isVisible('#badge')) break; }
  const badge = await page.textContent('#badge');
  ok('Direct page reached ready (badge shows tier and backend)', /[A-Z]+ \u00b7 (WEBGL2|WEBGPU)/.test(badge), badge);
  ok('no error shown', err === '', err.slice(0, 300));
  await page.waitForTimeout(5000);
  const info = await page.evaluate(() => { const v = document.getElementById('outVid'); return { w: v.videoWidth, h: v.videoHeight, paused: v.paused, t: v.currentTime }; });
  ok('output video is playing frames', info.w > 0 && info.h > 0 && info.t > 0, info);
  await page.selectOption('#scene', { index: 3 });
  await page.waitForTimeout(1500);
  ok('scene switch raised no error', (await page.textContent('#err')).trim() === '', await page.textContent('#err'));
  await page.evaluate(() => document.querySelector('[data-bg=blur]').click()); await page.waitForTimeout(1500);
  ok('blur switch raised no error', (await page.textContent('#err')).trim() === '', await page.textContent('#err'));
  await page.evaluate(() => document.getElementById('rec').click()); await page.waitForTimeout(2500); await page.evaluate(() => document.getElementById('rec').click()); await page.waitForTimeout(1500);
  ok('recording produced a download link', (await page.locator('a.dl').count()) === 1, await page.textContent('#dl'));
  ok('no request left the origin (self-hosted)', blocked.length === 0, blocked.slice(0, 5));
  ok('no uncaught page errors', pageErrs.length === 0, pageErrs.slice(0, 3));
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FAIL gate crashed', e); process.exit(1); });
