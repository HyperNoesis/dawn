# F614: the review page against a stand-in database: a visitor sees comments as plain text and can add one.
import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
STUB = """const rows=[{at:65,name:'A',body:'<img src=x onerror=window.bad=1>'}];
window.supabase={createClient:()=>({storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:''}})})},
rpc:async(n,a)=>{if(n==='add_review_comment'){rows.push({at:a.at_s,name:a.who,body:a.what});return{}}return{data:{title:'Cut 1',path:'p',comments:rows}}}})};"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8769'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.route('**/vendor/supabase/supabase.js', lambda r: r.fulfill(body=STUB, content_type='text/javascript'))
            await asyncio.sleep(1); await pg.goto('http://localhost:8769/review.html?r=abc'); await pg.wait_for_selector('li')
            await pg.fill('[placeholder="Your name"]', 'B'); await pg.fill('[placeholder="Comment at this moment"]', 'Nice'); await pg.click('text=Add comment')
            await pg.wait_for_function("document.querySelectorAll('li').length===2")
            assert not await pg.evaluate('window.bad') and '1:05' in await pg.inner_text('ul') and not errs, errs
            print('review e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
