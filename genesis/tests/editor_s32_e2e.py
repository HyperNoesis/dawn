"""Step 2.8 in the page: colour, filter, effect and text keyframes, copy/paste and loops, checked by pixels. Serve genesis/ on :8765."""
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
    def mean(t): return ev("""async(t)=>{const e=EdUI.S.eng;e.pause();e.t=t;await e.renderAt(t);const d=e.cv.getContext('2d').getImageData(e.cv.width/2-20,e.cv.height/2-20,40,40).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i];return s/1600}""",t)
    def go(t,tool): ev("([t,tool])=>{const e=EdUI.S.eng;e.pause();e.t=t;if(EdUI.S.tool!==tool)EdUI.openTool(tool);else EdUI.renderSheet()}",[t,tool]); pg.wait_for_timeout(350)
    def tap(sel): pg.locator(sel).first.evaluate("e=>e.click()"); pg.wait_for_timeout(150)
    def setv(label,v): pg.evaluate("""([l,v])=>{const r=[...document.querySelectorAll('.row.sl')].find(r=>r.querySelector('label').textContent===l),i=r.querySelector('input');i.value=v;i.dispatchEvent(new Event('input'));i.dispatchEvent(new Event('change'))}""",[label,v]); pg.wait_for_timeout(150)
    br_label=ev("EdModel.ADJ.find(a=>a.k==='br').n")
    start=ev(clip+".start")
    go(start,'adjust'); tap("[data-kf='adj:br']"); setv(br_label,-80)
    go(start+2,'adjust'); tap("[data-kf='adj:br']"); setv(br_label,0)
    a,b,c=mean(start),mean(start+1),mean(start+2); ok(a<b<c and c>240,"brightness keyframes ramp %d %d %d"%(a,b,c))
    go(start,'adjust'); tap("[data-act=kf-copy]"); ok(pg.locator("[data-act=kf-paste]").count()==1,"keyframes copied")
    ev("()=>{const c="+clip+";c.kf={}}"); go(start+0.5,'adjust'); tap("[data-act=kf-paste]")
    ks=ev(clip+".kf['adj:br'].map(k=>k.t)"); ok(len(ks)==2 and abs(ks[0]-0.5)<0.01,"pasted at playhead %s"%ks)
    go(start,'transform'); tap("[data-loop=swing]"); ok(ev(clip+".aLoop")=='swing',"loop set on a photo")
    ev("()=>{const M=EdModel,p=EdUI.S.p;const t=M.textClip(0,'HELLO',{size:30,color:'#ffffff'});t.dur=4;t.aIn=t.aOut='none';M.addClip(p,t);EdUI.S.sel=t.id;EdUI.S.sub='style'}")
    go(0,'text'); ev("()=>{EdUI.S.sub='style';EdUI.renderSheet()}"); pg.wait_for_timeout(300); ok(pg.locator("[data-kf='txt:size']").count()==1,"text size has a keyframe button"); tap("[data-kf='txt:size']"); go(2,'text'); ev("()=>{EdUI.S.sub='style';EdUI.renderSheet()}"); pg.wait_for_timeout(300); tap("[data-kf='txt:size']"); setv('Size',80)
    w=ev("""async()=>{const e=EdUI.S.eng,id=EdUI.S.sel,o=[];for(const t of [0,1,2]){e.t=t;await e.renderAt(t);o.push(Math.round(e.boxes[id].w))}return o}"""); ok(w[0]<w[1]<=w[2],"text grows between keys %s"%w)
    br.close()
print(errs); raise SystemExit(1 if errs else 0)
