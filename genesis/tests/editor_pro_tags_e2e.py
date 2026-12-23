from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); pg = b.new_page(viewport={"width": 390, "height": 844}); err = []
    pg.on("pageerror", lambda e: err.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/b.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000)
    pg.evaluate("()=>{EdUI.selectClip(EdPunch.shots(EdUI.S.p)[0].id)}"); pg.wait_for_timeout(500)
    q = "()=>Array.from(document.querySelectorAll('button[data-pro]')).map(b=>b.textContent.trim())"
    a = pg.evaluate(q); print("clip", a)
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('captions')}"); pg.wait_for_timeout(800); print("captions buttons", pg.evaluate("()=>Array.from(document.querySelectorAll('#sheetBody button')).map(b=>b.textContent.trim())"))
    pg.evaluate("()=>EdUI.openTool('text')"); pg.wait_for_timeout(500); b2 = pg.evaluate(q); print("text", b2); assert 'Auto captions' in b2
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('smart')}"); pg.wait_for_timeout(500); c = pg.evaluate(q); print("smart", c)
    assert a and 'Split at scene changes' in c
    pg.evaluate("()=>EdUI.openTool('captions')"); pg.wait_for_timeout(500); assert 'Create captions' in pg.evaluate(q)
    pg.screenshot(path="/tmp/pro.png")
    assert not err, err; print("PASS"); b.close()
