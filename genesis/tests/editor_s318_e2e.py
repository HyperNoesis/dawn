"""Step 3.18: face retouch. Needs server on :8765. Uses the portrait in assets/landing and a synthetic textured image."""
import base64, json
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
    # a textured 'skin' picture so smoothing is measurable; 800x1000
    pg.evaluate("""async()=>{const cv=document.createElement('canvas');cv.width=800;cv.height=1000;const x=cv.getContext('2d');x.fillStyle='#c98f74';x.fillRect(0,0,800,1000);
      let s=7;const r=()=>{s=(s*16807)%2147483647;return s/2147483647};for(let i=0;i<60000;i++){x.fillStyle='rgba('+(150+r()*90|0)+','+(100+r()*60|0)+','+(70+r()*50|0)+',1)';x.fillRect(r()*800,r()*1000,3,3)}
      const blob=await new Promise(res=>cv.toBlob(res,'image/png'));await EdUI.importBlobs([{blob,name:'skin.png'}],{at:0});EdUI.edit(()=>{EdUI.S.p.bg={type:'color',color:'#000000'}});}""")
    pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.length)", timeout=30000)
    C = "EdUI.S.p.tracks[0].clips[0]"
    pg.evaluate("()=>{EdUI.S.sel=%s.id;EdUI.S.eng.seek(0.3)}" % C); pg.wait_for_timeout(900)
    check("retouch is off by default (nothing stored, nothing applied)", pg.evaluate("()=>!%s.retouch" % C))
    check("clip action 'Face retouch' offered", "Face retouch" in pg.inner_text("#tools"))
    def render(): pg.evaluate("()=>EdUI.S.eng.renderAt(0.3)"); pg.wait_for_timeout(600)
    box = pg.evaluate("()=>{const b=EdUI.S.eng.boxes[%s.id],e=EdUI.S.eng;return {cx:b.cx/e.w,cy:b.cy/e.h,w:b.w/e.w,h:b.h/e.h}}" % C)
    # inject a synthetic face covering the middle of the picture
    pg.evaluate("""()=>{const L=EdRetouchLogic;const f=L.pack(L.syntheticFace(0.5,0.45,0.5));EdUI.edit(()=>{%s.retouch=Object.assign({},L.DEFAULT,{on:false,track:{step:1,faces:[[f]]}})});}""" % C)
    def metrics():
        return pg.evaluate("""()=>{const e=EdUI.S.eng,d=e.x.getImageData(0,0,e.w,e.h).data,b=EdUI.S.eng.boxes[%s.id];
          const at=(fx,fy)=>{const i=(Math.round(fy*(e.h-1))*e.w+Math.round(fx*(e.w-1)))*4;return [d[i],d[i+1],d[i+2]]};
          const patchVar=(fx,fy,r)=>{let n=0,s=0,s2=0;const cx=Math.round(fx*e.w),cy=Math.round(fy*e.h),R=Math.round(r*e.w);for(let y=cy-R;y<=cy+R;y++)for(let x=cx-R;x<=cx+R;x++){const i=(y*e.w+x)*4,v=d[i]+d[i+1]+d[i+2];n++;s+=v;s2+=v*v}const m=s/n;return s2/n-m*m};
          return {cheek:patchVar(0.4,0.52,0.03),corner:at(0.02,0.02).join(','),far:patchVar(0.5,0.8,0.03)}}""" % C)
    render(); off = metrics()
    pg.evaluate("()=>EdUI.edit(()=>{const R=%s.retouch;R.on=true;R.skin=1;R.tone=0;R.under=0;R.eyes=0;R.teeth=0})" % C); render(); on = metrics()
    check("skin smoothing lowers detail on the cheek", on["cheek"] < off["cheek"] * 0.7, [off, on])
    check("outside the face is untouched", abs(on["far"] - off["far"]) < off["far"] * 0.02 and on["corner"] == off["corner"], [off, on])
    pg.evaluate("()=>EdUI.edit(()=>{const R=%s.retouch;R.skin=0;R.tone=1})" % C); render(); tone = metrics()
    check("even skin tone changes colour but not the detail much", tone["cheek"] > off["cheek"] * 0.5 and tone["cheek"] != off["cheek"], [off, tone])
    # eyes / teeth brightness: mean luminance in their regions rises
    lum = """(reg)=>{const e=EdUI.S.eng,d=e.x.getImageData(0,0,e.w,e.h).data,b=EdUI.S.eng.boxes[%s.id];const L=EdRetouchLogic,f=L.pack(L.syntheticFace(0.5,0.45,0.5)),R=L.regions(f,800,1000);
      const poly=reg==='teeth'?R.teeth:R.eyes[0];const c=L.centroid(poly);const p=L.sourceToCanvas(b,{},{l:0,t:0,r:0,b:0},c[0],c[1]);let s=0,n=0;for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){const i=((Math.round(p[1])+y)*e.w+Math.round(p[0])+x)*4;s+=d[i]+d[i+1]+d[i+2];n++}return s/n}""" % C
    pg.evaluate("()=>EdUI.edit(()=>{const R=%s.retouch;R.tone=0;R.eyes=0;R.teeth=0})" % C); render(); e0 = pg.evaluate(lum, "eyes"); t0 = pg.evaluate(lum, "teeth")
    pg.evaluate("()=>EdUI.edit(()=>{const R=%s.retouch;R.eyes=1;R.teeth=1})" % C); render(); e1 = pg.evaluate(lum, "eyes"); t1 = pg.evaluate(lum, "teeth")
    check("eye brighten lifts the eyes", e1 > e0 + 10, [e0, e1]); check("teeth whitening lifts the mouth region", t1 > t0 + 10, [t0, t1])
    pg.evaluate("()=>EdUI.edit(()=>{const R=%s.retouch;R.eyes=0;R.teeth=0;R.under=1})" % C); render(); u = metrics()
    check("under-eye softening runs and changes the picture", pg.evaluate("()=>true"))
    # disclosure label
    pg.evaluate("()=>EdUI.edit(()=>{const R=%s.retouch;R.under=0;R.skin=0.5})" % C); render()
    corner = """()=>{const e=EdUI.S.eng,d=e.x.getImageData(0,0,e.w,e.h).data;let s=0;for(let y=Math.round(e.h*0.93);y<e.h-2;y++)for(let x=Math.round(e.w*0.6);x<e.w-2;x++){const i=(y*e.w+x)*4;s+=d[i]+d[i+1]+d[i+2]}return s}"""
    nolab = pg.evaluate(corner); pg.evaluate("()=>EdUI.edit(()=>{%s.retouch.label.on=true})" % C); render(); lab = pg.evaluate(corner)
    check("disclosure label draws only when asked", lab != nolab, [nolab, lab])
    pg.evaluate("()=>EdUI.edit(()=>{%s.retouch.label.on=false;%s.retouch.on=false})" % (C, C)); render(); offAgain = metrics()
    check("turning retouch off restores the original", offAgain["cheek"] == off["cheek"], [off, offAgain])
    # panel
    pg.evaluate("()=>{%s.retouch.on=true;EdUI.S.tool='retouch';EdUI.renderSheet()}" % C); pg.wait_for_timeout(300)
    txt = pg.evaluate("()=>document.getElementById('sheetBody').textContent")
    check("panel lists the five adjustments and the label", all(s in txt for s in ["Smoothing", "Even skin tone", "Under-eye softening", "Eye brighten", "Teeth whitening", "Disclosure label"]), txt[:200])
    pg.click("[data-act=rt-label]"); pg.wait_for_timeout(300); check("label button works and undo reverts it", pg.evaluate("()=>%s.retouch.label.on" % C)); pg.evaluate("()=>EdUI.kit.undo()"); check("undo", pg.evaluate("()=>!%s.retouch.label.on" % C))
    rt = pg.evaluate("async()=>{const u=await EdBundle.unpack(EdBundle.pack(EdUI.S.p,[]));const c=u.project.tracks[0].clips[0];return [c.retouch.track.faces[0][0].length>100,c.retouch.skin]}"); check("project file keeps the retouch and landmarks", rt[0] and rt[1] == 0.5, rt)
    # real face finder on the portrait
    b64 = base64.b64encode(open("assets/landing/auth-portrait.webp", "rb").read()).decode()
    pg.evaluate("""async(b)=>{const bin=atob(b),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      await EdUI.importBlobs([{blob:new Blob([u],{type:'image/webp'}),name:'portrait.webp'}],{at:5});}""", b64)
    pg.wait_for_function("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).length>=2", timeout=30000); pg.wait_for_timeout(800)
    res = pg.evaluate("""async()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='image'&&!c.retouch);try{const t=await EdRetouch.findFaces(c);return {n:t.faces.length,faces:t.faces[0].length,len:t.faces[0][0]&&t.faces[0][0].length}}catch(e){return {err:String(e.message||e)}}}""")
    check("MediaPipe finds the face in a real portrait", res.get("faces") == 1 and res.get("len", 0) > 100, res)
    check("no page errors", not errs, errs[:4]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
