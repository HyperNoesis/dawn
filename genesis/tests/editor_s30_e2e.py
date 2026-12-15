"""Batch 4 in the real editor (headless Chromium, phone size): Pro tools Dehaze and Clarity (preview, Pro flag, badge), zebra, exposure check, markers, save frame. Serve genesis/ on :8765."""
import os, sys, tempfile
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
from PIL import Image
png = os.path.join(tempfile.mkdtemp(), "t.png"); im = Image.new("RGB", (360, 640))
for y in range(640):
    for x in range(360):
        v = 120 + (30 if (x // 20 + y // 20) % 2 else -30); im.putpixel((x, y), (v, v + 5, v - 5))
for y in range(0, 120):
    for x in range(0, 120): im.putpixel((x, y), (255, 255, 255))  # a blown corner
im.save(png)
MEAN = "()=>{const e=EdUI.S.eng,x=e.cv.getContext('2d'),d=x.getImageData(0,Math.floor(e.h*0.5),e.w,Math.floor(e.h*0.5)).data;let s=0,q=0,n=d.length/4;for(let i=0;i<d.length;i+=4){s+=d[i+1]}const m=s/n;for(let i=0;i<d.length;i+=4){q+=(d[i+1]-m)**2}return {m:m,sd:Math.sqrt(q/n)}}"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}, accept_downloads=True).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#stage"); pg.wait_for_timeout(500)
    pg.evaluate("()=>{EdUI.S.tool='media';EdUI.S.mediaTab='dev';EdUI.renderSheet()}"); pg.wait_for_timeout(300)
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(png); pg.wait_for_timeout(2500)
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.type==='image'||x.type==='video');EdUI.S.sel=c.id;EdUI.S.eng.t=0.2;EdUI.S.tool='adjust';EdUI.renderSheet()}")
    pg.wait_for_selector("[data-act='zebra']"); pg.wait_for_timeout(600)
    check("Dehaze and Clarity sliders exist with Pro tags", pg.locator("#sheetBody .pro-badge").count() >= 2, pg.locator("#sheetBody .pro-badge").count())
    stat = pg.inner_text("[data-act='clip-stats']"); check("exposure check reports clipping", "highlights" in stat and "shadows" in stat, stat)
    base = pg.evaluate(MEAN)
    # Dehaze changes the picture and flags the clip Pro
    pg.evaluate("()=>{EdUI.edit(()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel);c.adj.dh=80})}"); pg.wait_for_timeout(600)
    d = pg.evaluate(MEAN); check("Dehaze adds contrast and trims light", d["sd"] > base["sd"] + 4 and d["m"] < base["m"], [base, d])
    flag = pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel);return {pro:c.pro,name:c.proName}}"); check("a clip using Dehaze is flagged Pro", flag["pro"] is True and flag["name"] == "Dehaze", flag)
    pg.wait_for_timeout(300); cnt = pg.evaluate("()=>window.GenesisPro?window.GenesisPro.count(EdUI.S.p):-1"); check("toolbar Pro count sees it", cnt == 1, cnt)
    # Clarity changes local contrast
    pg.evaluate("()=>{EdUI.edit(()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel);c.adj.dh=0;c.adj.cl=100})}"); pg.wait_for_timeout(700)
    c1 = pg.evaluate(MEAN); check("Clarity changes the picture", abs(c1["sd"] - base["sd"]) > 1.5, [base, c1])
    pg.evaluate("()=>{EdUI.edit(()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel);c.adj.cl=0})}"); pg.wait_for_timeout(500)
    flag = pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===EdUI.S.sel);return !!c.pro}"); check("Pro flag clears when both tools are zero", flag is False)
    # zebra
    pg.click("[data-act='zebra']"); pg.wait_for_timeout(900)
    z = pg.evaluate("()=>{const c=document.querySelector('canvas.zebra');if(!c||c.hidden)return -1;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return n}"); check("zebra marks the blown corner", z > 50, z)
    pg.click("[data-act='zebra']"); pg.wait_for_timeout(300)
    # markers
    pg.evaluate("()=>{EdUI.S.tool='canvas';EdUI.renderSheet()}"); pg.wait_for_selector("[data-act='open-markers']")
    pg.evaluate("()=>{EdUI.S.eng.t=0.5;document.getElementById('btnMark').click()}"); pg.wait_for_timeout(200); pg.evaluate("()=>{EdUI.S.eng.t=1.5;document.getElementById('btnMark').click()}"); pg.wait_for_timeout(300)
    pg.evaluate("()=>{EdUI.renderSheet()}"); pg.wait_for_selector("[data-act='open-markers']"); pg.click("[data-act='open-markers']"); pg.wait_for_selector(".mrow")
    check("marker list shows two markers", pg.locator(".mrow").count() == 2, pg.locator(".mrow").count())
    pg.locator(".mrow").nth(1).locator("[data-act='marker-go']").click(); pg.wait_for_timeout(300)
    t = pg.evaluate("()=>EdUI.S.eng.t"); check("Go jumps to the marker", abs(t - 1.5) < 0.05, t)
    pg.click("[data-act='open-markers']"); pg.wait_for_selector(".mrow"); pg.locator(".mrow").first.locator("[data-act='marker-del']").click(); pg.wait_for_timeout(400)
    check("Delete removes one marker", pg.evaluate("()=>EdUI.S.p.markers.length") == 1)
    pg.keyboard.press("Escape"); pg.evaluate("()=>{const m=document.querySelector('.modal');if(m){const b=m.querySelector('.btn.key');b&&b.click()}}"); pg.wait_for_timeout(200)
    # save frame
    pg.evaluate("()=>{EdUI.S.tool='canvas';EdUI.renderSheet()}"); pg.wait_for_selector("[data-act='save-frame']")
    with pg.expect_download() as dl: pg.click("[data-act='save-frame']")
    check("Save frame downloads a PNG", dl.value.suggested_filename.endswith(".png"), dl.value.suggested_filename)
    check("no page errors", not errs, errs); b.close()
sys.exit(1 if fails else 0)
