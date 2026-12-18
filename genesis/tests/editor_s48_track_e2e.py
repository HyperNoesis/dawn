"""Step 3.16 F503, sticker tracking in the real editor, phone width. Serve genesis/ on :8765 with /_m/ mapped to the media folder (tools/make-test-media.sh makes subj.webm).
Footage: an 80x80 pattern moving over still noise, centre x = 140 + 120 t, y = 180 + 40 sin(3 t) on a 640x360 frame."""
import math
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    ev = pg.evaluate
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])")
    ev("async()=>{const b=await (await fetch('/_m/subj.webm')).blob();await EdUI.importBlobs([{blob:b,name:'subj.webm'}])}")
    ev("""()=>{const U=EdUI,M=U.M;U.edit(()=>{const c=M.stickerClip(0,'\u2B50');c.dur=3;c.tf.x=-0.35;c.tf.y=-0.3;c.tf.s=1.4;M.addClip(U.S.p,c);U.S.sel=c.id;window.__id=c.id;});}""")
    check("a sticker clip gets a Follow button", pg.locator("#tools .tool:has-text('Follow')").count() == 1)
    pg.locator("#tools .tool:has-text('Follow')").click()
    pg.wait_for_selector("[data-act='track-open']")
    check("panel explains and offers Choose subject", "position keyframes" in pg.inner_text("#sheetBody"))
    check("no tracking before it is asked for", ev("()=>!EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.tracked||(c.kf&&c.kf.x&&c.kf.x.length)))"))
    pg.click("[data-act='track-open']"); pg.wait_for_selector("[data-track-mark]")
    pg.wait_for_function("()=>{const m=document.querySelector('[data-track-mark]');return m&&m.style.display==='block'}")
    mk = ev("()=>{const m=document.querySelector('[data-track-mark]'),c=document.querySelector('.mcard canvas');const a=m.getBoundingClientRect(),r=c.getBoundingClientRect();return {x:(a.x+a.width/2-r.x)/r.width,y:(a.y+a.height/2-r.y)/r.height}}")
    check("marker starts on the sticker, away from the subject", abs(mk["x"] - 0.15) < 0.03 and abs(mk["y"] - 0.2) < 0.03, mk)
    box = pg.locator(".mcard canvas").bounding_box()
    pg.mouse.click(box["x"] + box["width"] * 140 / 640, box["y"] + box["height"] * 0.5)
    mk = ev("()=>{const m=document.querySelector('[data-track-mark]'),c=document.querySelector('.mcard canvas');const a=m.getBoundingClientRect(),r=c.getBoundingClientRect();return {x:(a.x+a.width/2-r.x)/r.width,y:(a.y+a.height/2-r.y)/r.height}}")
    check("tapping the picture moves the marker to the subject", abs(mk["x"] - 140 / 640) < 0.02 and abs(mk["y"] - 0.5) < 0.02, mk)
    pg.screenshot(path="/tmp/shots/track_picker.png")
    pg.click("[data-size='m']")
    pg.click("[data-act='track-go']")
    pg.wait_for_selector("[data-track-mark]", state="detached", timeout=120000)
    r = ev("""()=>{const S=EdUI.S,M=EdUI.M,c=M.findClip(S.p,window.__id).c;const out=[];for(let lt=0.2;lt<=2.8;lt+=0.2)out.push([lt,M.propAt(c,'x',lt),M.propAt(c,'y',lt)]);
      return {keys:c.kf.x.length,tracked:c.tracked,out,hidden:S.p.tracks.map(t=>t.hidden||false),lin:c.kf.x.every(k=>k.e==='linear')}}""")
    asp = ev("()=>EdUI.S.eng.w/EdUI.S.eng.h")   # footage is 640 wide on a canvas of this shape, so up and down moves count for less
    worst = 0
    for lt, x, y in r["out"]:
        ex = -0.35 + 120 * lt / 640; ey = -0.3 + 40 * math.sin(3 * lt) / 640 * asp
        worst = max(worst, abs(x - ex), abs(y - ey))
    check("keyframes follow the subject within 1.5% of the frame", worst < 0.015, round(worst, 4))
    check("a handful of editable keyframes, not one per frame", 3 <= r["keys"] <= 30 and r["lin"], r["keys"])
    check("clip records that it is tracked", r["tracked"] and r["tracked"]["keys"] == r["keys"], r["tracked"])
    check("no track was left hidden", not any(r["hidden"]), r["hidden"])
    check("Follow panel now offers Remove tracking", pg.locator("[data-act='track-clear']").count() == 1)
    # end to end: the sticker really draws where the keyframes say, with the engine
    d = ev("""async()=>{const S=EdUI.S,M=EdUI.M,e=S.eng,c=M.findClip(S.p,window.__id),t=2.0;const grab=()=>e.cv.getContext('2d').getImageData(0,0,e.w,e.h).data;
      await e.renderAt(t);const a=grab();c.tr.hidden=true;await e.renderAt(t);const b=grab();c.tr.hidden=false;await e.renderAt(t);
      let x0=1e9,x1=-1,y0=1e9,y1=-1,n=0;for(let i=0;i<a.length;i+=4){if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>60){const p=i/4,x=p%e.w,y=(p/e.w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);n++}}
      return {cx:(x0+x1)/2/e.w,cy:(y0+y1)/2/e.h,n}}""")
    ex, ey = 0.15 + 240 / 640, 0.2 + 40 * math.sin(6) / 640 * asp
    check("the sticker draws on the moving subject in the preview", d["n"] > 200 and abs(d["cx"] - ex) < 0.03 and abs(d["cy"] - ey) < 0.04, {"got": d, "want": [round(ex, 3), round(ey, 3)]})
    pg.screenshot(path="/tmp/shots/track_after.png")
    # the clip is still a normal clip: split keeps the tracking, export works
    blob = ev("async()=>{const S=EdUI.S;const b=await EdExport.exportMp4(S.eng,{long:480,fps:30,bitrate:2e6,persist:false});return b.size}")
    check("project with a tracked sticker exports", blob > 20000, blob)
    # undo removes it in one step
    ev("()=>{EdUI.S.eng.pause&&EdUI.S.eng.pause()}")
    pg.click("#btnUndo"); pg.wait_for_timeout(300)
    u = ev("()=>{const c=EdUI.M.findClip(EdUI.S.p,window.__id).c;return {kx:!!(c.kf&&c.kf.x&&c.kf.x.length),tracked:!!c.tracked,x:c.tf.x}}")
    check("undo takes the tracking off in one step", not u["kx"] and not u["tracked"] and abs(u["x"] + 0.35) < 1e-6, u)
    pg.click("#btnRedo"); pg.wait_for_timeout(300)
    check("redo puts it back", ev("()=>!!EdUI.M.findClip(EdUI.S.p,window.__id).c.kf.x.length"))
    ev("()=>{EdUI.S.tool='track';EdUI.renderTools();EdUI.renderSheet()}"); pg.wait_for_selector("[data-act='track-clear']")
    pg.click("[data-act='track-clear']"); pg.wait_for_timeout(300)
    check("Remove tracking clears the keyframes", ev("()=>{const c=EdUI.M.findClip(EdUI.S.p,window.__id).c;return !(c.kf&&c.kf.x&&c.kf.x.length)&&!c.tracked}"))
    # cancel leaves the clip alone
    pg.click("[data-act='track-open']"); pg.wait_for_selector("[data-track-mark]"); pg.click(".mcard .mbtns .btn:has-text('Cancel')"); pg.wait_for_timeout(200)
    check("Cancel in the picker changes nothing", pg.locator("[data-track-mark]").count() == 0 and ev("()=>!EdUI.M.findClip(EdUI.S.p,window.__id).c.tracked"))
    # a flat spot is refused with a clear message, not followed
    ev("""async()=>{const U=EdUI,M=U.M,S=U.S;const cv=document.createElement('canvas');cv.width=640;cv.height=360;const x=cv.getContext('2d');x.fillStyle='#808080';x.fillRect(0,0,640,360);
      const blob=await new Promise(r=>cv.toBlob(r,'image/png'));window.__flat=blob;}""")
    ev("()=>{EdUI.S.p.tracks.forEach(t=>{if(t.kind==='main')t.hidden=false})}")
    f = ev("""async()=>{const S=EdUI.S,M=EdUI.M,main=M.mainTrack(S.p);main.clips.forEach(c=>{c.fit='fit'});
      // cover the footage with a grey picture so there is nothing to follow
      await EdUI.importBlobs([{blob:window.__flat,name:'flat.png'}]);
      const m=M.mainTrack(S.p).clips;const last=m[m.length-1];EdUI.edit(()=>{m.slice(0,-1).forEach(c=>{c.disabled=true});last.start=0;last.dur=4;});
      try{await EdTrack.run(window.__id,{pt:[0.3,0.5],size:'m',startT:0});return 'no error'}catch(e){return e.message}}""")
    check("a flat picture is refused with a plain message", "nothing to follow" in f.lower() or "detail" in f.lower(), f)
    check("no page errors", not errs, errs)
    b.close()
print("FAILS", fails)
raise SystemExit(1 if fails else 0)
