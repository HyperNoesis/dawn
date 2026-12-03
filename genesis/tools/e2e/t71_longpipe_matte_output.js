// CI GATE: GENESIS PATCH 1 - EffectsPipeline with background 'matte' outputs the grey alpha matte (r==g==b, real model output),
// while background 'none' still passes the colour camera through. Runs in real Chromium (software WebGL2) with OUR weights.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), FIX = path.join(__dirname, 'fixtures');
const { chromium } = require(process.env.PW_LIB || 'playwright');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
(async () => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
  const srv = http.createServer((q, r) => {
    let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!fs.existsSync(f) && /model_[a-z]+\.bin$/.test(f)) f = f.replace(/\.bin$/, '.f16.bin');
    if (q.url.startsWith('/__t71')) { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!doctype html><body><video id=o muted playsinline></video>'); }
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const exe = process.env.CHROME_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p));
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + path.join(FIX, 'webcam_clip.mjpeg')] });
  const ctx = await browser.newContext({ serviceWorkers: 'block', permissions: ['camera'] });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(base + '/__t71');
  const run = async (bg) => page.evaluate(async ({ bg, url, wb }) => {
    const { EffectsPipeline } = await import(url);
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    const perr = [];
    const p = new EffectsPipeline(stream, { background: bg, backend: 'webgl2', preset: 'xs', weightsBaseUrl: wb, onError: (e) => perr.push(e.message) });
    const v = document.getElementById('o'); v.srcObject = p.stream; await v.play().catch(() => {});
    const info = await p.ready;
    await new Promise((r) => setTimeout(r, 6000));
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let grey = 0, n = 0, lo = 0, hi = 0, mid = 0;
    for (let i = 0; i < d.length; i += 16) { n++; if (Math.abs(d[i] - d[i + 1]) <= 3 && Math.abs(d[i + 1] - d[i + 2]) <= 3) grey++; const r = d[i]; if (r < 40) lo++; else if (r > 215) hi++; else mid++; }
    p.destroy(); stream.getTracks().forEach((t) => t.stop());
    return { info, w: c.width, h: c.height, greyFrac: grey / n, lo: lo / n, hi: hi / n, mid: mid / n, perr };
  }, { bg, url: base + '/vendor/longpipe/dist/longpipe-pipeline.js', wb: base + '/models/longpipe/' });
  const matte = await run('matte');
  ok('matte: pipeline ready on a real GPU backend', matte.info && matte.info.backend !== 'none', matte.info);
  ok('matte: no pipeline errors', matte.perr.length === 0, matte.perr.slice(0, 3));
  ok('matte: output is grey (r==g==b) for >=98% of pixels', matte.greyFrac >= 0.98, matte.greyFrac);
  ok('matte: output is a mask (has both background and foreground levels)', matte.lo > 0.05 && matte.hi > 0.02, { lo: matte.lo, hi: matte.hi, mid: matte.mid });
  const none = await run('none');
  ok('none: still colour passthrough (model off)', none.greyFrac < 0.9, none.greyFrac);
  ok('no uncaught page errors', errs.length === 0, errs.slice(0, 3));
  console.log('size', matte.w + 'x' + matte.h);
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FAIL gate crashed', e); process.exit(1); });
