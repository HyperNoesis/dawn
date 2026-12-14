"""Step 2.4 in the real editor (headless Chromium, phone size): ratios, custom size, gradient background, align to canvas, grid overlay, preview zoom. Serve genesis/ on :8765."""
import sys
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("()=>{EdUI.S.tool='canvas';EdUI.renderSheet()}"); pg.wait_for_selector("[data-act='custom-size']")
    txt = pg.inner_text("#sheetBody"); check("2:1 and 5.8-inch ratios listed", "2:1" in txt and "9:19.5" in txt)
    pg.click("text=9:19.5"); pg.wait_for_timeout(400)
    r = pg.evaluate("()=>({w:EdUI.S.eng.w,h:EdUI.S.eng.h,ratio:EdUI.S.p.ratio})"); check("canvas follows 9:19.5", abs(r["h"] / r["w"] - 19.5 / 9) < 0.02, r)
    pg.fill("[aria-label='Custom width']", "1080"); pg.fill("[aria-label='Custom height']", "1350"); pg.click("[data-act='custom-size']"); pg.wait_for_timeout(400)
    r = pg.evaluate("()=>({w:EdUI.S.eng.w,h:EdUI.S.eng.h,ratio:EdUI.S.p.ratio})"); check("custom size 1080x1350 sets a 4:5 canvas", r["ratio"] == "c:1080x1350" and abs(r["h"] / r["w"] - 1.25) < 0.02, r)
    pg.evaluate("()=>EdUI.S.hist.undo&&0"); 
    pg.click("text=Gradient"); pg.wait_for_timeout(300)
    pg.evaluate("()=>{EdUI.S.p.bg.color='#ff0000';EdUI.S.p.bg.color2='#0000ff';EdUI.S.p.bg.angle=180;EdUI.S.eng.refresh()}"); pg.wait_for_timeout(400)
    px = pg.evaluate("()=>{const e=EdUI.S.eng,x=e.cv.getContext('2d'),a=x.getImageData(e.w/2,4,1,1).data,b=x.getImageData(e.w/2,e.h-5,1,1).data;return [Array.from(a),Array.from(b)]}")
    check("gradient runs from the start colour at the top to the end colour at the bottom", px[0][0] > 200 and px[0][2] < 60 and px[1][2] > 200 and px[1][0] < 60, px)
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.eng.t=0.5;EdUI.openTool('sticker')}"); pg.wait_for_selector("[data-shape='rectangle']"); pg.click("[data-shape='rectangle']"); pg.wait_for_timeout(500)
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.shape);EdUI.M.setProp(c,'x',0.2,0);EdUI.M.setProp(c,'y',0.2,0);EdUI.S.eng.t=c.start+0.2;EdUI.S.eng.refresh();EdUI.selectClip(c.id);EdUI.openTool('transform')}")
    pg.wait_for_selector("[data-align='l']"); pg.wait_for_timeout(300)
    pg.click("[data-align='ch']"); pg.click("[data-align='cv']"); pg.wait_for_timeout(400)
    r = pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.shape);return {x:c.tf.x,y:c.tf.y}}"); check("Centre and Middle put the clip in the middle", abs(r["x"]) < 0.02 and abs(r["y"]) < 0.02, r)
    pg.click("[data-align='l']"); pg.wait_for_timeout(400)
    r = pg.evaluate("()=>{const e=EdUI.S.eng,c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.shape),b=e.boxes[c.id];return {left:b.cx-b.w/2}}"); check("Left puts the clip's left edge on the canvas edge", abs(r["left"]) < 3, r)
    pg.evaluate("()=>{EdUI.S.tool=null;EdUI.renderSheet&&0}")
    pg.click("[data-act='view']"); pg.click("[data-grid='thirds']"); pg.wait_for_timeout(200)
    check("thirds overlay draws 4 lines", pg.evaluate("()=>document.querySelectorAll('.grid-guides line').length") == 4)
    pg.click("[data-grid='off']"); check("overlay off removes lines", pg.evaluate("()=>document.querySelectorAll('.grid-guides line').length") == 0)
    pg.fill("[aria-label='Preview zoom']", "300"); pg.dispatch_event("[aria-label='Preview zoom']", "input"); pg.wait_for_timeout(200)
    check("zoom scales the preview", "scale(3)" in pg.evaluate("()=>document.querySelector('#cvWrap').style.transform"))
    n = pg.evaluate("()=>EdUI.S.eng.w"); pg.evaluate("()=>EdUI.S.eng.refresh()")
    check("zoom does not change the rendered picture size", pg.evaluate("()=>EdUI.S.eng.w") == n)
    pg.click(".modal .btn.key"); check("zoom pill shows 300%", pg.inner_text(".zoom-pill") == "300%"); pg.click(".zoom-pill")
    check("reset returns to 100%", pg.evaluate("()=>document.querySelector('#cvWrap').style.transform") == "")
    check("no page errors", not errs, errs)
    b.close()
print(len(fails), "failed"); sys.exit(1 if fails else 0)
