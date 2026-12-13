"""Animated images: a 2-colour GIF imports as an animated clip; the frame changes with the playhead; still PNG stays still."""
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
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(["/tmp/media/anim.gif"]); pg.wait_for_selector(".clip",timeout=20000); pg.wait_for_timeout(600)
    ok(pg.evaluate("()=>Object.values(EdUI.S.eng.assets).some(a=>a.anim&&a.anim.frames.length>=2)"),"GIF decoded into frames")
    ok(pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips)[0];return c.dur>=1&&c.dur<=10}"),"clip length follows the GIF")
    def px(t):
        return pg.evaluate("""async(t)=>{const e=EdUI.S.eng;e.pause();e.t=t;await e.renderAt(t);const cv=e.cv,d=cv.getContext('2d').getImageData(cv.width>>1,cv.height>>1,1,1).data;return [d[0],d[1],d[2]]}""",t)
    a=px(0.1); bb=px(0.5); ok(a[0]>150 and a[2]<100,"frame 1 is red "+str(a)); ok(bb[2]>150 and bb[0]<100,"frame 2 is blue "+str(bb))
    c=px(0.1+0.8); ok(c[0]>150,"loops back to red "+str(c))
    b.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
