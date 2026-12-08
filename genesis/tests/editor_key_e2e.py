"""Chroma key: a solid green overlay keyed out must reveal the layer below."""
import sys, subprocess
from playwright.sync_api import sync_playwright
subprocess.run(["ffmpeg","-loglevel","error","-y","-f","lavfi","-i","color=c=0x00ff00:s=640x360:r=30:d=3","-c:v","libvpx","-b:v","500k","/tmp/media/green.webm"],check=True)
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"]); pg=b.new_context(viewport={"width":390,"height":844}).new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE "+m.text) if m.type=="error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(["/tmp/media/a.webm"]); pg.wait_for_selector(".clip.t-video",timeout=20000); pg.wait_for_timeout(500)
    ok(pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).length")==1,"base clip added")
    pg.evaluate("()=>EdUI.S.p.tracks.length")
    # add green as overlay
    pg.click(".tool:has-text('Back')"); pg.click(".tool:has-text('Overlay')"); pg.wait_for_timeout(200)
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(["/tmp/media/green.webm"]); pg.wait_for_timeout(2500)
    n=pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).length"); ok(n==2,"overlay clip added ("+str(n)+")")
    PT=[0,0]
    def centre():
        return pg.evaluate("([PX,PY])=>{const cv=document.getElementById('cv');const x=cv.getContext('2d');const d=x.getImageData(PX,PY,1,1).data;return [d[0],d[1],d[2]]}", PT)
    pg.evaluate("()=>EdUI.S.eng.renderAt(0.5)"); pg.wait_for_timeout(500)
    PT=pg.evaluate("()=>{const c=EdUI.S.p.tracks.find(t=>t.kind==='overlay').clips[0];const b=EdUI.S.eng.boxes[c.id];return [Math.round(b.cx),Math.round(b.cy)]}"); print('overlay centre',PT)
    pg.evaluate("()=>{EdUI.S.p.tracks.find(t=>t.kind==='overlay').hidden=true;EdUI.S.eng.renderAt(0.5)}"); pg.wait_for_timeout(400); base=centre(); print('base only',base)
    pg.evaluate("()=>{EdUI.S.p.tracks.find(t=>t.kind==='overlay').hidden=false;EdUI.S.eng.renderAt(0.5)}"); pg.wait_for_timeout(400)
    before=centre(); ok(before[0]<60 and before[2]>200 or before[1]>200,"solid overlay visible before key "+str(before)); hexc="#%02x%02x%02x"%tuple(before)
    pg.evaluate("(hx)=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='video'&&c.assetId&&EdUI.S.p.tracks.find(t=>t.clips.includes(c)).kind!=='main'); c.key={on:true,color:hx,tol:0.3,soft:0.1,spill:0.5}; EdUI.S.eng.renderAt(0.5)}", hexc); pg.wait_for_timeout(600)
    after=centre(); ok(abs(after[0]-base[0])+abs(after[1]-base[1])+abs(after[2]-base[2])<40 and sum(abs(a-b) for a,b in zip(before,base))>60,"overlay keyed out, lower layer shows "+str(after))
    b.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
