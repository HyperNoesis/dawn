"""Step 2.16 F532: choose a subject seed, smooth an auto-reframe path and keep editable keyframes."""
import sys
from playwright.sync_api import sync_playwright

fails=[]
def check(name,ok,info=""):
    print(("PASS " if ok else "FAIL ")+name,info)
    if not ok:fails.append(name)

with sync_playwright() as p:
    browser=p.chromium.launch(args=["--no-sandbox"])
    page=browser.new_context(service_workers="block",viewport={"width":390,"height":844}).new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto("http://localhost:8765/editor-pro.html")
    page.wait_for_selector(".pcard.new")
    page.click(".pcard.new")
    page.click(".mcard .btn.key:has-text('Create')")
    page.wait_for_selector("#studio:not([hidden])")
    page.click(".seg button:has-text('This device')")
    with page.expect_file_chooser() as fc:
        page.click("text=Choose photos, videos or audio")
    fc.value.set_files(["/tmp/media/sil.webm"])
    page.wait_for_selector(".clip.t-video",timeout=20000)
    page.click(".clip.t-video")
    page.click(".tool:has-text('Auto-reframe')")
    page.wait_for_selector("[data-subject='right']")
    page.click("[data-subject='right']")
    page.locator("[data-act='reframe-smoothing']").evaluate(
        "(el) => { el.value='0.75'; el.dispatchEvent(new Event('input',{bubbles:true})); }")
    page.click("[data-act='reframe-apply']")
    page.wait_for_function("""() => {
      const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.type==='video');
      return c && c.fit==='fill' && c.kf && c.kf.x && c.kf.x.length>=4 && c.kf.y && c.kf.y.length>=4;
    }""",timeout=20000)
    info=page.evaluate("""() => {
      const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.type==='video');
      return {fit:c.fit,x:c.kf.x.length,y:c.kf.y.length,
        first:c.kf.x[0].t,last:c.kf.x[c.kf.x.length-1].t,
        selected:c.reframeSubject||null};
    }""")
    check("reframe writes x/y keyframes over the clip",info["fit"]=="fill" and info["x"]>=4 and info["y"]>=4,info)
    check("keyframes cover the clip duration",info["first"]==0 and info["last"]>0,info)
    page.click("#btnUndo")
    page.wait_for_timeout(150)
    undone=page.evaluate("""() => {
      const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.type==='video');
      return c.fit!=='fill' || !(c.kf.x&&c.kf.x.length);
    }""")
    check("one undo restores the pre-reframe transform",undone)
    check("no browser exceptions",not errors,errors)
    browser.close()
print("FAILED:",fails)
sys.exit(1 if fails else 0)
