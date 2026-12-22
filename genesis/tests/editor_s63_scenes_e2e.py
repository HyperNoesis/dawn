from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}); err = []
    pg.on("pageerror", lambda e: err.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/sc.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000)
    pg.evaluate("()=>EdUI.openTool('scenes')"); pg.click("[data-scenes=normal]")
    pg.wait_for_function("()=>EdPunch.shots(EdUI.S.p).length===3", timeout=60000)
    st = pg.evaluate("()=>EdPunch.shots(EdUI.S.p).map(c=>+c.start.toFixed(2))"); print(st)
    assert len(st) == 3 and abs(st[1]-1.2) < 0.1 and abs(st[2]-2.6) < 0.1
    pg.click("#btnUndo"); assert pg.evaluate("()=>EdPunch.shots(EdUI.S.p).length") == 1
    assert not err, err; print("PASS"); b.close()
