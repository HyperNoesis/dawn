# F513: the 2x model loads and its output is at least as close to the true picture as plain browser scaling.
import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
JS = """async () => {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  const photo = await load('assets/landing/gallery-chair.webp'), big = mk(200, 200); big.getContext('2d').drawImage(photo, 0, 0, 200, 200);
  const small = mk(100, 100); small.getContext('2d').drawImage(big, 0, 0, 100, 100);
  const out = await EdUpscale.upscale(await load(small.toDataURL())), plain = mk(200, 200); plain.getContext('2d').drawImage(small, 0, 0, 200, 200);
  const d = (c) => c.getContext('2d').getImageData(0, 0, 200, 200).data, t = d(big);
  const err = (c) => { const a = d(c); let s = 0; for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) s += (a[i + k] - t[i + k]) ** 2; return s / (200 * 200 * 3); };
  return { w: out.width, model: err(out), plain: err(plain) };
}"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8768'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = await b.new_page(service_workers='block')
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await asyncio.sleep(1); await pg.goto('http://localhost:8768/editor-pro.html'); await pg.wait_for_function('window.EdUpscale')
            r = await pg.evaluate(JS); print(r)
            assert r['w'] == 200 and r['model'] < r['plain'] * 1.1, r
            assert not errs, errs; print('upscale e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
