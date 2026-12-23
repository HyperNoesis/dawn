from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); pg = b.new_page(viewport={"width": 390, "height": 844}); err = []
    pg.on("pageerror", lambda e: err.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/b.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000)
    pg.evaluate("()=>{const M=EdUI.M;EdUI.edit(()=>M.splitAt(EdUI.S.p,EdPunch.shots(EdUI.S.p)[0].id,1.5));EdUI.openTool('velocity')}")
    d0 = pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)"); pg.click("[data-vel=wave]")
    r = pg.evaluate("()=>EdPunch.shots(EdUI.S.p).map(c=>[c.dur, EdUI.M.srcAt(c,c.dur)-c.in, EdUI.M.rateAt(c,c.dur/2), EdUI.M.rateAt(c,0)])"); print(r)
    assert all(abs(x[0]-x[1]) < 0.05 and x[2] > x[3] for x in r) and abs(pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)")-d0) < 0.01
    pg.click("[data-vel=off]"); assert pg.evaluate("()=>EdPunch.shots(EdUI.S.p).every(c=>!c.sc)")
    assert pg.evaluate("()=>EdGLFx.has('gx.relight')")
    d = pg.evaluate("""()=>{const c=document.createElement('canvas');c.width=c.height=100;const x=c.getContext('2d');x.fillStyle='#777';x.fillRect(0,0,100,100);const o=document.createElement('canvas');o.width=o.height=100;const y=o.getContext('2d');EdGLFx.draw(y,c,'gx.relight',{i:1,a:.2,b:.2,t:0},100,100);return [y.getImageData(20,20,1,1).data[0],y.getImageData(85,85,1,1).data[0]]}"""); print(d)
    assert d[0] > d[1] + 40
    pg.evaluate("()=>EdUI.openTool('screenrec')"); assert pg.locator("[data-rec=start]").count() == 1
    assert not err, err; print("PASS"); b.close()
