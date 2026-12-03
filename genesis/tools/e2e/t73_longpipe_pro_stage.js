// CI GATE: Longpipe Pro camera stage (reframe + fixed output size) in real Chromium. Touch-up needs CDN-mirrored face files, so it is not gated here.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), FIX = path.join(__dirname, 'fixtures');
const { chromium } = require(process.env.PW_LIB || 'playwright');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
(async () => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
  const srv = http.createServer((q, r) => {
    let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (q.url.startsWith('/__t73')) { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!doctype html><body><video id=cam muted playsinline></video><script src="js/providers/longpipe-provider.js"></script><script src="js/providers/longpipe-pro.js"></script>'); }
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
  await page.goto(base + '/__t73');
  const res = await page.evaluate(async () => {
    const cam = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: true });
    const out = await VS.LongpipePro.wrap(cam, { reframe: true, res: '720' });
    const v = document.getElementById('cam'); v.srcObject = out; await v.play();
    let n = 0; await new Promise((r) => { const t = (now, m) => { n++; if (n >= 4) r(); else v.requestVideoFrameCallback(t); }; v.requestVideoFrameCallback(t); setTimeout(r, 20000); });
    for (let i = 0; i < 80 && v.videoWidth !== 1280; i++) await new Promise((r) => setTimeout(r, 250));   // the output switches from camera size to the requested size once the model is up
    const r = { w: v.videoWidth, h: v.videoHeight, frames: n, hasAudio: out.getAudioTracks().length, info: VS.proStageInfo };
    out.getVideoTracks()[0].stop();
    const ended = cam.getVideoTracks()[0].readyState;
    return Object.assign(r, { rawEnded: ended });
  });
  ok('output size is the requested 1280x720', res.w === 1280 && res.h === 720, [res.w, res.h]);
  ok('frames are produced', res.frames >= 4, res.frames);
  ok('mic track is kept', res.hasAudio === 1, res.hasAudio);
  ok('stopping the processed track stops the camera', res.rawEnded === 'ended', res.rawEnded);
  ok('no uncaught page errors', errs.length === 0, errs.slice(0, 3));
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FAIL gate crashed', e); process.exit(1); });
