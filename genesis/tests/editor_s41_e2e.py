"""Step 2.20 in the page: language, low data, saver, heat, diagnostics report. Serve genesis/ on :8765."""
from playwright.sync_api import sync_playwright
import tempfile
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
with sync_playwright() as p:
    br=p.chromium.launch(args=["--no-sandbox"]); ctx=br.new_context(service_workers="block", viewport={"width":390,"height":844}, has_touch=True, accept_downloads=True); pg=ctx.new_page(); pg.set_default_timeout(60000)
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload()
    pg.wait_for_selector(".pcard.new"); ev=pg.evaluate
    ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    pg.click("#btnHelp"); pg.wait_for_selector("[data-ctl='s41']")
    with pg.expect_download() as d: pg.click("[data-act='report-save']")
    t=open(d.value.path()).read()
    ok(t.startswith("Genesis Editor report") and "Encoders: " in t and "Project: none open" in t,"report has device facts")
    pg.click("[data-set='genesis.lowdata'] [data-v='on']")
    ok(ev("EdNet.low()"),"low data turns on")
    ev("()=>{window.__r=EdNet.gate('The caption model','about 40 MB').then(()=>'ran',e=>e.message)}")
    pg.wait_for_selector("text=Low data is on"); pg.locator(".modal").last.locator("button:has-text('Cancel')").click()
    ok(ev("window.__r")=="Not downloaded. Low data is on.","refusing stops the download")
    ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    pg.click("#btnHelp"); pg.click("[data-set='genesis.lang'] [data-v='fr']"); pg.wait_for_selector(".pcard.new")
    pg.wait_for_timeout(1500); ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    ok("Nouveau projet" in pg.inner_text("#home"),"home is in French")
    pg.click(".pcard.new"); ok("Annuler" in pg.inner_text(".mcard"),"dialog is in French")
    pg.fill(".mcard input.txt","Text"); pg.click(".mcard .btn.key"); pg.wait_for_selector("#studio:not([hidden])"); pg.wait_for_timeout(800)
    tools=pg.inner_text("#tools"); ok("Sous-titres" in tools and "Format" in tools,"toolbar is in French")
    ok(pg.inner_text("#pname")=="Text","a project named like a label is not translated")
    pg.screenshot(path=tempfile.gettempdir() + "/genesis-s41-fr.png")
    ok(ev("()=>{Ed121UI.setHot(true);const a=[EdUI.S.eng.long,EdUI.S.eng.maxFps];Ed121UI.setHot(false);return a[0]===640&&a[1]===24&&EdUI.S.eng.long===1280}"),"a hot device lowers the preview, then restores it")
    br.close()
print("ERRORS",errs) if errs else print("all passed")
