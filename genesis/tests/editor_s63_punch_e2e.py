from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}); err = []
    pg.on("pageerror", lambda e: err.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/b.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000)
    pg.evaluate("()=>{const M=EdUI.M;EdUI.edit(()=>M.splitAt(EdUI.S.p,EdPunch.shots(EdUI.S.p)[0].id,1.5));EdUI.openTool('punch')}")
    pg.click("[data-punch=normal]")
    s = pg.evaluate("()=>EdPunch.shots(EdUI.S.p).map(c=>c.tf.s)"); print(s); assert s == [1, 1.15]
    pg.screenshot(path="/tmp/punch.png")
    pg.click("[data-punch=off]"); assert pg.evaluate("()=>EdPunch.shots(EdUI.S.p).map(c=>c.tf.s)") == [1, 1]
    assert not err, err; print("PASS"); b.close()
