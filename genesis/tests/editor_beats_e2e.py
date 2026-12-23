from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); pg = b.new_page(viewport={"width": 390, "height": 844}); err = []
    pg.on("pageerror", lambda e: err.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/b.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000)
    pg.evaluate("()=>EdUI.openTool('beats')"); pg.click("[data-beat=afro]")
    pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.type==='audio'))", timeout=30000)
    a = pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='audio');return [c.start,c.dur]}"); print(a); assert a[0] == 0 and a[1] >= 3
    for k in pg.evaluate("()=>Object.keys(EdBeats.STYLES)"):
        r = pg.evaluate("(k)=>{const d=EdBeats.generate(k,4);let m=0,e=0;for(const v of d){m=Math.max(m,Math.abs(v));e+=v*v}return [m,Math.sqrt(e/d.length)]}", k); assert r[0] <= 1 and r[1] > 0.04, (k, r)
    assert not err, err; print("PASS"); b.close()
