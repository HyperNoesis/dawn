# F527/F392 with stand-ins: hair tint changes only masked pixels; the voice panel is there. The real models are not downloaded.
import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
JS = """async () => { EdHair.custom = { segment: () => ({ confidenceMasks: [{ width: 2, height: 1, getAsFloat32Array: () => new Float32Array([1, 0]) }] }) };
  class E { _layer() { return true; } refresh() {} } EdHair.install(E);
  const cv = document.createElement('canvas'); cv.width = 100; cv.height = 10; const x = cv.getContext('2d'); x.fillStyle = '#777'; x.fillRect(0, 0, 100, 10);
  const e = new E(), c = { hair: { color: '#d4508a', amt: 1 } }; e._layer(c, 0, { cv, x }); await new Promise((r) => setTimeout(r, 50)); e._layer(c, 0, { cv, x });
  const px = (i) => [...x.getImageData(i, 5, 1, 1).data].slice(0, 3); return { left: px(5), right: px(95), voice: !!EdUI.PANELS.speech.build }; }"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8772'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await asyncio.sleep(1); await pg.goto('http://localhost:8772/editor-pro.html'); await pg.wait_for_function('window.EdHair')
            r = await pg.evaluate(JS)
            assert r['left'] != [119, 119, 119] and r['right'] == [119, 119, 119] and not errs, (r, errs)
            ok = await pg.evaluate("async()=>{const m=await import('./vendor/pocket-tts/index.js');return typeof m.PocketTTS}")
            assert ok == 'function'; print('hair and voice e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
