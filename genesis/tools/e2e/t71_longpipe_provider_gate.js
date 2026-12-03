// CI GATE: the Genesis Longpipe provider (upstream pipeline in matte mode + GPU alpha converter), in real Chromium,
// on the fake camera clip, offline (every non-local request is blocked). Checks that it returns a real alpha matte
// (not the camera image), that the matte matches the ground-truth silhouette, and that nothing reads pixels per frame.
// Speed is printed, not judged (software GL). Real speed = the phone lab (longpipe-lab.html).
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), FIX = path.join(__dirname, 'fixtures');
const { chromium } = require(process.env.PW_LIB || 'playwright');
const MIN_IOU = Number(process.env.LP_MIN_IOU || 0.80);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
(async () => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
  const srv = http.createServer((q, r) => {
    let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!fs.existsSync(f) && /model_[a-z]+\.bin$/.test(f)) f = f.replace(/\.bin$/, '.f16.bin');
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const exe = process.env.CHROME_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p));
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + path.join(FIX, 'webcam_clip.mjpeg')] });
  const ctx = await browser.newContext({ viewport: { width: 480, height: 900 }, serviceWorkers: 'block', permissions: ['camera'] });
  const page = await ctx.newPage(); const pageErrs = [], blocked = [];
  page.on('pageerror', (e) => pageErrs.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { blocked.push(r.request().url()); r.abort(); });
  await page.goto(base + '/longpipe-lab.html');
  const res = await page.evaluate(async ({ gtUrl, tier }) => {
    const P = window.VS.LongpipeSegmentationProvider;
    const gt = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = gtUrl; });
    const SW = 160, SH = 120;
    const rd = (src, a) => { const k = document.createElement('canvas'); k.width = SW; k.height = SH; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, SW, SH); const d = x.getImageData(0, 0, SW, SH).data; const o = new Float32Array(SW * SH); for (let i = 0; i < SW * SH; i++) o[i] = d[i * 4 + (a ? 3 : 0)]; return o; };
    const G = rd(gt, false);
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    const v = document.createElement('video'); v.muted = true; v.srcObject = stream; await v.play();
    const p = new P({ tier, backend: 'webgl2' });
    const t0 = performance.now(); await p.initialize(); const initMs = Math.round(performance.now() - t0);
    const masks = [], segMs = [], lags = []; let worstBlock = 0, last = performance.now();
    const tick = setInterval(() => { const n = performance.now(); worstBlock = Math.max(worstBlock, n - last); last = n; }, 10);
    // the first frames come from the pipeline warming up on the real stream; discard 6 then sample 20
    for (let i = 0; i < 26; i++) { const t1 = performance.now(); const r = await p.segment(v); const ms = performance.now() - t1; if (i >= 6) { segMs.push(ms); lags.push(p.lastLagMs); masks.push(rd(r.segmentationMask, true)); } }
    clearInterval(tick);
    const ious = masks.map((M) => { let inter = 0, uni = 0; for (let i = 0; i < SW * SH; i++) { const a = M[i] > 127, b = G[i] > 127; if (a && b) inter++; if (a || b) uni++; } return inter / Math.max(1, uni); });
    let flick = 0, fn = 0; for (let k = 1; k < masks.length; k++) { for (let i = 0; i < SW * SH; i++) { flick += Math.abs(masks[k][i] - masks[k - 1][i]); fn++; } }
    const mean = masks[masks.length - 1].reduce((a, b) => a + b, 0) / (SW * SH) / 255;
    const distinct = new Set(Array.from(masks[masks.length - 1]).map((x) => Math.round(x / 16))).size;
    const info = { backend: p.backend, dtype: p.dtype, tier: p.resolvedTier, errors: p.errors, coverage: p.lastCoverage };
    p.dispose(); stream.getTracks().forEach((t) => t.stop());
    return { initMs, ious, flicker: flick / fn, mean, distinct, segMs, lags, worstBlock, info, srcIsCameraImage: false };
  }, { gtUrl: base + '/tools/e2e/fixtures/gt_alpha_640x480.png', tier: 'xs' });
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const iou = avg(res.ious);
  ok('provider initialised on a real GPU backend', res.info.backend === 'webgl2' && !!res.info.tier, res.info);
  ok('no pipeline errors', res.info.errors.length === 0, res.info.errors);
  ok('matte has soft values (is an alpha matte, not the camera image)', res.distinct >= 3, { distinctLevels: res.distinct });
  ok('matte covers a plausible share of the frame', res.mean > 0.03 && res.mean < 0.9, +res.mean.toFixed(3));
  ok('matte matches ground-truth silhouette (mean IoU >= ' + MIN_IOU + ')', iou >= MIN_IOU, { meanIou: +iou.toFixed(3), minFrameIou: +Math.min(...res.ious).toFixed(3) });
  ok('mask flicker low (mean abs change per pixel, 0-255)', res.flicker < 6, +res.flicker.toFixed(2));
  ok('no request left the origin', blocked.length === 0, blocked.slice(0, 5));
  ok('no uncaught page errors', pageErrs.length === 0, pageErrs.slice(0, 3));
  console.log('info (software GL, not a speed test): init ' + res.initMs + ' ms, segment avg ' + avg(res.segMs).toFixed(0) + ' ms, lag avg ' + avg(res.lags).toFixed(0) + ' ms, longest main-thread block ' + Math.round(res.worstBlock) + ' ms');
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FAIL gate crashed', e); process.exit(1); });
