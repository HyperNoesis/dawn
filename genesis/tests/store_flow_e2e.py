"""W1 + W2: a Studio take lives once in the Genesis store; Library, After record and the Editor use it by id.
Needs `python3 -m http.server 8765` in genesis/ and /tmp/media/a.webm (tools/make-test-media.sh)."""
import base64, sys, tempfile
from playwright.sync_api import sync_playwright
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append(m)
B = "http://localhost:8765/"
clip = base64.b64encode(open("/tmp/media/a.webm", "rb").read()).decode()
ASSETS = "async()=>{const s=await VS.loadStore();return (await s.listAssets()).map(a=>({id:a.id,source:a.source,size:a.size}))}"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]); ctx = b.new_context(viewport={"width": 390, "height": 844}); pg = ctx.new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.goto(B + "library.html"); pg.wait_for_selector("#empty:not([hidden])")
    # an old-style take in the legacy database must show up (migration), and the original stays
    pg.evaluate("""(b64)=>new Promise(res=>{const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const r=indexedDB.open('virtual-studio',3);r.onupgradeneeded=()=>{['recordings','drafts'].forEach(n=>r.result.createObjectStore(n,{keyPath:'id'}));r.result.createObjectStore('draft_chunks',{keyPath:'k'})};r.onsuccess=()=>{const t=r.result.transaction('recordings','readwrite');t.objectStore('recordings').put({id:'rec_old',blob:new Blob([bytes],{type:'video/webm'}),meta:{environment:'Old room'},createdAt:1000});t.oncomplete=()=>{r.result.close();res()}}})""", clip)
    pg.reload(); pg.wait_for_selector(".card .kind.take"); ok(True, "old take appears in the Library")
    # a new take saved the way Studio saves it
    nid = pg.evaluate("(b64)=>VS.storage.saveRecording(new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'video/webm'}),{aspect:'16:9',environment:'newsroom'})", clip)
    pg.reload(); pg.wait_for_function("()=>document.querySelectorAll('.card .kind.take').length==2"); ok(True, "new take listed")
    pg.screenshot(path=tempfile.gettempdir() + "/genesis-store-flow-library.png")
    pg.goto(B + "take.html?id=" + nid); pg.wait_for_selector("#actions:not([hidden])")
    ok(pg.get_attribute("#edit", "href").endswith("rec=" + nid), "after-record Edit points at the take")
    pg.click("#edit"); pg.wait_for_selector("#studio:not([hidden]) .clip.t-video", timeout=30000)
    a = pg.evaluate(ASSETS); ids = sorted(x["id"] for x in a)
    ok(ids == sorted(["rec_old", nid]), "Editor made no second copy " + str(ids))
    ok(pg.evaluate("(id)=>Object.keys(EdUI.S.p.assets)[0]===id", nid), "project references the take by id")
    pid = pg.evaluate("()=>EdUI.S.p.id"); pg.wait_for_timeout(1500)
    pg.goto(B + "library.html"); pg.wait_for_selector(".card .kind.project"); ok(True, "project listed")
    pg.goto(B + "editor-pro.html?project=" + pid); pg.wait_for_selector("#studio:not([hidden]) .clip.t-video", timeout=30000); ok(True, "project opens by id")
    # deleting a take that a project uses hides it but keeps the file
    pg.goto(B + "library.html"); pg.wait_for_selector(".card")
    pg.evaluate("(id)=>VS.storage.deleteRecording(id)", nid)
    a = pg.evaluate(ASSETS); ok(any(x["id"] == nid for x in a), "file used by a project is kept")
    ok(nid not in pg.evaluate("async()=>(await VS.storage.listRecordings()).map(r=>r.id)"), "but it leaves the Library")
    # undo restores, delete commits
    pg.reload(); pg.wait_for_selector(".card .kind.take")
    pg.click(".card:has(.kind.take) [data-a=del]"); pg.click("#undo"); pg.wait_for_timeout(300)
    ok(pg.locator(".card .kind.take").count() == 1, "undo brings the take back")
    # backup and restore of a project
    with pg.expect_download() as dl: pg.click(".card:has(.kind.project) [data-a=backup]")
    path = dl.value.path(); pg.set_input_files("#rfile", files=[{"name": "x.genp", "mimeType": "application/octet-stream", "buffer": open(path, "rb").read()}])
    pg.wait_for_function("()=>document.querySelectorAll('.card .kind.project').length==2"); ok(True, "backup restores as a second project")
    ok(pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth"), "no sideways scroll at 390")
    ok(pg.evaluate("()=>new Promise(r=>{const q=indexedDB.open('virtual-studio');q.onsuccess=()=>{const c=q.result.transaction('recordings').objectStore('recordings').count();c.onsuccess=()=>r(c.result)}})") == 1, "legacy original kept")
    b.close()
print("ERRORS:", errs if errs else "none"); sys.exit(1 if errs else 0)
