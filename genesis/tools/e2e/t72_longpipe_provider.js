// CI GATE: VS.LongpipeSegmentationProvider (design B) end to end in real Chromium: weights verified, pipeline started from a camera
// stream, segment() returns a canvas whose ALPHA channel is a real matte, and consecutive calls return fresh frames.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), FIX = path.join(__dirname, 'fixtures');
const { chromium } = require(process.env.PW_LIB || 'playwright');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
(async () => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
  const srv = http.createServer((q, r) => {
    let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (q.url.startsWith('/__t72')) { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!doctype html><body><video id=cam muted playsinline></video><script src="js/providers/longpipe-provider.js"></script>'); }
    if (!fs.existsSync(f) && /model_[a-z]+\.bin$/.test(f)) f = f.replace(/\.bin$/, '.f16.bin');
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const exe = process.env.CHROME_PATH || undefined;
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + path.join(FIX, 'webcam_clip.mjpeg')] });
  const ctx = await browser.newContext({ serviceWorkers: 'block', permissions: ['camera'] });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(base + '/__t72');
  const res = await page.evaluate(async () => {
    localStorage.setItem('vs_longpipe_tier', 'xs');
    const p = new VS.LongpipeSegmentationProvider();
    await p.initialize();
    const cam = document.getElementById('cam');
    cam.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    await cam.play();
    const stats = (m) => { const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let lo = 0, hi = 0, n = 0; for (let i = 3; i < d.length; i += 16) { n++; if (d[i] < 40) lo++; else if (d[i] > 215) hi++; } return { w: c.width, h: c.height, lo: lo / n, hi: hi / n }; };
    const first = await p.segment(cam); const s1 = stats(first.segmentationMask);
    const f0 = p._frames; await p.segment(cam); await p.segment(cam); const advanced = p._frames - f0;
    const out = { tier: p.tier, backend: p.backend, dtype: p.dtype, s1, advanced, errors: p.errors, outFps: p.outFps };
    p.dispose(); cam.srcObject.getTracks().forEach((t) => t.stop());
    return out;
  });
  ok('provider ready on a GPU backend', res.backend === 'webgl2' || res.backend === 'webgpu', res.backend);
  ok('no pipeline errors', res.errors.length === 0, res.errors);
  ok('alpha channel is a real matte (background and foreground present)', res.s1.lo > 0.05 && res.s1.hi > 0.02, res.s1);
  ok('each segment() call waits for a newer frame', res.advanced >= 2, res.advanced);
  ok('no uncaught page errors', errs.length === 0, errs.slice(0, 3));
  console.log('tier', res.tier, 'dtype', res.dtype, 'outFps(swiftshader, not a speed measure)', res.outFps);
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FAIL gate crashed', e); process.exit(1); });
