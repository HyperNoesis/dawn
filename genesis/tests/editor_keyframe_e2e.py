"""Keyframe easing UI + timeline keyframe markers."""
import sys
from playwright.sync_api import sync_playwright
errs = []; fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
CL = "()=>EdUI.S.p.tracks.find(t=>t.kind==='main').clips[0]"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/a.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(1200)
    pg.evaluate("()=>{const S=EdUI.S;S.sel=S.p.tracks.find(t=>t.kind==='main').clips[0].id;EdUI.openTool('transform')}"); pg.wait_for_selector(".kfbtn")
    check("no easing chips without a keyframe", pg.query_selector("text=Easing into next keyframe") is None)
    pg.evaluate("()=>{EdUI.S.eng.t=0;}"); pg.click(".kfbtn"); pg.wait_for_selector("text=Easing into next keyframe")
    pg.evaluate("()=>{EdUI.S.eng.t=2;}"); pg.click(".kfbtn"); pg.wait_for_timeout(300)
    check("keyframe markers shown on selected clip", pg.eval_on_selector_all(".clip .kfm", "e=>e.length") == 2)
    pg.evaluate("()=>{EdUI.S.eng.t=0}"); pg.evaluate("()=>{EdUI.S.refresh&&EdUI.S.refresh()}")
    pg.click(".chip:has-text('Linear')"); pg.wait_for_timeout(300)
    check("linear easing stored on first keyframe", pg.evaluate("()=>EdUI.S.p.tracks.find(t=>t.kind==='main').clips[0].kf.s[0].e") == "linear")
    pg.click(".chip:has-text('Bounce')"); pg.click(".chip:has-text('Use for all')"); pg.wait_for_timeout(300)
    check("use for all applies to every keyframe", pg.evaluate("()=>Object.values(EdUI.S.p.tracks.find(t=>t.kind==='main').clips[0].kf).every(a=>a.every(k=>k.e==='bounce'))"))
    pg.evaluate("()=>{EdUI.S.tool=null;EdUI.renderSheet()}"); pg.evaluate("()=>{EdUI.S.eng.t=0}")
    km = pg.eval_on_selector(".clip .kfm >> nth=1", "e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}")
    pg.mouse.click(km[0], km[1]); pg.wait_for_timeout(500)
    t = pg.evaluate("()=>EdUI.S.eng.t"); check("tapping a marker moves the playhead to it", abs(t - 2) < 0.15, t)
    b.close()
check("zero console errors", not errs, errs)
sys.exit(1 if fails else 0)
