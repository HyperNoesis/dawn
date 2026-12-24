import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script("localStorage.setItem('ged_tour_v1','1')")  # first-run tour would cover the buttons
            await asyncio.sleep(1); await pg.goto('http://localhost:8765/editor-pro.html'); await pg.wait_for_function('window.EdUI && window.EdHome')
            await pg.evaluate("""async()=>{for(const [n,f] of [['Alpha','Trips'],['Beta','']]){const p=EdModel.newProject(n,'9:16');if(f)p.folder=f;await EdStore.putProject(p)}
              await EdStore.putMedia('orphan1',new Blob(['x'.repeat(2000)],{type:'video/mp4'}),{});await EdUI.renderHome()}""")
            cards = pg.locator('.pcard:not(.new)')
            assert await cards.count() == 2
            await pg.fill('input[type=search]', 'alp'); assert await cards.count() == 1
            await pg.fill('input[type=search]', ''); await pg.click('.chip:has-text("Trips")'); assert await cards.count() == 1
            await pg.click('.chip:has-text("All")')
            await pg.click('button:has-text("Storage")'); await pg.click('button:has-text("Clean up")'); await pg.wait_for_timeout(500)
            assert await pg.evaluate("async()=>!(await EdStore.getMedia('orphan1'))")
            if await pg.locator('button:has-text("Skip")').count(): await pg.click('button:has-text("Skip")')
            await pg.locator('.dots').first.click(); await pg.click('.mitem:has-text("Choose cover")'); await pg.wait_for_selector('text=Project cover'); await pg.click('button:has-text("Cancel")')
            await pg.click('button:has-text("Select")'); await pg.click('button:has-text("Select all")'); await pg.click('button:has-text("Delete (2)")')
            await pg.wait_for_timeout(300)
            confirm_path = pathlib.Path('/tmp/confirm.png')
            confirm_path.parent.mkdir(parents=True, exist_ok=True)
            await pg.screenshot(path=str(confirm_path))
            await pg.locator('.btn:has-text("Delete"), .btn:has-text("OK"), .btn:has-text("Yes")').last.click(); await pg.wait_for_timeout(700)
            assert await cards.count() == 0, await cards.count()
            assert not errs, errs; print('s21 e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
