// CI GATE: the editor's Cutout bake (EdCutout.run -> MatteBake, frame by frame) in real Chromium, offline.
// Checks: stored mattes are HD (q 2, long side > 256), timestamps are exact (no real-time drift), the matte decodes from its
// run-length form, matches the ground-truth silhouette on frame 0, and the cancel signal stops the run.
// Speed is printed, not judged (software GL).
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), FIX = path.join(__dirname, 'fixtures');
const { chromium } = require(process.env.PW_LIB || 'playwright');
const MIN_IOU = Number(process.env.CUT_MIN_IOU || 0.80);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webm': 'video/webm' };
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
  const exe = process.env.CHROME_PATH || ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p));
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 480, height: 900 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(); const pageErrs = [], blocked = [];
  page.on('pageerror', (e) => pageErrs.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { blocked.push(r.request().url()); r.abort(); });
  await page.goto(base + '/longpipe-lab.html');
  await page.addScriptTag({ path: path.join(ROOT, 'js/providers/matte-bake.js') });
  await page.addScriptTag({ path: path.join(ROOT, 'js/ed/cutout.js') });
  const res = await page.evaluate(async ({ clip, gtUrl, tier }) => {
    const C = window.EdCutout, SW = 160, SH = 120;
    const gt = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = gtUrl; });
    const read = (src, alphaCh) => { const k = document.createElement('canvas'); k.width = SW; k.height = SH; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, SW, SH); const d = x.getImageData(0, 0, SW, SH).data, o = new Float32Array(SW * SH); for (let i = 0; i < o.length; i++) o[i] = (alphaCh ? d[i * 4 + 3] : d[i * 4]) / 255; return o; };
    const G = read(gt, false);
    const blob = await (await fetch(clip)).blob(), url = URL.createObjectURL(blob);
    const t0 = performance.now(); const prog = [];
    const rec = await C.run({ assetId: 't77', url, from: 0, to: 1, quality: 'fast', tier, fps: 8, onProgress: (p) => prog.push(p) });
    const ms = Math.round(performance.now() - t0);
    const m0 = C.matteAt('t77', 0, 0.2), cv = C.matteCanvas(m0), M = read(cv, true);
    let inter = 0, uni = 0; for (let i = 0; i < G.length; i++) { const a = G[i] > 0.5, b = M[i] > 0.5; if (a && b) inter++; if (a || b) uni++; }
    const ts = rec.frames.map((f) => f.t);
    let rawBytes = rec.w * rec.h, zBytes = rec.frames[0].z.length;
    // cancel: abort straight away
    const ac = new AbortController(); ac.abort(); let cancelled = false;
    try { await C.run({ assetId: 't77b', url, from: 0, to: 1, quality: 'fast', tier, signal: ac.signal }); } catch (e) { cancelled = !!e.cancelled; }
    return { ms, n: rec.frames.length, w: rec.w, h: rec.h, q: rec.q, tier: rec.tier, ts, iou: inter / Math.max(1, uni), rawBytes, zBytes, progEnd: prog[prog.length - 1], cancelled, cover: M.reduce((s, v) => s + v, 0) / M.length };
  }, { clip: base + '/tools/e2e/fixtures/raw_clip.webm', gtUrl: base + '/tools/e2e/fixtures/gt_alpha_640x480.png', tier: process.env.CUT_TIER || 'xs' });
  console.log(JSON.stringify({ ms: res.ms, n: res.n, w: res.w, h: res.h, tier: res.tier, zBytes: res.zBytes, rawBytes: res.rawBytes, iou: +res.iou.toFixed(3) }));
  ok('matte is stored in HD form (q 2)', res.q === 2);
  ok('matte is bigger than the old 256 px', Math.max(res.w, res.h) > 256, { w: res.w, h: res.h });
  ok('about one frame per step (8 fps over 1 s)', res.n >= 8 && res.n <= 10, res.n);
  ok('timestamps strictly increase', res.ts.every((t, i) => i === 0 || t > res.ts[i - 1]));
  ok('timestamps sit on the frame grid (no real-time drift)', res.ts.every((t, i) => Math.abs(t - i / 8) < 0.06), res.ts.map((t) => +t.toFixed(3)));
  ok('run-length frame is much smaller than raw', res.zBytes < res.rawBytes / 5, [res.zBytes, res.rawBytes]);
  ok('progress reaches 1', res.progEnd === 1);
  ok('matte covers a person, not nothing or everything', res.cover > 0.05 && res.cover < 0.95, +res.cover.toFixed(3));
  ok('frame 0 matches the ground-truth silhouette (IoU >= ' + MIN_IOU + ')', res.iou >= MIN_IOU, +res.iou.toFixed(3));
  ok('cancel stops the run', res.cancelled);
  ok('no page errors', pageErrs.length === 0, pageErrs.slice(0, 3));
  ok('no external requests', blocked.length === 0, blocked.slice(0, 3));
  await browser.close(); srv.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
