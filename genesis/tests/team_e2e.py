# F612/F613: the team page against a stand-in database: a viewer gets no upload or role controls.
import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
STUB = """const T={teams:[{id:'t',name:'Crew',invite:'i'}],team_members:[{team_id:'t',user_id:'me',role:'viewer',label:'me@x'}]};
window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:'me'}}}})},storage:{from:()=>({list:async()=>({data:[{name:'logo.png'}]})})},
from:(n)=>{const q={select:()=>q,order:()=>q,then:(f)=>f({data:T[n]})};return q}})};"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8770'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.route('**/vendor/supabase/supabase.js', lambda r: r.fulfill(body=STUB, content_type='text/javascript'))
            await asyncio.sleep(1); await pg.goto('http://localhost:8770/team.html'); await pg.wait_for_selector('h2')
            text = await pg.inner_text('#app')
            assert 'logo.png' in text and 'Leave team' in text and 'Delete' not in text and await pg.locator('input[type=file],select').count() == 0 and not errs, (text, errs)
            print('team e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
