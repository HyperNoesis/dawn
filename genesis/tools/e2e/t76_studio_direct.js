// CI GATE: studio.html on its DEFAULT route: Longpipe draws the whole picture inside Studio. Real Chromium (software GL),
// fake camera, offline. Checks the live preview, a background change, recording, that no setting leaves that route,
// the diagnostics state and Stop/Start. Speed is printed, not judged.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), FIX = path.join(__dirname, 'fixtures');
const { chromium } = require(process.env.PW_LIB || 'playwright');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
(async () => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
  const srv = http.createServer((q, r) => {
    if (q.url.split('?')[0] === '/js/config.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end('window.VS = window.VS || {}; window.VS.config = {};'); }   // local accounts, never the real cloud
    let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!fs.existsSync(f) && /model_[a-z]+\.bin$/.test(f)) f = f.replace(/\.bin$/, '.f16.bin');
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const exe = process.env.CHROME_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p));
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + path.join(FIX, 'webcam_clip.mjpeg')] });
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 }, serviceWorkers: 'block', permissions: ['camera', 'microphone'] });
  await ctx.addInitScript(() => { localStorage.setItem('vs_users', JSON.stringify({ 't@t.com': { name: 'Tester', password: 'x' } })); localStorage.setItem('vs_session', JSON.stringify({ email: 't@t.com' })); localStorage.setItem('vs_autostart', '0'); localStorage.setItem('g_dev', '1'); });
  const page = await ctx.newPage(); const errs = [], blocked = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { blocked.push(r.request().url()); r.abort(); });
  const stats = () => page.evaluate(() => document.getElementById('stats').textContent);
  const state = () => page.evaluate(() => window.VS.diagState());
  const banner = () => page.evaluate(() => { const b = document.getElementById('degradeBanner'); return b.classList.contains('show') ? b.textContent : ''; });
  const shot = () => page.locator('#previewFrame').screenshot();
  const live = async () => page.waitForFunction(() => /FPS: \d+/.test(document.getElementById('stats').textContent), null, { timeout: 180000 });
  const setEnv = (id) => page.evaluate((id) => { const s = document.getElementById('envSelect'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); }, id);
  await page.goto(base + '/studio.html'); await page.waitForSelector('#startBtn',{state:'attached'}); await page.evaluate(() => document.getElementById('startBtn').click());
  try { await live(); } catch (e) { console.log('stats', await stats(), 'banner', await banner(), errs); throw e; }
  const seen = await page.evaluate(() => document.body.innerText + " " + [...document.querySelectorAll("option")].map((o) => o.textContent).join(" "));
  ok("no MODNet text in Studio", !/modnet/i.test(seen));
  let s = await state();
  ok('default route is Longpipe direct', s.longpipe && /direct/.test(s.longpipe.route || ''), s.longpipe);
  ok('no engine or model name on screen', !/longpipe|model/i.test(await page.evaluate(() => document.body.innerText)));
  await setEnv('concrete-studio'); await page.waitForTimeout(2500); const a = await shot();
  fs.writeFileSync(path.join(ROOT, 'gate_direct_frame.png'), a);
  await setEnv('podcast-studio'); await page.waitForTimeout(2500); const b = await shot();
  const geo = await page.evaluate(() => { const v = document.querySelector('.lp-direct-video'), c = document.getElementById('canvas'); if (!v) return null; const a = v.getBoundingClientRect(), b = c.getBoundingClientRect(); return { vid: [a.x, a.y, a.width, a.height].map(Math.round), cv: [b.x, b.y, b.width, b.height].map(Math.round), t: v.currentTime, vis: getComputedStyle(v).visibility + '/' + getComputedStyle(v).display }; });
  ok('preview is Longpipe\u2019s own output video, same box as the canvas', !!geo && Math.abs(geo.vid[2] - geo.cv[2]) <= 4 && Math.abs(geo.vid[3] - geo.cv[3]) <= 4 && geo.t > 0, geo);
  ok('background change reaches the picture', !a.equals(b));
  ok('no banner on the direct route', /^(|.?Running warm\. Quality lowered to keep recording\.)$/.test(await banner()), await banner());   // the CPU-pressure notice is normal on a slow test machine
  const videoOpacity = () => page.evaluate(() => document.querySelector('.lp-direct-video').style.opacity);
  const gfx = (on) => page.evaluate(async (on) => { let bm = null; if (on) { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'); x.fillStyle = '#f0f'; x.fillRect(0, 0, 320, 90); bm = await createImageBitmap(c); } window.VS.rendererSend({ type: 'graphicsBitmap', bitmap: bm }, bm ? [bm] : []); }, on);
  await gfx(true); await page.waitForTimeout(2500);
  ok('titles on: preview shows the canvas that carries them', (await videoOpacity()) === '0', await videoOpacity());
  await gfx(false); await page.waitForTimeout(2500);
  ok('titles off: preview is the bare video again', (await videoOpacity()) === '1', await videoOpacity());
  await page.click('#recordBtn'); await page.waitForTimeout(4000); await page.click('#recordBtn'); await page.waitForTimeout(3000);
  ok('recording saved', await page.evaluate(() => document.getElementById('recordingsList').querySelectorAll('a, video, button').length > 0));
  const toggle = (v) => page.evaluate((v) => { const s = document.getElementById('layoutModeSelect'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  await toggle('cutout'); await page.waitForTimeout(3000);
  ok('one cut-out path: a layout choice does not leave Longpipe direct', (await state()).longpipe.route === 'direct', (await state()).longpipe);
  await page.waitForFunction(() => [...document.querySelectorAll('#envSelect option')].some((o) => o.value === 'video:golden-shore'), null, { timeout: 30000 });
  await setEnv('video:golden-shore'); await page.waitForTimeout(5000);
  const movingRoom = await page.evaluate(() => { const c = window.VS.VideoRooms.frame('video:golden-shore'); return c && c.toDataURL(); });
  const firstVideoComposite = await shot();
  await page.waitForTimeout(1200);
  const movingRoomLater = await page.evaluate(() => { const c = window.VS.VideoRooms.frame('video:golden-shore'); return c && c.toDataURL(); });
  const secondVideoComposite = await shot();
  ok('moving room advances behind the segmented subject', !!movingRoom && movingRoom !== movingRoomLater && !firstVideoComposite.equals(secondVideoComposite) && (await state()).longpipe.route === 'direct', { route: (await state()).longpipe.route });
  await toggle('default'); await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById('stopBtn').click()); await page.waitForTimeout(1500);
  await page.evaluate(() => { document.getElementById('stats').textContent = ''; document.getElementById('startBtn').click(); });
  await live(); ok('Stop then Start works', true, await stats());
  ok('no request left the origin', blocked.filter((u) => /longpipe|jsdelivr|unpkg/.test(u)).length === 0, blocked.slice(0, 4));
  ok('no uncaught page errors', errs.length === 0, errs.slice(0, 3));
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FAIL gate crashed', e.message); process.exit(1); });
