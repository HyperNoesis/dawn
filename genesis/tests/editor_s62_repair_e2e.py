"""Area removal, lens, old footage, morph cut, link import, second screen. Needs the server on :8765."""
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]); c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); errs = []
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("""async()=>{const mk=(dot)=>new Promise(r=>{const c=document.createElement('canvas');c.width=360;c.height=640;const x=c.getContext('2d');x.fillStyle='#2050a0';x.fillRect(0,0,360,640);x.fillStyle='#fff';x.fillRect(150+dot,290,60,60);c.toBlob(r,'image/png')});
      await EdUI.importBlobs([{blob:await mk(0),name:'a.png'},{blob:await mk(20),name:'b.png'}])}""")
    px = lambda t, u, v: pg.evaluate("async([t,u,v])=>{await EdUI.S.eng.renderAt(t);const cv=EdUI.S.eng.cv,c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;const x=c.getContext('2d');x.drawImage(cv,0,0);return [...x.getImageData(u*cv.width,v*cv.height,1,1).data]}", [t, u, v])
    check("white square is on screen", px(1, 0.5, 0.5)[0] > 200)
    pg.evaluate("()=>{EdUI.S.sel=EdModel.mainTrack(EdUI.S.p).clips[0].id;EdUI.S.tool='repair';EdUI.renderSheet()}"); pg.wait_for_selector("[data-ctl=erase-cv]")
    cv = pg.locator("[data-ctl=erase-cv]"); cv.scroll_into_view_if_needed(); b = cv.bounding_box()
    pg.mouse.move(b["x"] + b["width"] * 0.36, b["y"] + b["height"] * 0.42); pg.mouse.down(); pg.mouse.move(b["x"] + b["width"] * 0.64, b["y"] + b["height"] * 0.58, steps=4); pg.mouse.up(); pg.wait_for_timeout(400)
    got = px(1, 0.5, 0.5); check("boxed square is removed", got[0] < 80 and got[2] > 120, got)
    pg.click("[data-act=erase-clear]"); pg.click("[data-lens='0.22']"); got = px(1, 0.02, 0.01); check("lens correction changes the corners", got[2] < 100, got)
    pg.click("[data-lens='0']"); pg.click("[data-act=restore]"); got = px(1, 0.5, 0.5); check("old footage pass keeps the picture", got[0] > 200, got); pg.click("[data-act=restore]")
    pg.evaluate("()=>{const k=EdModel.mainTrack(EdUI.S.p).clips[1];k.tr={type:'morph',dur:1};EdModel.tidy(EdUI.S.p)}")
    at = pg.evaluate("()=>{const [a,b]=EdModel.mainTrack(EdUI.S.p).clips;return (b.start+a.start+a.dur)/2}")
    mid = px(at, 0.5, 0.5); check("morph cut draws the middle frame", mid[0] > 150 and mid[3] == 255, mid)
    pg.evaluate("()=>{EdUI.S.tool='link';EdUI.renderSheet()}"); n = pg.evaluate("()=>Object.keys(EdUI.S.p.assets).length")
    pg.fill("[data-ctl=link]", "http://example.com/a.mp4"); pg.click("[data-act=link-get]"); check("plain http is refused", pg.evaluate("()=>Object.keys(EdUI.S.p.assets).length") == n)
    pg.evaluate("()=>{EdUI.S.tool='screen';EdUI.renderSheet()}")
    with pg.expect_popup() as pop: pg.click("[data-act=screen-open]")
    pop.value.wait_for_selector("canvas"); check("second window shows a canvas", pop.value.evaluate("()=>document.querySelector('canvas').width>100"))
    pg.evaluate("()=>{EdUI.S.sel=EdModel.mainTrack(EdUI.S.p).clips[1].id;EdUI.S.tool='transition';EdUI.renderSheet()}"); pg.wait_for_selector("[data-tr=morph]"); pg.wait_for_timeout(500); check("morph cut is in the transition list", True)
    check("no page errors", not errs, errs)
    br.close()
print("FAILED:", fails) if fails else print("s62 e2e ok")
raise SystemExit(1 if fails else 0)
