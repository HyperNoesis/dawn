"""Batch 3 in the real editor (headless Chromium, phone size): scopes, auto colour, reset, compare, loop, late-frame pill, project info, View/Export overlap. Serve genesis/ on :8765."""
import os, sys, tempfile
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
def make_png(path):
    from PIL import Image
    im = Image.new("RGB", (360, 640))
    for y in range(640):
        for x in range(360):
            v = 30 + (x * 60) // 360  # dark and flat on purpose
            im.putpixel((x, y), (v, v + 6, v + 14))
    im.save(path)
png = os.path.join(tempfile.mkdtemp(), "dull.png"); make_png(png)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#stage")
    pg.wait_for_timeout(600)
    # View button must not sit on top of Export
    r = pg.evaluate("()=>{const a=document.querySelector('.view-btn').getBoundingClientRect(),b=document.getElementById('btnExport').getBoundingClientRect();return {va:[a.left,a.top,a.right,a.bottom],ex:[b.left,b.top,b.right,b.bottom]}}")
    ov = not (r["va"][2] < r["ex"][0] or r["va"][0] > r["ex"][2] or r["va"][3] < r["ex"][1] or r["va"][1] > r["ex"][3]); check("View button no longer overlaps Export", not ov, r)
    # import the dull picture as a clip
    pg.evaluate("()=>{EdUI.S.tool='media';EdUI.S.mediaTab='dev';EdUI.renderSheet()}"); pg.wait_for_timeout(300)
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(png); pg.wait_for_timeout(2500)
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.type==='image'||x.type==='video');EdUI.S.sel=c.id;EdUI.S.eng.t=0.2;EdUI.S.tool='adjust';EdUI.renderSheet()}")
    pg.wait_for_selector("canvas.scope"); pg.wait_for_timeout(700)
    def lit(): return pg.evaluate("()=>{const c=document.querySelector('canvas.scope'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]>90)n++;return n}")
    check("histogram draws something", lit() > 200, lit())
    for k in ("wave", "vec"):
        pg.click(f".scope-tabs [data-kind='{k}']"); pg.wait_for_timeout(700); check(f"{k} scope draws something", lit() > 50, lit())
    # auto colour lifts a dull picture
    m0 = pg.evaluate("()=>{const e=EdUI.S.eng,x=e.cv.getContext('2d'),d=x.getImageData(0,0,e.w,e.h).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i+1];return s/(d.length/4)}")
    pg.click("[data-act='auto-colour']"); pg.wait_for_timeout(700)
    adj = pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel);return c.adj}"); check("auto colour wrote adjustments", adj and (adj.get("br") or adj.get("co")), adj)
    m1 = pg.evaluate("()=>{const e=EdUI.S.eng,x=e.cv.getContext('2d'),d=x.getImageData(0,0,e.w,e.h).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i+1];return s/(d.length/4)}"); check("auto colour made the picture brighter", m1 > m0 + 5, [m0, m1])
    # compare: hold shows original, release restores
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel);window.__adj=JSON.stringify(c.adj)}")
    box = pg.locator("[data-act='compare']").bounding_box(); pg.mouse.move(box["x"] + 10, box["y"] + 10); pg.mouse.down(); pg.wait_for_timeout(500)
    held = pg.evaluate("()=>{const e=EdUI.S.eng,x=e.cv.getContext('2d'),d=x.getImageData(0,0,e.w,e.h).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i+1];const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel);return {m:s/(d.length/4),adj:Object.keys(c.adj).length}}")
    check("holding Original shows the unadjusted picture", abs(held["m"] - m0) < abs(held["m"] - m1) and held["adj"] == 0, [held, m0, m1])
    pg.mouse.up(); pg.wait_for_timeout(500)
    back = pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel);return JSON.stringify(c.adj)===window.__adj}"); check("releasing restores the adjustments exactly", back)
    # reset
    pg.click("[data-act='reset-adjust']"); pg.wait_for_timeout(400)
    n = pg.evaluate("()=>Object.keys(EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel).adj).length"); check("Reset adjustments clears them", n == 0, n)
    # loop + late pill present
    pg.click("[data-act='loop']"); check("loop toggles on", pg.get_attribute("[data-act='loop']", "aria-pressed") == "true")
    check("late-frame pill exists in the transport", pg.locator(".late-pill").count() == 1)
    # project info
    pg.evaluate("()=>{EdUI.S.tool='canvas';EdUI.renderSheet()}"); pg.wait_for_selector("[data-act='project-info']"); t = pg.inner_text("[data-act='project-info']")
    check("project info lists length, canvas and clips", "Length" in t and "Canvas" in t and "Clips" in t, t)
    check("no page errors", not errs, errs)
    pg.screenshot(path="/tmp/shots/s23-info.png"); b.close()
sys.exit(1 if fails else 0)
