"""Step 3.6: multiple masks, garbage matte, tracking, tap/paint cutout, sky. Needs server on :8765 and /tmp/media/a.webm."""
import base64
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); errs = []
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    b64 = base64.b64encode(open("/tmp/media/a.webm", "rb").read()).decode()
    pg.evaluate("""async(b)=>{const bin=atob(b),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      await EdUI.importBlobs([{blob:new Blob([u],{type:'video/webm'}),name:'a.webm'}],{at:0});EdUI.edit(()=>{EdUI.S.p.bg={type:'color',color:'#000000'}});}""", b64)
    pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.length)", timeout=30000)
    pg.evaluate("()=>{const c=EdUI.S.p.tracks[0].clips[0];EdUI.S.sel=c.id;EdUI.S.eng.seek(0.5)}"); pg.wait_for_timeout(1200)
    C = "EdUI.S.p.tracks[0].clips[0]"
    px = """(pts)=>{const e=EdUI.S.eng,d=e.x.getImageData(0,0,e.w,e.h).data;return pts.map(([fx,fy])=>{const i=((Math.round(fy*(e.h-1)))*e.w+Math.round(fx*(e.w-1)))*4;return d[i]+d[i+1]+d[i+2]})}"""
    box = pg.evaluate("()=>{const b=EdUI.S.eng.boxes[%s.id];const e=EdUI.S.eng;return {cx:b.cx/e.w,cy:b.cy/e.h,w:b.w/e.w,h:b.h/e.h}}" % C)
    cen = [box["cx"], box["cy"]]; edge = [box["cx"] - box["w"] * 0.45, box["cy"] - box["h"] * 0.45]
    def render():
        pg.evaluate("()=>EdUI.S.eng.renderAt(0.5)"); pg.wait_for_timeout(600)
    check("clip action 'Masks & cutout' offered", "Masks & cutout" in pg.inner_text("#tools"))
    base = pg.evaluate(px, [cen, edge]); check("clip visible before masking", base[0] > 40 and base[1] > 40, base)
    pg.evaluate("()=>{EdUI.S.tool='masks';EdUI.renderSheet()}"); pg.wait_for_timeout(300)
    txt = pg.evaluate("()=>document.getElementById('sheetBody').textContent")
    check("panel lists masks, cutout, garbage matte, sky", all(t in txt for t in ["Masks", "Cut out an object", "Paint to cut out", "Garbage matte", "Sky replacement"]), txt[:160])
    pg.click("[data-box=m36-add] button:has-text('Circle')"); pg.wait_for_timeout(300); render()
    m = pg.evaluate(px, [cen, edge]); check("circle mask keeps centre, hides the corner area", m[0] > 40 and m[1] < 20, m)
    pg.evaluate("()=>EdUI.kit.undo()"); render()
    check("undo removes the mask", not pg.evaluate("()=>!!(%s.masks&&%s.masks.length)" % (C, C)) and pg.evaluate(px, [edge])[0] > 40)
    pg.evaluate("()=>EdUI.kit.redo()"); render()
    pg.click("[data-box=m36-add] button:has-text('Rectangle')"); pg.wait_for_timeout(200)
    pg.click("[data-mode=sub]"); pg.wait_for_timeout(200); render()
    two = pg.evaluate(px, [cen, edge]); check("second mask in subtract mode cuts a hole (two masks combined)", pg.evaluate("()=>%s.masks.length" % C) == 2 and two[0] < m[0], two)
    pg.evaluate("()=>EdUI.edit(()=>{%s.masks=[]})" % C)
    pg.click("[data-act=m36-garbage-rect]"); pg.wait_for_timeout(200)
    pg.evaluate("()=>EdUI.edit(()=>{const g=%s.masks[0];g.size=0.4;g.feather=0})" % C); render()
    g = pg.evaluate(px, [cen, edge]); check("garbage matte removes everything outside it", g[0] > 40 and g[1] < 20, g)
    pg.evaluate("()=>EdUI.edit(()=>{%s.masks=[]})" % C); render()
    # tracking
    pg.evaluate("()=>EdUI.edit(()=>{%s.masks=[EdM36.defMask({shape:'circle',size:0.5})]})" % C)
    tr = pg.evaluate("async()=>{const c=%s;const r=await EdM36.trackMask(c,c.masks[0]);return {n:r.track.length,lost:r.lost,t0:r.track[0].t,tl:r.track[r.track.length-1].t}}" % C)
    check("mask tracking returns a track across the clip", tr["n"] > 5 and tr["t0"] < 0.2, tr)
    pg.evaluate("()=>EdUI.edit(()=>{%s.masks=[]})" % C)
    # tap cutout through the overlay
    pg.evaluate("()=>{EdUI.S.tool='masks';EdUI.renderSheet()}"); pg.wait_for_timeout(300)
    pg.click("[data-act=m36-tap]"); pg.wait_for_timeout(200)
    r = pg.evaluate("()=>{const o=document.querySelector('.m36-ov');const b=o.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2,o.style.display]}")
    check("tap mode shows the overlay", r[2] == "block", r)
    pg.mouse.click(r[0], r[1]); pg.wait_for_timeout(500)
    n = pg.evaluate("()=>(%s.masks||[]).filter(m=>m.shape==='bitmap').length" % C)
    toast = pg.evaluate("()=>document.body.innerText.includes('Object cut out')||document.body.innerText.includes('almost the whole')||document.body.innerText.includes('Nothing found')")
    check("tapping the video gives an object mask or a clear message", n == 1 or toast, [n, toast])
    # paint cutout, simulated with a synthetic stroke set through the overlay
    pg.evaluate("()=>EdUI.edit(()=>{%s.masks=[]})" % C)
    pg.evaluate("()=>{EdUI.S.tool='masks';EdUI.renderSheet()}"); pg.wait_for_timeout(300)
    pg.click("[data-act=m36-paint]"); pg.wait_for_timeout(200)
    pg.mouse.move(r[0], r[1]); pg.mouse.down(); pg.mouse.move(r[0] + 20, r[1] + 20, steps=6); pg.mouse.up()
    pg.click("[data-act=m36-cut]"); pg.wait_for_timeout(400)
    n2 = pg.evaluate("()=>(%s.masks||[]).filter(m=>m.shape==='bitmap').length" % C)
    check("paint to cut out makes a mask or explains why not", n2 == 1 or pg.evaluate("()=>document.body.innerText.includes('Nothing was selected')"), n2)
    # sky
    pg.evaluate("()=>EdUI.edit(()=>{%s.masks=[]})" % C); pg.evaluate("()=>{EdUI.S.tool='masks';EdUI.renderSheet()}"); pg.wait_for_timeout(300)
    pg.click("[data-act=m36-sky]"); pg.wait_for_timeout(300); render()
    check("sky replacement turns on, presets listed, render survives", pg.evaluate("()=>!!%s.sky.on" % C) and pg.evaluate("()=>document.querySelectorAll('[data-sky]').length") == 5)
    # bundle round trip
    pg.evaluate("()=>EdUI.edit(()=>{%s.masks=[EdM36.defMask({shape:'star',mode:'sub'})]})" % C)
    rt = pg.evaluate("async()=>{const u=await EdBundle.unpack(EdBundle.pack(EdUI.S.p,[]));const c=u.project.tracks[0].clips[0];return [c.masks[0].shape,c.masks[0].mode,c.sky.on]}")
    check("project file keeps masks and sky", rt == ["star", "sub", True], rt)
    check("no page errors", not errs, errs[:4]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
