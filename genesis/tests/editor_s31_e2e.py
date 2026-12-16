"""Step 2.6 in the page: pen mask, brush mask and cutout edge brush, checked by pixels, then an export. Serve genesis/ on :8765."""
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
with sync_playwright() as p:
    br=p.chromium.launch(args=["--no-sandbox"]); pg=br.new_context(service_workers="block", viewport={"width":390,"height":844}, has_touch=True).new_page(); pg.set_default_timeout(90000)
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload()
    pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    ev=pg.evaluate
    ev("""async()=>{const cv=document.createElement('canvas');cv.width=360;cv.height=640;const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,360,640);
      const b=await new Promise(r=>cv.toBlob(r,'image/png'));await EdUI.importBlobs([{blob:b,name:'white.png'}]);}""")
    pg.wait_for_timeout(800)
    if not ev("EdUI.S.p.tracks.some(t=>t.clips.length)"):
        ev("()=>{const M=EdModel,p=EdUI.S.p,id=Object.keys(p.assets)[0];const c=M.mediaClip?M.mediaClip(p.assets[id],0):null;if(c)M.addClip(p,c)}")
    clip="EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='image')"
    ev("()=>{const c="+clip+";EdUI.S.sel=c.id;EdUI.S.eng.pause();EdUI.S.eng.t=c.start+0.5;EdUI.S.eng.refresh()}"); pg.wait_for_timeout(300)
    def lit(): return ev("""async()=>{const e=EdUI.S.eng;await e.renderAt(e.t);const d=e.cv.getContext('2d').getImageData(0,0,e.cv.width,e.cv.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>220)n++;return n/(e.cv.width*e.cv.height)}""")
    def openp(t): ev("(t)=>{if(EdUI.S.tool!==t)EdUI.openTool(t);else EdUI.renderSheet()}",t); pg.wait_for_timeout(350)
    def tap(sel): pg.locator(sel).first.evaluate("e=>e.click()"); pg.wait_for_timeout(200)
    def at(fx,fy):
        b=pg.locator("#cv").bounding_box(); return b['x']+b['width']*fx, b['y']+b['height']*fy
    def click(fx,fy): pg.mouse.click(*at(fx,fy)); pg.wait_for_timeout(120)
    def drag(a,b):
        pg.mouse.move(*at(*a)); pg.mouse.down(); pg.mouse.move(*at(*b),steps=8); pg.mouse.up(); pg.wait_for_timeout(200)
    full=lit(); ok(full>0.9,"white photo fills the frame %.2f"%full)

    openp('crop'); pg.click(".chip:text-is('Pen')"); pg.wait_for_timeout(200); ok(abs(lit()-full)<0.01,"empty pen mask leaves the picture alone")
    tap("[data-act=draw-pen]"); click(.25,.25); click(.75,.25); click(.75,.45); click(.25,.45)
    ok(ev(clip+".mask.pts.length")==4,"four points placed"); v=lit(); ok(0.07<v<0.14,"pen shape keeps only its inside %.3f"%v)
    drag((.75,.45),(.75,.75)); v2=lit(); ok(ev(clip+".mask.pts.length")==4 and v2>v+0.04,"dragging a point reshapes it %.3f"%v2)
    ev("EdUI.S.hist") ; pg.keyboard.press("Control+z"); pg.wait_for_timeout(300); ok(abs(lit()-v)<0.01,"undo restores the point")
    tap("[data-act=pen-smooth]"); ok(lit()>v+0.01,"curved outline bulges past the corners")

    openp('crop'); pg.click(".chip:text-is('Brush')"); pg.wait_for_timeout(200); tap("[data-act=draw-brush]")
    drag((.2,.5),(.8,.5)); b1=lit(); ok(0.02<b1<0.3,"brush keeps the painted stroke %.3f"%b1)
    tap("[data-act=brush-erase]"); drag((.5,.3),(.5,.7)); b2=lit(); ok(b2<b1-0.005,"rub out removes part of it %.3f"%b2)
    tap("[data-act=brush-pop]"); ok(abs(lit()-b1)<0.01,"undo stroke")

    # cutout brush: a stand-in matte that keeps the left half (the real model is not run here)
    ev("()=>{const c="+clip+";c.mask=null;const a=new Uint8Array(90*160);for(let y=0;y<160;y++)for(let x=0;x<45;x++)a[y*90+x]=255;EdCutout.put(c.assetId,{w:90,h:160,frames:Array.from({length:61},(_,i)=>({t:i/20,a})),from:0,to:99});c.cutout={on:true};EdUI.S.eng.refresh();EdUI.S.tool=null}")
    half=lit(); ok(0.45<half<0.55,"matte keeps half %.3f"%half)
    openp('key'); tap("[data-act=draw-refine]"); drag((.75,.2),(.75,.6)); r1=lit(); ok(r1>half+0.02,"keep brush paints picture back %.3f"%r1)
    tap("[data-act=brush-erase]"); drag((.25,.2),(.25,.6)); r2=lit(); ok(r2<r1-0.02,"remove brush takes it away %.3f"%r2)
    n=ev("async()=>{const r=await EdExport.exportMp4(EdUI.S.eng,{long:640,fps:24,persist:false});const b=r&&(r.blob||r);return b&&b.size||-1}")
    print("export bytes",n)
    tap("[data-act=refine-clear]"); ok(abs(lit()-half)<0.01,"clear fixes")
    pg.screenshot(path="/tmp/claude-0/-home-claude/0b76e709-741d-5db3-86f9-5d5668e3c7fc/scratchpad/s31.png")
    br.close()
print(errs); raise SystemExit(1 if errs else 0)
