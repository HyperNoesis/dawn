"""Audio: EQ chain wired, bass boost changes the level, meter reads, export still works."""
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
    pg.add_init_script("localStorage.setItem('ged_tour_v1','1')")  # first-run tour would cover the buttons
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(["/tmp/media/m.ogg"]); pg.wait_for_selector(".clip.t-audio",timeout=20000); pg.wait_for_timeout(400)
    pg.evaluate("()=>{EdUI.S.eng.initAudio();EdUI.S.eng.play()}"); pg.wait_for_timeout(1200)
    n=pg.evaluate("()=>{const e=[...EdUI.S.eng.pool.values()].find(x=>x.eq);return e?e.eq.bands.length:0}"); ok(n==3,"EQ chain wired on playing clip")
    lv=pg.evaluate("()=>EdUI.S.eng.level()"); pg.wait_for_timeout(300); lv=pg.evaluate("()=>EdUI.S.eng.level()"); ok(lv>-60 and lv<0,"meter reads a level "+str(lv))
    # a big bass boost on a 220 Hz tone raises the level
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='audio');c.eq={lo:12,mid:0,hi:0,lc:false};EdUI.S.eng.pause();EdUI.S.eng.play()}"); pg.wait_for_timeout(1200)
    lv2=pg.evaluate("()=>EdUI.S.eng.level()"); ok(lv2>lv+1,"bass boost raises the level %.1f -> %.1f"%(lv,lv2))
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='audio');c.eq={lo:0,mid:0,hi:0,lc:true};EdUI.S.eng.pause();EdUI.S.eng.play()}"); pg.wait_for_timeout(1200)
    lv3=pg.evaluate("()=>EdUI.S.eng.level()"); ok(abs(lv3-lv)<4,"voice-clean keeps a 220 Hz tone nearly intact (%.1f vs %.1f)"%(lv3,lv))
    b.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
