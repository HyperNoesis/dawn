# Step 4.1 F024: the Sync row on the project list, against an in-page fake Supabase (no network, no real account).
import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
FAKE = """
window.__fakeRows=[]; window.__files={}; window.__signedIn=true;
window.__gsSb={auth:{getSession:async()=>window.__signedIn?{data:{session:{user:{id:'u1'}}},error:null}:{data:{session:null},error:null}},
 storage:{from(){return{list:async(u)=>({data:Object.entries(window.__files).filter(([k])=>k.startsWith(u+'/')).map(([k,b])=>({name:k.split('/')[1],metadata:{size:b.size},created_at:new Date().toISOString()})),error:null}),
  upload:async(k,b)=>{window.__files[k]=b;return{error:null}},download:async(k)=>({data:window.__files[k],error:null}),remove:async(a)=>{a.forEach(k=>delete window.__files[k]);return{error:null}}}}},
 from(){const q={op:'select',f:[],single:false};const rows=window.__fakeRows;const b={
  select(){return b},insert(r){q.op='insert';q.row=r;return b},update(p){q.op='update';q.patch=p;return b},eq(k,v){q.f.push([k,v]);return b},maybeSingle(){q.single=true;return b},
  then(res,rej){return Promise.resolve(ex()).then(res,rej)}};
  const m=(r)=>q.f.every(([k,v])=>r[k]===v);
  function ex(){if(q.op==='insert'){if(rows.some(r=>r.user_id===q.row.user_id&&r.project_id===q.row.project_id))return{data:null,error:{code:'23505',message:'dup'}};rows.push(JSON.parse(JSON.stringify(q.row)));return{data:[{rev:q.row.rev}],error:null}}
   const hit=rows.filter(m);if(q.op==='update'){hit.forEach(r=>Object.assign(r,JSON.parse(JSON.stringify(q.patch))));return{data:hit.map(r=>({rev:r.rev})),error:null}}
   const out=hit.map(r=>JSON.parse(JSON.stringify(r)));return{data:q.single?(out[0]||null):out,error:null}}
  return b}};
"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script("localStorage.setItem('ged_tour_v1','1')")
            await pg.add_init_script(FAKE)
            await asyncio.sleep(1); await pg.goto('http://localhost:8765/editor-pro.html'); await pg.wait_for_function('window.EdUI && window.EdHome && window.EdSyncUI')
            await pg.evaluate("async()=>{const p=EdModel.newProject('Sync me','9:16');await EdStore.putProject(p);await EdUI.renderHome()}")
            await pg.wait_for_selector('[data-ctl=sync-row]')
            assert 'Not synced yet' in await pg.inner_text('[data-ctl=sync-status]')
            # 1 upload
            await pg.click('[data-act=sync-now]'); await pg.wait_for_function("document.querySelector('[data-ctl=sync-status]').textContent.includes('sent')")
            assert await pg.evaluate("window.__fakeRows.length") == 1
            # 2 run again: nothing to do
            await pg.click('[data-act=sync-now]'); await pg.wait_for_function("document.querySelector('[data-ctl=sync-status]').textContent.includes('up to date')")
            assert await pg.evaluate("window.__fakeRows[0].rev") == 1
            # 3 a project missing here but in the cloud comes back (new device)
            await pg.evaluate("async()=>{const l=await EdStore.listProjects();await EdStore.delProject(l[0].id);localStorage.removeItem('gs_sync_v1');await EdUI.renderHome()}")
            await pg.wait_for_selector('[data-ctl=sync-row]'); await pg.click('[data-act=sync-now]')
            await pg.wait_for_function("document.querySelector('[data-ctl=sync-status]').textContent.includes('received')")
            assert await pg.evaluate("(async()=>(await EdStore.listProjects()).map(p=>p.name).join())()") == 'Sync me'
            # 3b media: nothing leaves the device until the box is ticked, then it is backed up and restored
            await pg.evaluate("async()=>{const p=(await EdStore.listProjects())[0];p.assets.a1={name:'clip.png',kind:'image'};await EdStore.putProject(p);await EdStore.putMedia('a1',new Blob(['pixels'],{type:'image/png'}),{name:'clip.png'});await EdUI.renderHome()}")
            await pg.wait_for_selector('[data-ctl=sync-row]'); await pg.click('[data-act=sync-now]'); await pg.wait_for_function("document.querySelector('[data-ctl=sync-status]').textContent.includes('sent')")
            assert await pg.evaluate("Object.keys(window.__files).length") == 0
            await pg.check('[data-ctl=sync-media]'); await pg.click('[data-act=sync-now]'); await pg.wait_for_function("document.querySelector('[data-ctl=sync-status]').textContent.includes('backed up')")
            await pg.evaluate("EdStore.delMedia('a1')"); await pg.click('[data-act=sync-now]'); await pg.wait_for_function("document.querySelector('[data-ctl=sync-status]').textContent.includes('restored')")
            assert await pg.evaluate("(async()=>(await EdStore.getMedia('a1')).blob.text())()") == 'pixels'
            # 4 deleting here through the real delete path reaches the cloud
            await pg.evaluate("async()=>{const l=await EdStore.listProjects();await EdUI.hooks&&0;}")
            await pg.locator('.dots').first.click(); await pg.click('.mitem:has-text("Move to Trash")')
            await pg.locator('.btn:has-text("Delete"), .btn:has-text("OK"), .btn:has-text("Yes")').last.click(); await pg.wait_for_timeout(500)
            await pg.click('[data-act=trash]'); await pg.click('.mitem button:has-text("Delete forever")')
            await pg.locator('.btn:has-text("Delete"), .btn:has-text("OK"), .btn:has-text("Yes")').last.click(); await pg.wait_for_timeout(500)
            await pg.click('[data-act=sync-now]'); await pg.wait_for_function("document.querySelector('[data-ctl=sync-status]').textContent.includes('removed from the cloud')")
            assert await pg.evaluate("window.__fakeRows[0].deleted") is True
            # 5 signed out: the button asks to sign in and sends nothing
            await pg.evaluate("window.__signedIn=false;EdUI.renderHome()"); await pg.wait_for_function("document.querySelector('[data-act=sync-now]')&&document.querySelector('[data-act=sync-now]').textContent==='Sign in'")
            await pg.screenshot(path='/tmp/s60.png')
            assert not errs, errs; print('s60 sync e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
