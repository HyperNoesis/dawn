import asyncio, subprocess, sys, pathlib, os
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SRT = '1\n00:00:01,000 --> 00:00:03,000\nHello there\n\n2\n00:00:04,000 --> 00:00:06,000\nSecond line\n'
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script("localStorage.setItem('ged_tour_v1','1')")
            await asyncio.sleep(1); await pg.goto('http://localhost:8765/editor-pro.html'); await pg.wait_for_function('window.EdUI && window.EdHome && window.Ed42UI')
            # F011 tags: tag a project from its menu, filter by the chip, search by tag, bulk tag
            await pg.evaluate("""async()=>{for(const n of ['Alpha','Beta']) await EdStore.putProject(EdModel.newProject(n,'9:16')); await EdUI.renderHome()}""")
            cards = pg.locator('.pcard:not(.new)'); assert await cards.count() == 2
            await pg.locator('.dots').first.click(); await pg.click('.mitem:has-text("Tags")')
            await pg.wait_for_timeout(200); await pg.locator('.modal input, dialog input, input.txt').last.fill('Vlog, #Intro')
            await pg.locator('.btn.key, button:has-text("OK"), button:has-text("Save")').last.click(); await pg.wait_for_timeout(400)
            assert await pg.locator('[data-ctl=tag-chips] .chip').count() == 2, 'two tag chips'
            await pg.click('[data-ctl=tag-chips] .chip:has-text("#vlog")'); assert await cards.count() == 1
            await pg.click('[data-ctl=tag-chips] .chip:has-text("#vlog")'); assert await cards.count() == 2
            await pg.fill('input[type=search]', 'intro'); assert await cards.count() == 1
            await pg.fill('input[type=search]', '')
            # F030: new project from subtitles
            await pg.click('.pcard.new'); await pg.wait_for_selector('[data-act=from-srt]')
            async with pg.expect_file_chooser() as fc: await pg.click('[data-act=from-srt]')
            ch = await fc.value; await ch.set_files({'name': 'talk.srt', 'mimeType': 'text/plain', 'buffer': SRT.encode()})
            await pg.wait_for_function("EdUI.S.p && EdUI.S.p.captionsOnly", timeout=8000)
            n = await pg.evaluate("EdUI.S.p.tracks.reduce((a,t)=>a+t.clips.filter(c=>c.type==='text').length,0)")
            assert n == 2, n
            assert await pg.evaluate("Math.abs(EdModel.duration(EdUI.S.p)-6)<0.1")
            # F020: swipe compare of two versions of this project
            await pg.evaluate("""async()=>{const S=EdUI.S,V=EdVersions,a=V.make(S.p,'Before',false);a.t=Date.now()-5000;
              const c=S.p.tracks.flatMap(t=>t.clips)[0];c.text.str='Changed words';c.start+=0.5;const b=V.make(S.p,'After',false);
              window.__cmp=Ed42UI.openCompare(a,b)}""")
            await pg.wait_for_selector('[data-ctl=compare-swipe]'); await pg.wait_for_function("document.querySelectorAll('[data-ctl=compare-swipe] canvas').length>=2", timeout=15000)
            await pg.locator('[aria-label="Compare time"]').fill('2'); await pg.wait_for_timeout(1500)
            await pg.locator('[aria-label="Swipe position"]').fill('20')
            clip = await pg.evaluate("document.querySelector('[data-ctl=compare-swipe] > div:nth-child(3)').style.clipPath"); assert '20%' in clip, clip
            assert await pg.locator('[data-ctl=compare-diff] .vrow').count() >= 1
            lit = await pg.evaluate("[...document.querySelectorAll('[data-ctl=compare-swipe] canvas')].map(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>60)n++;return n})")
            print('lit pixels per canvas', lit); assert max(lit) > 50, 'the compared frame shows the captions: %s' % lit
            await pg.screenshot(path='/tmp/s44_compare.png')
            assert not errs, errs; print('p3.1 e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
