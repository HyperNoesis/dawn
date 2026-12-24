"""W4: a take that kept its clean camera copy opens as room + person, and the room can be changed (and undone).
Run with a server on :8765 and /tmp/media/a.webm (tools/make-test-media.sh). The matting model is NOT exercised: EdCutout.run is stubbed,
so this proves the structure, the swap and the undo, not matte quality."""
import json, sys, base64
from playwright.sync_api import sync_playwright
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append("ASSERT " + m)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.on("console", lambda m: (errs.append("CONSOLE " + m.text) if m.type == "error" and "404" not in m.text else None))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    data = base64.b64encode(open("/tmp/media/a.webm", "rb").read()).decode()
    ids = pg.evaluate("""async (d)=>{const bin=atob(d),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const blob=new Blob([u],{type:'video/webm'}), SR=window.GenesisSceneRecipe, rec=SR.make({environmentId:'newsroom',aspect:'16:9'});
      const fin=await VS.storage.saveRecording(blob,{title:'Room take',createdAt:'now',aspect:'16:9'});
      const clean=await VS.storage.saveRecording(blob,SR.cleanMeta(fin,rec,{title:'Clean camera'}));
      await VS.storage.updateRecordingMeta(fin,{scene:rec,cleanId:clean});
      const old=await VS.storage.saveRecording(blob,{title:'Old take',createdAt:'now',aspect:'16:9'});
      return {fin,clean,old};}""", data)
    ok(all(ids.values()), "seeded finished take, clean copy and an old take " + json.dumps(ids))
    # stub only the matting model: hand back a ready matte so the structure can be checked
    def decline():
        if pg.locator(".mcard h3:has-text('Download about')").count(): pg.click(".mcard .btn:has-text('Cancel')"); pg.wait_for_timeout(300)
    stub = """()=>{const C=EdCutout; C.run=async(o)=>{C.put(o.assetId,{w:2,h:2,frames:[{t:0,a:new Uint8Array(4).fill(255)},{t:9,a:new Uint8Array(4).fill(255)}]});};}"""
    pg.goto("http://localhost:8765/editor-pro.html?rec=" + ids["fin"])
    pg.wait_for_selector("#studio:not([hidden])", timeout=20000); pg.evaluate(stub); pg.wait_for_timeout(1500); decline()
    if pg.locator(".modal").count():
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
    st = pg.evaluate("""()=>{const p=EdUI.S.p, cl=p.tracks.flatMap(t=>t.clips), room=cl.find(c=>c.room), per=cl.find(c=>c.person);
      return {n:cl.length, room:!!room, roomType:room&&room.type, person:!!per, cut:!!(per&&per.cutout&&per.cutout.on), env:GenesisSceneRecipe.currentEnvironment(p), cleanAsset:per&&per.assetId, tracks:p.tracks.map(t=>t.kind)};}""")
    ok(st["n"] == 2 and st["room"] and st["person"], "take opens as room + person " + json.dumps(st))
    ok(st["roomType"] == "image" and st["env"] == "newsroom", "room is the recorded environment")
    ok(st["cleanAsset"] == ids["clean"], "person clip uses the clean copy by id (no second copy)")
    ok("main" in st["tracks"] and "overlay" in st["tracks"], "room on main, person on overlay")
    # one copy: the clean asset exists once in the shared store
    cnt = pg.evaluate("""async (id)=>{const s=await VS.loadStore(); return (await s.listAssets()).filter(a=>a.id===id).length;}""", ids["clean"])
    ok(cnt == 1, "clean camera is stored once")
    # the Library hides the clean copy
    pg.goto("http://localhost:8765/library.html"); pg.wait_for_timeout(1200)
    names = pg.evaluate("()=>Array.from(document.querySelectorAll('.card, a.item, .grid > *')).map(e=>e.innerText).join('|')")
    ok("Clean camera" not in names, "Library does not list the clean copy as its own item")
    # change the room through the Room sheet
    pg.goto("http://localhost:8765/editor-pro.html?rec=" + ids["fin"])
    pg.wait_for_selector("#studio:not([hidden])", timeout=20000); pg.evaluate(stub); pg.wait_for_timeout(1500); decline()
    pg.wait_for_selector('#btnRoom:not([hidden])', state='attached', timeout=8000); pg.click('#btnRoom'); pg.wait_for_selector(".roomtile", timeout=8000)
    pg.click(".roomtile:has-text('City Penthouse')"); pg.wait_for_timeout(2000)
    env2 = pg.evaluate("()=>GenesisSceneRecipe.currentEnvironment(EdUI.S.p)")
    ok(env2 == "corporate-office", "Change room swaps the environment: " + str(env2))
    same = pg.evaluate("()=>{const per=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.person);return per.assetId}")
    ok(same == ids["clean"], "the person clip is untouched by the room change")
    pg.screenshot(path="/tmp/w4_room.png")
    pg.click("#btnUndo"); pg.wait_for_timeout(800)
    env3 = pg.evaluate("()=>GenesisSceneRecipe.currentEnvironment(EdUI.S.p)")
    ok(env3 == "newsroom", "Undo brings the old room back: " + str(env3))
    saved = pg.evaluate("""async ()=>{const s=await VS.loadStore(); await new Promise(r=>setTimeout(r,1500)); const p=await s.loadProject(EdUI.S.p.id); return {v:p.v, scenes:Object.keys(p.scenes||{})};}""")
    ok(saved["v"] == 3 and len(saved["scenes"]) >= 1, "project saves as v3 with its scene recipe " + json.dumps(saved))
    # an old take (no clean copy) still opens the normal way
    pg.goto("http://localhost:8765/editor-pro.html?rec=" + ids["old"])
    pg.wait_for_selector("#studio:not([hidden])", timeout=20000); pg.wait_for_selector(".clip.t-video", timeout=20000)
    ok(pg.evaluate("()=>!EdRoom.hasRoom()"), "old take without a clean copy opens as a single clip, no Room tool")
    b.close()
print("\n".join(errs) if errs else "ALL PASS")
sys.exit(1 if errs else 0)
