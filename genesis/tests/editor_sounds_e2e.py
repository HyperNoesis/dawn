"""Sound library in the real editor: 320 recorded sounds + generated ones; search, favourite, preview, add at the playhead (sound lands on its sync point), export."""
import sys
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("async()=>{const b=await (await fetch('/_m/a.webm')).blob();await EdUI.importBlobs([{blob:b,name:'a.webm'}])}")
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='audio';EdUI.renderSheet()}"); pg.click("[data-audio-tab='effects']"); pg.wait_for_selector("[data-lib='sounds'] .sfxrow")
    gen = pg.evaluate("EdSfxLib.all().length"); tot = 355 + gen
    pg.wait_for_function("document.body.innerText.includes('%d sounds')" % tot, timeout=8000)
    check("%d sounds listed (320 recorded + %d generated)" % (tot, gen), True)
    cats = pg.evaluate("()=>Array.from(document.querySelectorAll('.libbar button')).map(x=>x.textContent)")
    check("category chips shown", "All" in cats and "Whooshes" in cats and "Logo stings" in cats, cats[:8])
    pg.fill("[aria-label='Search sounds']", "keyboard typing"); pg.wait_for_timeout(300)
    n = len(pg.query_selector_all(".sfxrow")); check("search finds sounds by tag and name", 0 < n <= 60, n)
    pg.fill("[aria-label='Search sounds']", "whoosh, fast and hard")
    pg.click(".sfxrow:first-child [aria-label^='Favourite']"); pg.click(".libbar button:has-text('Favourites')")
    check("favourite is kept", len(pg.query_selector_all("[data-lib='sounds'] .sfxrow")) == 1)
    pg.click(".libbar button:has-text('Whooshes')")
    ok = pg.evaluate("async()=>{const b=await (await fetch('assets/library/sfx/whoosh-fast-hard.mp3')).blob();return b.size>2000&&b.type.includes('audio')}")
    check("sound file is served", ok)
    pg.evaluate("()=>{EdUI.S.eng.t=1.0}")
    pg.click(".sfxrow:has-text('Whoosh, fast and hard') [data-act='add-sfx']"); pg.wait_for_timeout(1500)
    r = pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).filter(x=>x.type==='audio');return c.map(x=>({start:x.start,dur:x.dur,name:(EdUI.S.p.assets[x.assetId]||{}).name}))}")
    check("sound added on an audio track, landing 0.09 s before the playhead so the move peaks on it", len(r) == 1 and 0.85 < r[0]["start"] < 0.95 and r[0]["dur"] > 0.2, r)
    r2 = pg.evaluate("async()=>{const blob=await EdExport.exportMp4(EdUI.S.eng,{long:480,fps:30,bitrate:2e6,persist:false});return blob.size}")
    check("project with the sound exports", r2 > 10000, r2)
    pg.evaluate("()=>{EdUI.S.tool='audio';EdUI.renderSheet()}"); pg.wait_for_selector("[data-lib='sounds'] .sfxrow")
    EdName = pg.evaluate("()=>EdSfxLib.all()[0].name || EdSfxLib.all()[0].n")
    pg.fill("[aria-label='Search sounds']", EdName); pg.wait_for_timeout(300)
    pg.click(".sfxrow:first-child [data-act='add-sfx']"); pg.wait_for_timeout(1200)
    n2 = pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(x=>x.type==='audio').length")
    check("a generated sound adds too", n2 == 2, n2)
    pg.mouse.move(0, 0); pg.screenshot(path="/tmp/shots/lib_sounds.png")
    check("no page errors", not errs, errs)
    b.close()
print(len(fails), "failed"); sys.exit(1 if fails else 0)
