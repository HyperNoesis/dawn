from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}); err = []
    pg.on("pageerror", lambda e: err.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/b.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000)
    pg.evaluate("()=>EdUI.openTool('progress')"); pg.click("[data-bar='#ff3b30']")
    px = "()=>{const e=EdUI.S.eng;return [.25,.75].map(f=>Array.from(e.x.getImageData(Math.floor(e.w*f),e.h-4,1,1).data).slice(0,3))}"
    pg.evaluate("async()=>{await EdUI.S.eng.seek(1.5)}"); v = pg.evaluate(px); print(v)
    assert v[0] == [255, 59, 48] and v[1] != [255, 59, 48]
    pg.screenshot(path="/tmp/bar.png")
    pg.click("[data-bar=off]"); assert pg.evaluate("()=>!EdUI.S.p.bar")
    pg.click("#btnUndo"); assert pg.evaluate("()=>EdUI.S.p.bar.color") == "#ff3b30"
    assert not err, err; print("PASS"); b.close()
