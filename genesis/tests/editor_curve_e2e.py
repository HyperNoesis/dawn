"""Curve editor: opens on a keyframe, dragging a handle stores a custom bezier easing that the engine uses."""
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
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(["/tmp/media/a.webm"]); pg.wait_for_selector(".clip.t-video",timeout=20000); pg.wait_for_timeout(500)
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips)[0];EdUI.S.sel=c.id;EdUI.M.upsertKf(c,'x',0,0);EdUI.M.upsertKf(c,'x',2,1);EdUI.S.eng.pause();EdUI.S.eng.t=c.start;EdUI.renderTools&&EdUI.renderTools();EdUI.openTool('transform')}")
    pg.wait_for_selector("svg[aria-label='Easing curve editor']",timeout=5000); ok(True,"curve editor shown for a keyframe")
    box=pg.eval_on_selector("svg[aria-label='Easing curve editor']","e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width]}")
    k=box[2]/200; h=pg.query_selector_all("svg[aria-label='Easing curve editor'] circle")[0]
    h.scroll_into_view_if_needed(); box=pg.eval_on_selector("svg[aria-label='Easing curve editor']","e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width]}"); cb=h.bounding_box(); sx=cb["x"]+cb["width"]/2; sy=cb["y"]+cb["height"]/2
    pg.mouse.move(sx,sy); pg.mouse.down(); pg.mouse.move(box[0]+(20+0.9*160)*k,box[1]+(200-20-0.1*160)*k,steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    e=pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips)[0];return c.kf.x[0].e}")
    ok(isinstance(e,str) and e.startswith("bz:"),"dragging stores a custom curve: "+str(e))
    v=pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips)[0];return EdUI.M.propAt(c,'x',0.5)}"); ok(v<0.2,"strong ease-in: value at a quarter of the segment is low ("+str(round(v,3))+")")
    b.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
