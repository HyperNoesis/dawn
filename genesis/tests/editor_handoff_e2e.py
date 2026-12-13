"""Phase C: Library -> Editor hand-off (?rec=), library search/favourites, Backgrounds tab, frame -> Studio background."""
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
    rid = pg.evaluate("""async (d)=>{const bin=atob(d),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const blob=new Blob([u],{type:'video/webm'});
      localStorage.setItem('vs_custom_environments',JSON.stringify([{id:'custom-1',name:'Loft wall',dataUrl:document.createElement('canvas').toDataURL()}]));
      return await VS.storage.saveRecording(blob,{title:'Intro take',createdAt:'now',aspect:'16:9',tags:['intro'],fav:true});}""", data)
    ok(bool(rid), "seeded recording " + str(rid))
    # 1. deep link opens a project with the clip
    pg.goto("http://localhost:8765/editor-pro.html?rec=" + rid)
    pg.wait_for_selector("#studio:not([hidden])", timeout=15000); pg.wait_for_selector(".clip.t-video", timeout=20000)
    st = pg.evaluate("()=>({name:EdUI.S.p.name,ratio:EdUI.S.p.ratio,clips:EdUI.S.p.tracks.flatMap(t=>t.clips).length})")
    ok(st["name"] == "Intro take" and st["ratio"] == "16:9" and st["clips"] == 1, "?rec opens project with aspect + clip " + json.dumps(st))
    ok("rec=" not in pg.url, "query string cleaned from URL")
    # 2. bad id fails gracefully
    pg.goto("http://localhost:8765/editor-pro.html?rec=nope"); pg.wait_for_selector(".pcard.new"); pg.wait_for_timeout(600)
    ok(pg.is_hidden("#studio"), "unknown recording id stays on home")
    # 3. library tab: search + favourites; backgrounds tab
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.wait_for_selector(".tile.m"); n = pg.eval_on_selector_all(".tile.m", "e=>e.length"); ok(n == 1, "library lists recording")
    pg.fill(".lsearch input", "intro"); pg.wait_for_timeout(100); ok(pg.eval_on_selector_all(".tile.m", "e=>e.length") == 1, "search by tag matches")
    pg.fill(".lsearch input", "zzz"); pg.wait_for_timeout(100); ok(pg.eval_on_selector_all(".tile.m", "e=>e.length") == 0, "search miss shows empty")
    pg.fill(".lsearch input", ""); pg.click(".lsearch .chip"); pg.wait_for_timeout(100); ok(pg.eval_on_selector_all(".tile.m", "e=>e.length") == 1, "favourites filter keeps the favourite")
    pg.click(".seg button:has-text('Backgrounds')"); pg.wait_for_selector(".tile.m"); ok("Loft wall" in pg.inner_text(".tile.m"), "Studio background listed")
    pg.screenshot(path="/tmp/c_media.png")
    # 4. frame -> Studio background
    pg.click(".seg button:has-text('Library')"); pg.click(".tile.m >> nth=0"); pg.click(".addbar .btn.key"); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(800)
    pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).length")
    pg.route("**/studio.html**", lambda r: r.fulfill(content_type="text/html", body="<html><body>studio stub</body></html>"))
    pg.click("#btnExport"); pg.wait_for_selector(".mcard .chip:has-text('540p')"); pg.click(".mcard .chip:has-text('540p')"); pg.click(".mcard .btn.key:has-text('Export')")
    pg.wait_for_selector(".rvid", timeout=60000)
    pg.click("button:has-text('Save to Genesis library')"); pg.wait_for_selector("button:has-text('Open in library')", timeout=5000); ok(True, "export result saves to library, button becomes Open in library")
    ok(pg.evaluate("async()=>{const l=await VS.storage.listRecordings();return l.some(r=>r.meta.source==='editor'&&r.meta.aspect)}"), "saved recording tagged source=editor with aspect")
    with pg.expect_navigation(timeout=5000): pg.click("button:has-text('Use a frame in Studio')")
    ok("studio.html?env=custom-" in pg.url, "navigates to Studio with env param: " + pg.url)
    n2 = pg.evaluate("()=>JSON.parse(localStorage.getItem('vs_custom_environments')).length"); ok(n2 == 2, "frame stored as custom environment (" + str(n2) + ")")
    b.close()
print("ERRORS:", errs if errs else "none"); sys.exit(1 if errs else 0)
