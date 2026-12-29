"""Sound effects: the Audio panel lists the sound library and adds one as an audio clip at the playhead."""
import sys
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"]); pg=b.new_context(viewport={"width":390,"height":844},has_touch=True,is_mobile=True).new_page()
    pg.on("pageerror",lambda e:errs.append("PAGEERR "+str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("()=>EdUI.openTool('audio')"); pg.click("[data-audio-tab='effects']"); pg.wait_for_selector("[data-sfx]",timeout=8000)
    n=pg.eval_on_selector_all("[data-sfx]","e=>e.length"); ok(n==40,"first page lists 40 of the library: %d"%n)
    pg.fill("[aria-label='Search sounds']","notification e"); pg.wait_for_timeout(300)
    pg.click("[data-sfx='Notification E'] [data-act=add-sfx]"); pg.wait_for_selector(".clip.t-audio",timeout=15000); pg.wait_for_timeout(500)
    c=pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='audio').map(c=>[+c.dur.toFixed(2),+c.start.toFixed(2)])"); print(c)
    ok(len(c)==1 and abs(c[0][0]-1.4)<0.05,"Notification E added as a 1.4 s audio clip "+str(c))
    pg.evaluate("()=>{EdUI.S.sel=null;EdUI.openTool('audio')}"); pg.wait_for_selector("[aria-label='Search sounds']",timeout=8000); pg.fill("[aria-label='Search sounds']","pop up"); pg.wait_for_selector("[data-sfx='Pop up'] [data-act=add-sfx]",timeout=8000); pg.click("[data-sfx='Pop up'] [data-act=add-sfx]"); pg.wait_for_timeout(1500)
    k=pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='audio').length"); ok(k==2,"second effect adds another clip: %d"%k)
    b.close()
print("ERRORS:",errs or "none"); sys.exit(1 if errs else 0)
