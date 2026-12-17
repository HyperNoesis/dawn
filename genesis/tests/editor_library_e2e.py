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
    pg.wait_for_function("document.body.innerText.includes('480 transitions')", timeout=20000)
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
    check("no page errors", not errs, errs)
    b.close()
print(len(fails), "failed"); sys.exit(1 if fails else 0)
