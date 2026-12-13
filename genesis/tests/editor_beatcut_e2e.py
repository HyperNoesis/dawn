"""Cut to beat: a click track cuts the picture on its beats."""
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
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1');localStorage.setItem('ed_tour_done','1')"); pg.reload(); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    def add(f):
        pg.evaluate("()=>EdUI.openTool('media')"); pg.click(".seg button:has-text('This device')")
        with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
        fc.value.set_files([f]); pg.wait_for_timeout(1500)
    add("/tmp/media/sil.webm")
    pg.evaluate("()=>{EdUI.S.eng.t=0}"); add("/tmp/media/beat.ogg"); pg.wait_for_selector(".clip.t-audio",timeout=20000)
    n0=pg.evaluate("()=>EdUI.M.mainTrack(EdUI.S.p).clips.length")
    pg.click(".clip.t-audio"); pg.wait_for_selector(".tool:has-text('Cut to beat')"); pg.click(".tool:has-text('Cut to beat')"); pg.wait_for_timeout(3000)
    n1=pg.evaluate("()=>EdUI.M.mainTrack(EdUI.S.p).clips.length"); ok(n1>=n0+3,"picture cut on beats (%d -> %d clips)"%(n0,n1))
    ok(pg.evaluate("()=>EdUI.S.p.markers.length")>=3,"markers dropped on the cuts")
    b.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
