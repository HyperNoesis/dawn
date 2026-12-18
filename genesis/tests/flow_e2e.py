"""Show setup -> Record -> Editor at phone width with Chromium's fake camera. Serve genesis/ on :8765. Screenshots go to $SHOTS."""
import os, sys
from playwright.sync_api import sync_playwright
B = "http://localhost:8765/"; S = os.environ.get("SHOTS", "/tmp/flow-shots"); os.makedirs(S, exist_ok=True)
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m, flush=True)
    if not c: errs.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, permissions=["camera", "microphone"])
    ctx.add_init_script("try{localStorage.setItem('vs_guest','1')}catch(e){}")
    pg = ctx.new_page(); pageerr = []
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: pageerr.append(str(e)))
    shot = lambda n: pg.screenshot(path=f"{S}/{n}.png")
    pg.goto(B + "studio.html?guest=1&dev=1"); pg.wait_for_selector("#flowStart", state="attached"); pg.wait_for_timeout(2500)
    ok(pg.locator(".at-show").is_visible(), "Studio offers Set up a show")
    shot("1-studio")
    pg.click(".at-show"); pg.wait_for_selector(".flow-sheet")
    pg.click("[data-show=church]"); pg.fill("#flowName", "Usen Daniel"); pg.fill("#flowRole", "Founder"); pg.check("#flowKeep")
    shot("2-setup")
    pg.click("#flowGo")
    try:
        pg.locator(".gs-acts button", has_text="Download").click(timeout=8000)     # first-run cutout model consent sheet
    except Exception: pass
    try:
        pg.wait_for_function("()=>{const r=document.getElementById('recordBtn');return r&&!r.disabled&&!r.classList.contains('disabled')}", timeout=90000); ok(True, "camera starts from the setup sheet")
    except Exception as e:
        shot("x-camera"); ok(False, "camera did not become ready: " + pg.inner_text("#transportStatus"))
    pg.wait_for_timeout(3000); shot("3-ready")
    pg.click("#recordBtn"); pg.wait_for_timeout(9000); shot("4-recording")
    pg.click("#recordBtn"); pg.wait_for_selector(".ux-done", timeout=60000); pg.wait_for_timeout(3000); shot("5-take-saved")
    ok(pg.evaluate("()=>getComputedStyle(document.querySelector('.ux-done [data-a=del]'),'::after').content") == "none", "Delete button carries no stray label")
    meta = pg.evaluate("async()=>{const l=await VS.storage.listRecordings();const t=l.find(r=>!(r.meta&&r.meta.cleanOf));return {id:t.id,cues:t.meta.cues,clean:!!t.meta.cleanId}}")
    print("take", meta)
    ok(meta["clean"], "clean camera copy kept")
    ok(bool(meta["cues"]) and meta["cues"][0]["type"] == "lt" and "Usen Daniel" in meta["cues"][0]["str"], "name title was saved with the take")
    pg.click(".ux-done [data-a=use]"); pg.click(".ux-done a[data-a=edit]")   # real taps: fail if a drawer covers the card
    pg.wait_for_selector("#studio:not([hidden]) .clip.t-text", timeout=90000); pg.wait_for_timeout(3000)
    ok(True, "the Editor opens the take with the name title as an editable text clip"); shot("6-editor")
    ok(not pageerr, "no page errors " + str(pageerr[:4]))
    b.close()
sys.exit(1 if errs else 0)
