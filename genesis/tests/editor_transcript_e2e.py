"""W8: transcript panel cuts the video and Undo restores it. Server on :8765, /tmp/media. The speech model is replaced by fixed words."""
import sys, base64
from playwright.sync_api import sync_playwright
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    data = base64.b64encode(open("/tmp/media/a.webm", "rb").read()).decode()
    rid = pg.evaluate("""async (d)=>{const u=Uint8Array.from(atob(d),c=>c.charCodeAt(0));return VS.storage.saveRecording(new Blob([u],{type:'video/webm'}),{title:'Talk',createdAt:'now',aspect:'16:9'});}""", data)
    pg.goto("http://localhost:8765/editor-pro.html?rec=" + rid); pg.wait_for_selector("#studio:not([hidden])", timeout=20000); pg.wait_for_timeout(1200)
    pg.evaluate("""()=>EdCaptions.setTranscriber(async()=>({words:[{text:'Hello',start:0.2,end:0.6},{text:'um',start:1.0,end:1.5},{text:'friends',start:2.0,end:2.6},{text:'welcome',start:3.0,end:3.6}],device:'test',segmentsOnly:false}))""")
    d0 = pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)")
    pg.evaluate("()=>EdUI.openTool('captions')"); pg.click("[data-act='run-captions']"); pg.wait_for_selector("[data-act='transcript']", timeout=10000) if pg.wait_for_timeout(1500) is None else None
    pg.click("[data-act='transcript']"); pg.click(".word:text-is('um')")
    pg.screenshot(path="/tmp/transcript.png")
    pg.click("[data-act='cut-words']"); pg.wait_for_timeout(600)
    d1 = pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)"); ok(0.5 < d0 - d1 < 0.9, "cut shortens the video %.2f -> %.2f" % (d0, d1))
    pg.screenshot(path="/tmp/transcript_after.png")
    pg.evaluate("()=>document.querySelector('#btnUndo, [aria-label=Undo]').click()"); pg.wait_for_timeout(500)
    ok(abs(pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)") - d0) < 0.02, "Undo restores it")
    b.close()
print("ERRORS", errs) if errs else print("ALL OK")
sys.exit(1 if errs else 0)
