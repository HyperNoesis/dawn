"""Proxy media: a >1080p clip gets a light preview copy; preview uses it, export switches back to the original."""
import sys
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"]); pg=b.new_context(service_workers="block", viewport={"width":390,"height":844}).new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE "+m.text) if m.type=="error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload(); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(["/tmp/media/big.webm"]); pg.wait_for_selector(".clip",timeout=20000)
    ok(pg.evaluate("()=>EdProxy.supported()"),"proxy supported here")
    try: pg.wait_for_function("()=>Object.values(EdUI.S.eng.assets).some(a=>a.purl)",timeout=60000); got=True
    except Exception: got=False
    ok(got,"proxy built and attached")
    if got:
        ok(pg.evaluate("()=>Object.values(EdUI.S.p.assets).some(a=>a.proxy)"),"asset flagged as proxied")
        sz=pg.evaluate("async()=>{const id=Object.keys(EdUI.S.p.assets)[0];const r=await EdUI.Store.getMedia(id+':px');return r&&r.blob?r.blob.size:0}"); ok(sz>1000,"proxy stored (%d bytes)"%sz)
        pg.evaluate("()=>{EdUI.S.eng.seek?EdUI.S.eng.seek(1):0}"); pg.wait_for_timeout(1500)
        ok(pg.evaluate("()=>{const e=[...EdUI.S.eng.pool.values()][0];const a=Object.values(EdUI.S.eng.assets)[0];return !!e&&e.el.src===a.purl&&e.el.videoWidth<=1280}"),"preview element plays the proxy (<=1280 wide)")
        pg.evaluate("()=>EdUI.S.eng.setProxy(false)"); pg.evaluate("()=>EdUI.S.eng.seek?EdUI.S.eng.seek(1.2):0"); pg.wait_for_timeout(1500)
        ok(pg.evaluate("()=>{const e=[...EdUI.S.eng.pool.values()][0];const a=Object.values(EdUI.S.eng.assets)[0];return !!e&&e.el.src===a.url}"),"export mode reads the original")
    b.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
