import json
from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"])
    pg=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,has_touch=True,is_mobile=True).new_page()
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m:errs.append(m.text) if m.type=="error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/a.webm"]); pg.wait_for_selector(".clip.t-video",timeout=20000); pg.wait_for_timeout(1200)
    pg.evaluate("()=>{const S=EdUI.S;S.eng.t=1.5;S.eng.renderAt(1.5)}"); pg.wait_for_timeout(800)
    pg.click(".tool:has-text('Freeze')") if pg.query_selector(".tool:has-text('Freeze')") else print("no freeze tool visible")
    pg.wait_for_timeout(1500)
    print("main:",pg.evaluate("()=>EdUI.S.p.tracks.find(t=>t.kind==='main').clips.map(c=>c.type+':'+c.start.toFixed(2)+'+'+c.dur.toFixed(2)).join(' | ')"))
    pg.evaluate("document.querySelector('.trans').classList.add('more')"); pg.click("#btnFit"); pg.evaluate("document.querySelector('.trans').classList.remove('more')"); pg.wait_for_timeout(600); print("pps after fit",pg.evaluate("()=>EdUI.S.pps"))
    pg.screenshot(path="/tmp/s9_freeze.png"); b.close()
print("ERRORS",errs)
