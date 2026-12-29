"""Sound library in the real editor: search, preview, add to the timeline, offline-safe. Serve genesis/ on :8765."""
import sys
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("async()=>{const m=EdSfxLib.blob('impact-deep-boom');await EdUI.importBlobs([{blob:m.blob,name:m.name}])}"); pg.wait_for_timeout(800)
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips)[0];EdUI.selectClip(c.id);EdUI.S.tool='audio';EdUI.renderSheet()}")
    pg.click("[data-audio-tab='effects']"); pg.wait_for_selector("[data-lib='sounds'] .sfxrow")
    txt = pg.inner_text("body")
    check("library lists hundreds of sounds", "sounds" in txt and pg.evaluate("EdSfxLib.all().length") >= 200)
    check("old short list is gone", pg.query_selector(".chip.sfx") is None)
    pg.fill("[aria-label='Search sounds']", "coin"); pg.wait_for_timeout(300)
    rows = pg.query_selector_all("[data-lib='sounds'] .sfxrow"); check("search narrows the list", 0 < len(rows) < 12, len(rows))
    n0 = pg.evaluate("()=>EdUI.S.p.tracks.reduce((s,t)=>s+t.clips.length,0)")
    pg.click("[data-lib='sounds'] [data-act='add-sfx']"); pg.wait_for_timeout(1500)
    n1 = pg.evaluate("()=>EdUI.S.p.tracks.reduce((s,t)=>s+t.clips.length,0)")
    check("Add puts a sound clip on the timeline", n1 == n0 + 1, (n0, n1))
    check("the screen closes so the new clip is seen on the timeline", pg.evaluate("()=>EdUI.S.tool") is None)
    pg.evaluate("()=>EdUI.openTool('audio')"); pg.wait_for_selector("[data-lib='sounds'] .sfxrow")
    pg.click("[data-lib='sounds'] .sfxrow button[aria-label^='Play']"); pg.wait_for_timeout(400)
    check("preview button shows stop", pg.query_selector("[data-lib='sounds'] button[aria-label^='Stop']") is not None)
    pg.click("[aria-label='Favourite Coin']") if pg.query_selector("[aria-label='Favourite Coin']") else None
    pg.screenshot(path="/tmp/sfx_panel.png")
    check("no page errors", not errs, errs)
    b.close()
print(len(fails), "failed"); sys.exit(1 if fails else 0)
