"""Bundled libraries in the real editor: GPU transitions and stickers. Serve genesis/ on :8765; media from tools/make-test-media.sh."""
import sys
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []; fetched = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("request", lambda r: fetched.append(r.url) if "assets/library" in r.url else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])")
    check("no library download until it is asked for", not fetched, fetched)
    for f in ("a.webm", "b.webm"):
        pg.evaluate("async(f)=>{const b=await (await fetch('/_m/'+f)).blob();await EdUI.importBlobs([{blob:b,name:f}])}", f)
    pg.evaluate("()=>{const m=EdUI.M.mainTrack(EdUI.S.p);EdUI.selectClip(m.clips[1].id);EdUI.S.tool='transition';EdUI.renderSheet()}")
    pg.wait_for_selector("[data-tr]")
    check("transition library lists hundreds", "480 transitions" in pg.inner_text("body"))
    pg.click("[data-tr='gl.Accordion']"); pg.wait_for_timeout(2300)
    r = pg.evaluate("""async()=>{const S=EdUI.S,m=EdUI.M.mainTrack(S.p),c=m.clips[1];const grab=()=>S.eng.cv.getContext('2d').getImageData(0,0,S.eng.w,S.eng.h).data;
      const at=c.start;await S.eng.renderAt(at);const gl=grab();const t=c.tr.type;c.tr.type='fade';await S.eng.renderAt(at);const f=grab();c.tr.type=t;let d=0;for(let i=0;i<gl.length;i+=4)d+=Math.abs(gl[i]-f[i]);
      const blob=await EdExport.exportMp4(S.eng,{long:640,fps:30,bitrate:3e6,persist:false});return {t,diff:d/(gl.length/4),size:blob.size}}""")
    check("library transition draws in the preview, not the fallback", r["t"] == "gl.Accordion" and r["diff"] > 3, r)
    check("project with a library transition exports", r["size"] > 20000, r["size"])
    pg.click("[aria-label='Favourite Accordion']") if pg.query_selector("[aria-label='Favourite Accordion']") else None
    pg.fill("[aria-label='Search transitions']", "glitch"); pg.wait_for_timeout(500)
    check("search narrows the list", 0 < len(pg.query_selector_all("[data-tr]")) <= 36 and "Glitch" in pg.inner_text("[data-lib='transitions']"))
    pg.mouse.move(0, 0); pg.screenshot(path="/tmp/shots/lib_transitions.png")
    box = pg.query_selector("[aria-label^='Favourite ']").bounding_box(); check("favourite star is a small corner button", box["width"] <= 32 and box["height"] <= 32, box)
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='sticker';EdUI.renderSheet()}"); pg.wait_for_selector("[data-sticker]")
    pg.fill("[aria-label='Search stickers']", "rocket"); pg.wait_for_selector("[data-sticker='rocket']")
    pg.screenshot(path="/tmp/shots/lib_stickers.png")
    n = pg.evaluate("()=>EdUI.S.p.tracks.reduce((s,t)=>s+t.clips.length,0)")
    pg.click("[data-sticker='rocket']"); pg.wait_for_timeout(1500)
    r = pg.evaluate("""()=>{const S=EdUI.S,c=S.p.tracks.flatMap(t=>t.clips).find(x=>x.id===S.sel),a=S.p.assets[c.assetId];return {type:c.type,name:a.name,w:a.w,n:S.p.tracks.reduce((s,t)=>s+t.clips.length,0)}}""")
    check("a sticker becomes a picture clip in the project", r["type"] == "image" and r["w"] == 512 and r["n"] == n + 1, r)
    # ---- effects, looks, templates, sounds
    r = pg.evaluate("""()=>{const W=90,H=160,mk=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c},src=mk(),out=mk();const x=src.getContext('2d');
      const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,'#c02010');g.addColorStop(.5,'#20a0c0');g.addColorStop(1,'#f0e060');x.fillStyle=g;x.fillRect(0,0,W,H);x.fillStyle='#111';x.fillRect(20,30,40,50);x.fillStyle='#fff';x.beginPath();x.arc(50,110,22,0,7);x.fill();
      const o=out.getContext('2d',{willReadFrequently:true}),a=x.getImageData(0,0,W,H).data,dead=[];for(const id of EdGL.effectIds()){o.clearRect(0,0,W,H);if(!EdGL.effect(o,id,.8,1.3,src,W,H)){dead.push(id+' compile');continue}
        const d=o.getImageData(0,0,W,H).data;let s=0;for(let i=0;i<d.length;i+=4)s+=Math.abs(d[i]-a[i])+Math.abs(d[i+1]-a[i+1])+Math.abs(d[i+2]-a[i+2]);if(s/(W*H*3)<.4)dead.push(id+' no change')}return {n:EdGL.effectIds().length,dead}}""")
    check("every GPU effect compiles and changes the picture", r["n"] >= 60 and not r["dead"], r)
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='effects';EdUI.renderSheet()}"); pg.wait_for_selector(".grid.fx")
    pg.click(".libbar .chip:has-text('Weather')"); pg.click(".grid.fx button:has-text('Snow')"); pg.wait_for_timeout(1800)
    check("an effect from the library goes on the timeline", pg.evaluate("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.fx==='gl.snow'))"))
    pg.screenshot(path="/tmp/shots/lib_effects.png")
    n = pg.evaluate("()=>({looks:EdGpu.LOOKS.length,tpl:EdModel.TEXT_TEMPLATES.length,sfx:EdSfx.EFFECTS.length})")
    check("looks, templates and sounds are loaded in the app", n["looks"] >= 150 and n["tpl"] >= 150 and n["sfx"] >= 70, n)
    pg.evaluate("()=>{EdUI.S.tool='filters';EdUI.renderSheet()}"); pg.evaluate("()=>{const m=EdUI.M.mainTrack(EdUI.S.p);EdUI.selectClip(m.clips[0].id);EdUI.S.tool='filters';EdUI.renderSheet()}")
    pg.wait_for_selector("[data-lut]"); pg.click(".libbar .chip:has-text('Cinema')"); pg.click("[data-lut='b:cinema-rich']")
    check("a library look applies to the clip", pg.evaluate("()=>EdUI.M.mainTrack(EdUI.S.p).clips[0].lut.id") == "b:cinema-rich")
    check("no page errors", not errs, errs)
    b.close()
print(len(fails), "failed"); sys.exit(1 if fails else 0)
