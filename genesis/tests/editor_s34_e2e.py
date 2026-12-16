"""Steps 2.12 and 2.13 in the page, checked by pixels. Serve genesis/ on :8765."""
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
    ev("""async()=>{const cv=document.createElement('canvas');cv.width=360;cv.height=640;const x=cv.getContext('2d');x.fillStyle='#cc3333';x.fillRect(0,0,360,640);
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
    go(ev(clip+".start")+0.5,'adjust')
    base=ev("""async()=>{const e=EdUI.S.eng;await e.renderAt(e.t);const d=e.cv.getContext('2d').getImageData(e.cv.width/2,e.cv.height/2,1,1).data;return [d[0],d[1],d[2]]}""")
    def px(): return ev("""async()=>{const e=EdUI.S.eng;await e.renderAt(e.t);const d=e.cv.getContext('2d').getImageData(e.cv.width/2,e.cv.height/2,1,1).data;return [d[0],d[1],d[2]]}""")
    ok(pg.locator("[data-act=reset-grade]").count()==1 and pg.locator("canvas.curvecv").count()==1,"grade section and curve editor are in Adjust")
    setv("Red saturation",-100); a=px(); ok(max(a)-min(a)<max(base)-min(base)-30,"red saturation -100 greys the red %s -> %s"%(base,a))
    setv("Red saturation",0); ok(px()==base,"reset to 0 restores the pixel")
    setv("Gain (highlights): Blue",100); a=px(); ok(a[2]>base[2]+20,"gain blue lifts blue %s -> %s"%(base,a))
    setv("Gain (highlights): Blue",0)
    pg.locator("canvas.curvecv").scroll_into_view_if_needed(); pg.wait_for_timeout(200); cb=pg.locator("canvas.curvecv").bounding_box(); pg.mouse.move(cb['x']+cb['width']*.5,cb['y']+cb['height']*.5); pg.mouse.down(); pg.mouse.move(cb['x']+cb['width']*.5,cb['y']+cb['height']*.2,steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    pts=ev(clip+".grade.curves.m"); ok(len(pts)==3 and pts[1][1]>0.7,"dragging the curve adds a lifted midpoint %s"%pts)
    a=px(); ok(a[0]>base[0]+10,"curve brightens the pixel %s -> %s"%(base,a))
    tap("[data-act=reset-grade]"); ok(px()==base and not ev("!!"+clip+".grade"),"reset removes the grade")
    ev("async()=>{await EdUI.S.eng.renderAt(EdUI.S.eng.t)}")
    ev("()=>{"+clip+".grade={wheels:{gain:{b:1}}}}")
    ok(ev("()=>{const j=JSON.stringify(EdModel.clone?EdModel.clone(EdUI.S.p):EdUI.S.p);return j.includes('\"grade\"')}"),"grade is saved with the project")
    # F435: a grade on an adjustment layer reaches the clips under it
    ev("()=>{EdEditUI.addAdjust()}"); pg.wait_for_timeout(300)
    ev("()=>{const a=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='adjust');EdUI.S.sel=a.id;EdUI.S.eng.t=a.start+0.2;EdUI.S.eng.refresh()}"); pg.wait_for_timeout(300)
    b0=px(); openp('adjust'); pg.locator("canvas.curvecv").scroll_into_view_if_needed(); setv("Gain (highlights): Blue",100); a=px()
    ok(ev("!!EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='adjust').grade") and a[2]>b0[2]+20,"adjustment layer grade changes the clip below %s -> %s"%(b0,a))
    ev("()=>{const c="+clip+";c.grade=null;delete c.grade;const s=EdUI.S.p;const a=s.tracks.flatMap(t=>t.clips).find(c=>c.type==='adjust');a.grade={wheels:{gain:{b:1}}};const n=EdModel.copyGrade(s,a);window.__n=n}")
    ok(ev("!!"+clip+".grade"),"copy colour carries the grade")
    # F397 / F399: look pack (library-ui.js) with categories and favourites
    n=ev("EdModel.FILTERS.length"); ok(n>=100,"look pack has %d filters"%n)
    ev("()=>{const c="+clip+";EdUI.S.sel=c.id}"); openp('filters')
    pg.locator(".libbar .chip:has-text('Cinema')").first.evaluate("e=>e.click()"); pg.wait_for_timeout(250)
    ok(ev("document.querySelector('[data-lib=filters]').parentNode.querySelector('p.mut').textContent")=="50 filters","Cinema category lists 50 filters")
    fid=pg.locator("[data-filter]").first.get_attribute("data-filter"); pg.locator("[data-lib=filters] .fav").first.evaluate("e=>e.click()"); pg.wait_for_timeout(250)
    pg.locator(".libbar .chip:has-text('Favourites')").first.evaluate("e=>e.click()"); pg.wait_for_timeout(250)
    ok(pg.locator("[data-lib=filters] [data-filter]").count()==1 and pg.locator("[data-lib=filters] [data-filter]").first.get_attribute("data-filter")==fid,"favourite shows under Favourites")
    ok(ev("localStorage.getItem('genesis.fav.fl')").find(fid)>=0,"favourite is stored on the device")
    pg.locator("[data-lib=filters] [data-filter]").first.evaluate("e=>e.click()"); pg.wait_for_timeout(250)
    ok(ev(clip+".filter.id")==fid,"tapping a favourite applies it")
    # 2.13: new GPU effect shaders compile; F456 reorder
    for fid in ['gauss','sweep','anamflare','dust','super8']:
        r=ev("(id)=>{const g=EdGLFx.compile('gx.'+id);return !!g}",fid); ok(r,"shader gx.%s compiles"%fid)
    ev("()=>{const s=EdUI.S,M=EdModel,c="+clip+";const f=M.fxClip(c.start,'gx.super8');f.dur=c.dur;M.addClip(s.p,f);const g=M.stackFx(s.p,f,'gx.sweep');s.sel=f.id;s.eng.t=c.start+0.5;s.eng.refresh()}"); pg.wait_for_timeout(300); openp('effects')
    names=lambda: ev("EdModel.fxStackAt(EdUI.S.p,EdUI.S.eng.t).map(c=>c.fx)")
    ok(names()==['gx.super8','gx.sweep'],"stack order before %s"%names())
    ok(pg.locator("[data-stack]").count()==2,"stack list shows 2 effects")
    pg.locator("[data-stack] [data-act=fx-down]").first.evaluate("e=>e.click()"); pg.wait_for_timeout(300)
    ok(names()==['gx.sweep','gx.super8'],"down button reorders %s"%names())
    ev("async()=>{const e=EdUI.S.eng;await e.renderAt(e.t)}"); ok(ev("!EdGLFx.failed().length"),"no shader failed while rendering the stack")
    ev("()=>EdUI.kit.undo()"); pg.wait_for_timeout(200); ok(names()==['gx.super8','gx.sweep'],"undo restores the order")
    br.close()
print("FAILED" if errs else "all passed"); raise SystemExit(1 if errs else 0)
