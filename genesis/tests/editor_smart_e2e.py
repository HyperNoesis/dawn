"""Smart edits: cut silences shortens the clip, auto-reframe follows the action."""
import sys
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox"]); pg=b.new_context(service_workers="block", viewport={"width":390,"height":844}).new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE "+m.text) if m.type=="error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload(); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(["/tmp/media/sil.webm"]); pg.wait_for_selector(".clip.t-video",timeout=20000); pg.wait_for_timeout(600)
    pg.click(".clip.t-video"); pg.wait_for_selector(".tool:has-text('Auto-reframe')")
    pg.click(".tool:has-text('Auto-reframe')"); pg.wait_for_timeout(4000)
    t=pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips)[0];return [c.fit,c.tf.x]}"); ok(t[0]=="fill" and t[1]<-0.1,"reframe shifts toward the right-side action: "+str(t))
    d0=pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)")
    pg.click(".clip.t-video"); pg.wait_for_selector(".tool:has-text('Cut silences')"); pg.click(".tool:has-text('Cut silences')"); pg.click(".mcard .btn.key"); pg.wait_for_timeout(4000)
    d1=pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)"); ok(d0-d1>1.5,"silence removed (%.1fs -> %.1fs)"%(d0,d1))
    b.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
