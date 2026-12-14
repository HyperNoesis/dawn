import sys, time
from playwright.sync_api import sync_playwright
fails = []
def ck(n, c):
    print(('PASS ' if c else 'FAIL ') + n); (c or fails.append(n))
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']); pg = b.new_context(service_workers='block', viewport={'width': 390, 'height': 844}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/editor-pro.html'); pg.wait_for_selector('.pcard.new'); pg.click('.pcard.new'); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector('#studio:not([hidden])')
    pg.evaluate("async()=>{const b=await (await fetch('/_m/a.webm')).blob();await EdUI.importBlobs([{blob:b,name:'a.webm'}])}")
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='audio';EdUI.renderSheet()}"); pg.wait_for_selector('[data-music]', timeout=8000)
    n = pg.locator('[data-music]').count(); ck('music rows render', n >= 20)
    pg.fill('input[aria-label="Search music"]', 'piano'); pg.wait_for_timeout(200)
    ck('search filters', 0 < pg.locator('[data-music]').count() < n)
    pg.fill('input[aria-label="Search music"]', ''); pg.wait_for_timeout(200)
    pg.locator('[data-lib="music"]').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/shot_music.png')
    pg.locator('[data-music]').first.locator('[data-act="add-music"]').click(); pg.wait_for_function('EdUI.S.eng && document.body.innerText.includes("added")', timeout=8000); ck('add puts track on timeline', True)
    ck('sound library still present', pg.locator('[data-lib="sounds"]').count() == 1)
    pg.locator('[data-music]').first.locator('[aria-label^="Play"]').click(); pg.wait_for_timeout(600)
    ck('preview toggles to stop', pg.locator('[aria-label^="Stop"]').count() == 1)
    ck('no page errors', not errs)
    b.close()
sys.exit(1 if fails else 0)
