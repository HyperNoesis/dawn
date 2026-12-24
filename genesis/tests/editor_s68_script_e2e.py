# F545 with a stand-in picture service: one picture per sentence is added and credited.
import asyncio, base64, json, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8773'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.route('https://api.openverse.org/**', lambda r: r.fulfill(body=json.dumps({'results': [{'title': 'Sea', 'creator': 'A', 'license': 'by', 'url': 'https://pic.test/a.png'}]}), content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}))
            await asyncio.sleep(1); await pg.goto('http://localhost:8773/editor-pro.html'); await pg.wait_for_function('window.EdDub')
            r = await pg.evaluate("""async()=>{const got=[];EdUI.importBlobs=async(i)=>got.push(...i);const real=fetch;window.fetch=(u,o)=>String(u).startsWith('https://pic.test')?Promise.resolve(new Response(new Blob(['x']))):real(u,o);
              const c=await EdDub.scriptToVideo('The ocean is calm. Boats sail home.',()=>{});return {n:got.length,c}}""")
            assert r['n'] == 2 and 'by A, BY' in r['c'] and not errs, (r, errs)
            print('script e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
