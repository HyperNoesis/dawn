"""Text templates + per-letter animation: template adds a styled animated clip; letters appear staggered; rainbow loop changes colours."""
import sys
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox"]); pg=b.new_context(service_workers="block", viewport={"width":390,"height":844}).new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE "+m.text) if m.type=="error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload(); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("()=>EdUI.openTool('text')"); pg.wait_for_selector("[data-tpl='Rainbow']")
    pg.click("[data-tpl='Rainbow']"); pg.wait_for_timeout(300)
    c=pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='text');return c&&{aIn:c.aIn,aLoop:c.aLoop,str:c.text.str}}")
    ok(c and c["aIn"]=="rise" and c["aLoop"]=="rainbow","template applied: "+str(c))
    # frame content at start (few letters visible) vs after the intro (all visible): count lit pixels in the stage canvas
    def lit(t):
        return pg.evaluate("""async(t)=>{const e=EdUI.S.eng;e.pause();e.t=t;await e.renderAt(t);const cv=e.cv,d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<d.length;i+=16)if(d[i+3]>0&&(d[i]>60||d[i+1]>60||d[i+2]>60))n++;return n}""",t)
    a=lit(0.12); bb=lit(1.5); ok(bb>a*1.3,"letters stagger in (%d -> %d lit)"%(a,bb))
    h1=pg.evaluate("async()=>{const e=EdUI.S.eng,cv=e.cv;e.t=1.5;await e.renderAt(1.5);const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;const s=new Set();for(let i=0;i<d.length;i+=4)if(d[i+3]>200&&Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])>80)s.add(((d[i]>>5)<<6)|((d[i+1]>>5)<<3)|(d[i+2]>>5));return s.size}")
    ok(h1>=4,"rainbow shows several hues (%d)"%h1)
    b.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
