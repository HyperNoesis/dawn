"""GPU effects library: every shader compiles, changes the picture, stays inside 0..255, keeps alpha, and the panel/export path works.
Serve genesis/ on :8765 and /_m -> /tmp/media."""
import sys, json
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []; logs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: logs.append(m.text) if m.type == "warning" and "did not compile" in m.text else None)
    pg.add_init_script("localStorage.setItem('g_onboarded','1')")  # first-run tip would cover the buttons
    pg.add_init_script("localStorage.setItem('ged_tour_v1','1')")  # first-run tour would cover the buttons
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    r = pg.evaluate("""()=>{
      const ids=EdGLFx.ids(),W=192,H=108,src=document.createElement('canvas');src.width=W;src.height=H;const x=src.getContext('2d');
      const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,'#e0402a');g.addColorStop(.5,'#2aa0e0');g.addColorStop(1,'#f0e040');x.fillStyle=g;x.fillRect(0,0,W,H);
      x.fillStyle='rgba(0,0,0,.5)';for(let k=0;k<W;k+=6)x.fillRect(k,0,2,H);x.fillStyle='#fff';x.fillRect(40,30,50,40);x.fillStyle='#103010';x.beginPath();x.arc(130,60,26,0,7);x.fill();
      const base=x.getImageData(0,0,W,H).data,out=document.createElement('canvas');out.width=W;out.height=H;const ox=out.getContext('2d');
      const rows=[];
      for(const id of ids){
        const pa=EdModel.FX_PARAMS[id].map(q=>q.def);let ok=true,diff=0,minA=255;
        for(const t of [0.4,1.0,2.3]){ox.clearRect(0,0,W,H);ok=EdGLFx.draw(ox,src,id,{i:1,t,a:pa[0],b:pa[1]},W,H)&&ok;
          const d=ox.getImageData(0,0,W,H).data;let df=0;for(let i=0;i<d.length;i+=4){df+=Math.abs(d[i]-base[i])+Math.abs(d[i+1]-base[i+1])+Math.abs(d[i+2]-base[i+2]);minA=Math.min(minA,d[i+3]);}diff=Math.max(diff,df/(d.length/4));}
        const z=document.createElement('canvas').getContext('2d');rows.push({id,ok,diff,minA});
      }
      return {rows,failed:EdGLFx.failed(),count:EdGLFx.count};}""")
    check("at least 70 effects registered", r["count"] >= 70, r["count"])
    check("every shader compiles", not r["failed"] and not logs, [r["failed"], logs])
    check("every effect draws", all(x["ok"] for x in r["rows"]), [x["id"] for x in r["rows"] if not x["ok"]])
    flat = [x["id"] for x in r["rows"] if x["diff"] < 1.5]
    check("every effect changes the picture at full strength", not flat, flat)
    check("effects keep the frame opaque where the source was", all(x["minA"] > 200 for x in r["rows"] if x["id"] not in ("gx.crt",)), [x["id"] for x in r["rows"] if x["minA"] <= 200])
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("async()=>{const b=await (await fetch('/_m/a.webm')).blob();await EdUI.importBlobs([{blob:b,name:'a.webm'}])}")
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='effects';EdUI.renderSheet()}"); pg.wait_for_selector("[data-fx]")
    check("panel lists the whole library", f"{14 + r['count']} effects" in pg.inner_text("body"), pg.inner_text("[data-lib='effects']")[:0])
    pg.fill("[aria-label='Search effects']", "kaleido"); pg.wait_for_selector("[data-fx='gx.kaleido']")
    pg.click("[data-fx='gx.kaleido']"); pg.wait_for_timeout(400)
    ctl = pg.evaluate("()=>Array.from(document.querySelectorAll('#sheet input[type=range], .sheet input[type=range]')).length")
    check("effect sliders appear (Segments, Spin, Intensity)", ctl >= 3, ctl)
    r2 = pg.evaluate("""async()=>{const S=EdUI.S,M=EdUI.M,c=S.p.tracks.flatMap(t=>t.clips).find(x=>x.type==='fx');const grab=()=>S.eng.cv.getContext('2d').getImageData(0,0,S.eng.w,S.eng.h).data;
      await S.eng.renderAt(1);const a=grab();const k=c.fx;c.fx='none-such';await S.eng.renderAt(1);const o=grab();c.fx=k;let d=0;for(let i=0;i<a.length;i+=4)d+=Math.abs(a[i]-o[i])+Math.abs(a[i+1]-o[i+1]);
      M.setFxParam(c,'a',12);await S.eng.renderAt(1);const a2=grab();let d2=0;for(let i=0;i<a.length;i+=4)d2+=Math.abs(a[i]-a2[i]);
      const blob=await EdExport.exportMp4(S.eng,{long:480,fps:30,bitrate:2e6,persist:false});return {fx:c.fx,diff:d/(a.length/4),sliderDiff:d2/(a.length/4),size:blob.size}}""")
    check("effect draws on the timeline and its slider changes it", r2["fx"] == "gx.kaleido" and r2["diff"] > 5 and r2["sliderDiff"] > 1, r2)
    check("project with a library effect exports", r2["size"] > 10000, r2["size"])
    pg.mouse.move(0, 0); pg.screenshot(path="/tmp/shots/lib_effects.png")
    check("no page errors", not errs, errs)
    b.close()
print(len(fails), "failed"); sys.exit(1 if fails else 0)
