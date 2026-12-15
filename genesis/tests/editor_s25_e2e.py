"""Step 2.5 split screen and collage in the real editor (headless Chromium, phone size). Serve genesis/ on :8765."""
import sys, base64
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
COL = ["#ff0000", "#00ff00", "#0000ff", "#ffff00"]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    # four solid-colour photos of different shapes, all on the main track
    pg.evaluate("""async (cols)=>{
      const U=EdUI,M=U.M,S=U.S;
      for(let i=0;i<cols.length;i++){
        const cv=document.createElement('canvas'); cv.width=[400,300,200,500][i]; cv.height=[200,300,400,250][i]; const x=cv.getContext('2d'); x.fillStyle=cols[i]; x.fillRect(0,0,cv.width,cv.height);
        const img=new Image(); await new Promise(r=>{img.onload=r; img.src=cv.toDataURL()});
        const id='a'+i; S.eng.addAsset(id,{url:img.src,kind:'image',img,dur:0,w:cv.width,h:cv.height}); S.p.assets[id]={id,kind:'image',name:'c'+i,dur:0,w:cv.width,h:cv.height};
        M.addClip(S.p, M.newClip ? M.newClip({type:'image',assetId:id,dur:4}) : {id:'c'+i,type:'image',assetId:id,start:0,dur:4,vol:1,tf:{x:0,y:0,s:1,r:0,o:1},kf:{},adj:{},filter:{id:'none',k:100},tr:null,fit:'fit',blend:'source-over'}, {});
      }
      U.changed();
    }""", COL)
    n = pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).length"); check("four clips added", n == 4, n)
    pg.evaluate("()=>{const ids=EdUI.S.p.tracks.flatMap(t=>t.clips).map(c=>c.id);EdUI.S.multi=ids;EdUI.S.sel=ids[0];EdUI.S.tool='canvas';EdUI.renderSheet()}")
    pg.wait_for_selector("[data-layout='g2x2']"); txt = pg.inner_text("#sheetBody").lower()
    check("Split screen and Collage sections shown", "split screen" in txt and "collage grids" in txt)
    pg.click("[data-layout='g2x2']"); pg.wait_for_timeout(500)
    info = pg.evaluate("()=>{const cs=EdUI.S.p.tracks.flatMap(t=>t.clips);return {n:cs.length,starts:cs.map(c=>c.start),kinds:EdUI.S.p.tracks.map(t=>t.kind+':'+t.clips.length)}}")
    check("all four clips start together on separate lanes", len(set(round(s, 2) for s in info["starts"])) == 1, info)
    pg.evaluate("()=>{EdUI.S.eng.t=1;EdUI.S.eng.refresh()}"); pg.wait_for_timeout(500)
    # sample the middle of each quarter of the canvas
    px = pg.evaluate("()=>{const e=EdUI.S.eng,x=e.cv.getContext('2d'),W=e.w,H=e.h,g=(a,b)=>Array.from(x.getImageData(Math.round(a*W),Math.round(b*H),1,1).data).slice(0,3);return [g(.25,.25),g(.75,.25),g(.25,.75),g(.75,.75)]}")
    want = [(255,0,0),(0,255,0),(0,0,255),(255,255,0)]
    ok = all(all(abs(a-b) < 40 for a, b in zip(px[i], want[i])) for i in range(4))
    check("each quarter of the canvas shows its own clip's colour (fills the cell)", ok, px)
    gap = pg.evaluate("()=>{const e=EdUI.S.eng,x=e.cv.getContext('2d'),W=e.w,H=e.h;return Array.from(x.getImageData(Math.round(W/2),Math.round(H/2),1,1).data).slice(0,3)}")
    check("the gap between cells is not a full-strength clip colour", max(gap) < 200, gap)
    # undo puts everything back in one step
    pg.evaluate("()=>{const U=EdUI,s=U.S.hist.undo(U.M.snap(U.S.p));if(s){U.M.restore(U.S.p,s);U.changed();}}"); pg.wait_for_timeout(300)
    r = pg.evaluate("()=>({s:EdUI.S.p.tracks.flatMap(t=>t.clips).map(c=>c.tf.s),k:EdUI.S.p.tracks.map(t=>t.kind+':'+t.clips.length)})")
    check("one undo puts every clip back (scale 1, one lane)", all(abs(v - 1) < 1e-6 for v in r["s"]) and r["k"] == ["main:4"], r)
    # side by side with two clips; Show all keeps the picture shape
    pg.evaluate("()=>{const ids=EdUI.S.p.tracks.flatMap(t=>t.clips).map(c=>c.id).slice(0,2);window.__ids=ids;EdUI.S.multi=ids;EdUI.S.sel=ids[0];EdUI.S.tool='canvas';EdUI.renderSheet()}")
    pg.wait_for_selector("[data-layout='lr']"); pg.click("[data-mode='fit']"); pg.click("[data-layout='lr']"); pg.wait_for_timeout(400)
    r = pg.evaluate("()=>window.__ids.map(id=>EdUI.M.findClip(EdUI.S.p,id).c).map(c=>({x:c.tf.x,fit:c.fit,crop:c.crop||{}}))")
    check("side by side puts the clips left and right", r[0]["x"] < -0.1 and r[1]["x"] > 0.1, r)
    check("Show all leaves the picture uncropped", all(not any(v for v in c["crop"].values()) for c in r), r)
    check("no console errors", not errs, errs)
    b.close()
print("FAILED:", fails) if fails else print("all s25 checks passed"); sys.exit(1 if fails else 0)
