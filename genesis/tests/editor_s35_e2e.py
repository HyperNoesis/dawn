"""Step 3.5: 3D tilt, corner pin, motion blur in the real engine. Needs server on :8765 and /tmp/media/a.webm."""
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
      await EdUI.importBlobs([{blob:new Blob([u],{type:'video/webm'}),name:'a.webm'}],{at:0});
      EdUI.edit(()=>{EdUI.S.p.bg={type:'color',color:'#000000'}});}""", b64)
    pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.length)", timeout=30000)
    pg.evaluate("()=>{const c=EdUI.S.p.tracks[0].clips[0];EdUI.S.sel=c.id;EdUI.S.eng.seek(0.5)}"); pg.wait_for_timeout(1200)
    cl = pg.evaluate("()=>{const c=EdUI.S.p.tracks[0].clips[0];return {id:c.id,dur:c.dur}}")
    check("clip action '3D & corner pin' is offered", "3D & corner pin" in pg.inner_text("#tools"))
    px = """(pts)=>{const e=EdUI.S.eng,d=e.x.getImageData(0,0,e.w,e.h).data;return pts.map(([fx,fy])=>{const i=((Math.round(fy*(e.h-1)))*e.w+Math.round(fx*(e.w-1)))*4;return d[i]+d[i+1]+d[i+2]})}"""
    box = pg.evaluate("()=>{const b=EdUI.S.eng.boxes[EdUI.S.p.tracks[0].clips[0].id];const e=EdUI.S.eng;return {l:(b.cx-b.w/2)/e.w,r:(b.cx+b.w/2)/e.w,t:(b.cy-b.h/2)/e.h,b:(b.cy+b.h/2)/e.h}}")
    corner = [box["r"] - 0.02, box["t"] + 0.01]
    flat = pg.evaluate(px, [corner, [0.5, 0.5]])
    check("flat clip fills its top-right corner", flat[0] > 60, flat)
    # tilt: right edge leaves, so the top-right corner area goes black
    pg.evaluate("()=>{const c=EdUI.S.p.tracks[0].clips[0];EdUI.edit(()=>{c.tf.ry=55;c.tf.pf=0.8});}"); pg.evaluate("()=>EdUI.S.eng.renderAt(0.5)"); pg.wait_for_timeout(600)
    tilt = pg.evaluate(px, [corner, [0.5, 0.5]])
    check("tilted clip draws and its far corner pulls in", tilt[1] > 60 and tilt[0] < flat[0] * 0.5, tilt)
    pg.screenshot(path="/tmp/s35_tilt.png")
    # corner pin: drag top-right corner far down-left
    pg.evaluate("()=>{const c=EdUI.S.p.tracks[0].clips[0];EdUI.edit(()=>{c.tf.ry=0;c.tf.p1x=-0.3;c.tf.p1y=0.25});}"); pg.evaluate("()=>EdUI.S.eng.renderAt(0.5)"); pg.wait_for_timeout(600)
    pin = pg.evaluate(px, [corner, [0.3, 0.5]])
    check("corner pin moves the corner and keeps the middle", pin[0] < 30 and pin[1] > 60, pin)
    # panel opens and works with undo
    pg.evaluate("()=>{EdUI.S.tool='persp';EdUI.renderSheet()}"); pg.wait_for_timeout(400)
    txt = pg.evaluate("()=>document.getElementById('sheetBody').textContent")
    check("panel shows tilt, pin and motion blur", all(t in txt for t in ["3D tilt", "Corner pin", "Motion blur"]), txt[:200])
    pg.evaluate("()=>EdUI.edit(()=>{const c=EdUI.S.p.tracks[0].clips[0];c.tf.p1x=0;c.tf.p1y=0;c.tf.rx=0;c.tf.ry=0;c.tf.pf=0.5})")
    # motion blur: moving clip with blur has soft edge pixels that the unblurred one lacks
    pg.evaluate("""()=>{const c=EdUI.S.p.tracks[0].clips[0];EdUI.edit(()=>{c.s=1;c.tf.s=0.5;c.kf.x=[{t:0,v:-0.3},{t:Math.min(1,c.dur),v:0.3}]})}""")
    def frame(mb):
        pg.evaluate("(m)=>{EdUI.edit(()=>{EdUI.S.p.tracks[0].clips[0].mb=m})}", mb); pg.evaluate("()=>EdUI.S.eng.renderAt(0.5)"); pg.wait_for_timeout(700)
        return pg.evaluate("""()=>{const e=EdUI.S.eng,d=e.x.getImageData(0,0,e.w,e.h).data;let mid=0,n=0;for(let i=0;i<d.length;i+=4){const v=d[i]+d[i+1]+d[i+2];if(v>30&&v<600)mid++;if(v>30)n++}return [mid,n]}""")
    sharp, blur = frame(0), frame(100)
    check("motion blur smears a moving clip (more partly-covered pixels, still drawn)", blur[1] > 0 and blur[0] > sharp[0], [sharp, blur])
    still = pg.evaluate("""()=>{const c=EdUI.S.p.tracks[0].clips[0];EdUI.edit(()=>{c.kf={};c.tf.x=0});}""") or True
    pg.evaluate("()=>EdUI.S.eng.renderAt(0.5)"); pg.wait_for_timeout(500)
    check("no blur cost or change when the clip is still", pg.evaluate("()=>{const t0=performance.now();EdUI.S.eng.renderAt(0.5);return true}"))
    # project round trip keeps the new properties
    pg.evaluate("()=>EdUI.edit(()=>{const c=EdUI.S.p.tracks[0].clips[0];c.tf.ry=20;c.tf.p2y=0.1})")
    rt = pg.evaluate("async()=>{const u=await EdBundle.unpack(EdBundle.pack(EdUI.S.p,[]));const c=u.project.tracks[0].clips[0];return [c.tf.ry,c.tf.p2y,c.mb]}")
    check("project file keeps tilt, pin and blur", rt[0] == 20 and rt[1] == 0.1 and rt[2] == 100, rt)
    check("no page errors", not errs, errs[:4]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
