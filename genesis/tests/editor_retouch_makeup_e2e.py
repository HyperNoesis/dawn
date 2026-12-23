# Step 4.12 F526: makeup changes lips, cheeks and brows only, on a made-up face over a flat picture.
import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
JS = """() => {
  const L = EdRetouchLogic, W = 400, H = 400, rg = L.regions(L.pack(L.syntheticFace(0.5, 0.5, 0.6)), W, H), map = (u, v) => [u * W, v * H];
  const run = (R) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.fillStyle = '#c89678'; x.fillRect(0, 0, W, H);
    EdRetouch.retouchFace({ cv, x }, rg, map, Object.assign({ skin: 0, tone: 0, teeth: 0, eyes: 0, under: 0 }, R), 0.6 * W); return x; };
  const at = (x, p) => Array.from(x.getImageData(Math.round(p[0] * W), Math.round(p[1] * H), 1, 1).data.slice(0, 3)).join();
  const lip = [rg.lips.reduce((s, p) => s + p[0], 0) / rg.lips.length, Math.max(...rg.lips.map((p) => p[1])) - 0.012];
  const spots = { lip, cheek: rg.cheeks[0], brow: L.centroid(rg.brows[0]), corner: [0.02, 0.02] };
  const out = {};
  for (const [name, R] of [['none', {}], ['lip', { lip: 1 }], ['blush', { blush: 1 }], ['brow', { brow: 1 }]]) { const x = run(R); out[name] = {}; for (const k in spots) out[name][k] = at(x, spots[k]); }
  return out;
}"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8766'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(service_workers='block')
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await asyncio.sleep(1); await pg.goto('http://localhost:8766/editor-pro.html'); await pg.wait_for_function('window.EdRetouch && window.EdRetouchLogic')
            r = await pg.evaluate(JS)
            for name, spot in [('lip', 'lip'), ('blush', 'cheek'), ('brow', 'brow')]:
                assert r[name][spot] != r['none'][spot], (name, r)
                assert r[name]['corner'] == r['none']['corner'], (name, r)
            assert not errs, errs; print('retouch makeup e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
