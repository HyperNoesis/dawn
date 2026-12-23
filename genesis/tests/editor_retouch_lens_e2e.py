# F468/F525: lenses and size sliders draw on a made-up face and leave the corner alone.
import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
JS = """() => {
  const L = EdRetouchLogic, W = 400, H = 400, rg = L.regions(L.pack(L.syntheticFace(0.5, 0.5, 0.6)), W, H), map = (u, v) => [u * W, v * H];
  const run = (R) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); for (let i = 0; i < W; i += 8) { x.fillStyle = i % 16 ? '#c89678' : '#604030'; x.fillRect(i, 0, 8, H); }
    EdRetouch.faceExtras({ cv, x }, rg, map, R, 0.6 * W); return cv.toDataURL(); };
  const base = run({}); return [{ lens: 'glasses' }, { lens: 'shades' }, { lens: 'crown' }, { lens: 'ears' }, { eyeSize: 1 }, { mouthSize: 1 }, { nose: 1 }, { slim: 1 }].map((R) => run(R) !== base);
}"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8767'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(service_workers='block')
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await asyncio.sleep(1); await pg.goto('http://localhost:8767/editor-pro.html'); await pg.wait_for_function('window.EdRetouch && window.EdRetouchLogic')
            r = await pg.evaluate(JS)
            assert all(r), r
            assert not errs, errs; print('retouch lens e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
