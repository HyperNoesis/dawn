# Studio chart, reactions and timer bar draw on the graphics overlay. Loads the Studio scripts on a blank page (no camera or account).
import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8767'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(service_workers='block')
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await asyncio.sleep(1); await pg.goto('http://localhost:8767/manifest.json')
            await pg.set_content('<input id="x"><button id="gfxClearAll">Clear</button>')
            for f in ['js/graphics.js', 'js/ed/s60-chart-logic.js', 'js/ed/s60-chart.js', 'js/studio-onscreen.js']:
                await pg.add_script_tag(url='http://localhost:8767/' + f)
            lit = "()=>{const G=VS.Graphics;G.draw(performance.now()+600);return G.canvas.getContext('2d').getImageData(0,0,960,540).data.filter((v,i)=>i%4===3&&v>0).length}"
            assert await pg.evaluate(lit) == 0
            await pg.click('summary:has-text("Chart on screen")')
            await pg.fill('#osData', 'Mon, 12'); await pg.click('button:has-text("Show chart")'); assert await pg.evaluate(lit) == 0, 'one row is refused'
            await pg.fill('#osData', 'Mon, 12\nTue, 18'); await pg.click('button:has-text("Show chart")'); assert await pg.evaluate(lit) > 10000
            await pg.evaluate('VS.Graphics.clearAll()'); assert await pg.evaluate(lit) == 0
            await pg.click('summary:has-text("Reactions")'); await pg.click('button[aria-label=Clap]'); assert await pg.evaluate(lit) > 0
            await pg.evaluate('VS.Graphics.clearAll();VS.OnScreen.startBar(5)'); assert await pg.evaluate(lit) >= 960 * 6
            await pg.evaluate('VS.OnScreen.stopBar()'); assert await pg.evaluate(lit) == 0
            assert not errs, errs; print('studio on-screen e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
