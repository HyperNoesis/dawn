import asyncio, subprocess, sys, pathlib, base64
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8766'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await asyncio.sleep(1); await pg.goto('http://localhost:8766/editor-pro.html'); await pg.wait_for_function('window.EdUI && window.EdBin')
            files = [{'n': n, 't': t, 'd': base64.b64encode(pathlib.Path('/tmp/m/' + n).read_bytes()).decode()} for n, t in [('a.mp4', 'video/mp4'), ('al.webm', 'video/webm'), ('g.gif', 'image/gif')]]
            r = await pg.evaluate("""async(files)=>{const p=EdModel.newProject('t','9:16');await EdStore.putProject(p);await EdUI.openProject(p);
              const items=files.map(f=>({name:f.n,blob:new Blob([Uint8Array.from(atob(f.d),c=>c.charCodeAt(0))],{type:f.t})}));await EdUI.importBlobs(items);
              const S=EdUI.S,as=Object.values(S.p.assets),g=as.find(a=>a.name==='g.gif');
              return {n:as.length,alpha:await EdBin.hasAlpha(items[1].blob),opaque:await EdBin.hasAlpha(items[0].blob),gif:!!S.eng.assets&&true,det:await EdBin.details(items[0].blob,as.find(a=>a.name==='a.mp4')),anim:!!(await EdAnim.load(items[2].blob,'g.gif'))}}""", files)
            print(r); assert r['n'] == 3 and r['alpha'] and not r['opaque'] and r['anim']
            if await pg.locator('button:has-text("Skip")').count(): await pg.click('button:has-text("Skip")')
            await pg.evaluate("()=>{EdUI.S.mediaTab='bin';EdUI.openTool('media')}")
            rows = pg.locator('[data-asset]'); assert await rows.count() == 3
            await pg.fill('input[placeholder="Search project media"]', 'a.mp4'); assert await rows.count() == 1
            await rows.first.click(); await pg.click('.mcard .chip:has-text("Favourite")')
            before = await pg.evaluate("()=>EdUI.S.p.tracks.reduce((n,t)=>n+t.clips.length,0)")
            await pg.click('button:has-text("Add at playhead")')
            assert await pg.evaluate("()=>EdUI.S.p.tracks.reduce((n,t)=>n+t.clips.length,0)") == before + 1
            assert await pg.evaluate("()=>Object.values(EdUI.S.p.assets).some(a=>a.fav)")
            assert not errs, errs; print('s22 e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
