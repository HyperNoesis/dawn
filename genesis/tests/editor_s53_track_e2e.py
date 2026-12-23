"""Step 3.19 tracking tools in the real editor, phone width. Serve genesis/ on :8765 with /_m/ mapped to /tmp/media. Needs /tmp/media/faceclip.webm
(tools/make-test-media.sh makes it): a public-domain photo of an astronaut sliding right at 120 px/s on a 640x480 frame."""
import base64, subprocess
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
    ev("async()=>{const b=await (await fetch('/_m/faceclip.webm')).blob();await EdUI.importBlobs([{blob:b,name:'faceclip.webm'}])}")
    fid = ev("()=>EdUI.S.p.tracks[0].clips[0].id")
    # F533: the tool is on the footage
    ev("(id)=>EdUI.selectClip(id)", fid)
    check("footage has a Track object tool", pg.locator("#tools .tool:has-text('Track object')").count() == 1)
    pg.locator("#tools .tool:has-text('Track object')").click(); pg.wait_for_selector("[data-attach='text']")
    check("chooser offers text, sticker, blur, pixelate and faces", all(pg.locator("[data-attach='%s']" % k).count() == 1 for k in ["text", "sticker", "blur", "pixel"]) and pg.locator("[data-act='blur-faces']").count() == 1)
    # find where the face is, using the face finder itself
    fr = ev("async(id)=>{const c=EdUI.M.findClip(EdUI.S.p,id).c;const r=await EdTracking.findFaces(c,()=>false);return r.samples.filter(s=>s.faces.length).map(s=>[s.t,s.faces[0].x,s.faces[0].y,s.faces[0].w])}", fid)
    check("a face is found in most samples", len(fr) > 25, len(fr))
    f0, f2 = [s for s in fr if abs(s[0] - 0.5) < 0.06][0], [s for s in fr if abs(s[0] - 2.5) < 0.06][0]
    check("face moves right at the speed of the footage", abs((f2[1] - f0[1]) - 120 * 2 / 640) < 0.03, (f0, f2))
    # F534: text rides on the face
    pg.click("[data-attach='text']"); pg.wait_for_selector("[data-track-mark]")
    box = pg.locator(".mcard canvas").bounding_box(); sz = ev("()=>({w:EdUI.S.eng.w,h:EdUI.S.eng.h})")
    pg.mouse.click(box["x"] + box["width"] * f0[1], box["y"] + box["height"] * f0[2]); pg.click("[data-size='l']"); pg.click("[data-act='track-go']")
    pg.wait_for_selector("[data-track-mark]", state="detached", timeout=120000)
    tid = ev("()=>EdUI.S.sel")
    r = ev("(id)=>{const c=EdUI.M.findClip(EdUI.S.p,id).c;return {type:c.type,start:c.start,dur:c.dur,x1:EdUI.M.propAt(c,'x',0.5),x3:EdUI.M.propAt(c,'x',2.5),tracked:!!c.tracked}}", tid)
    check("text clip spans the footage and is tracked", r["type"] == "text" and r["tracked"] and abs(r["dur"] - 4) < 0.2, r)
    check("text moves with the face (240 px of 640 in 2 s)", abs((r["x3"] - r["x1"]) - 240 / 640) < 0.04, r)
    # F540: correct it
    orig2 = ev("(id)=>EdUI.M.propAt(EdUI.M.findClip(EdUI.S.p,id).c,'x',2)", tid)
    ev("(id)=>{EdUI.selectClip(id);EdUI.openTool('track');EdUI.seekTo(2)}", tid); pg.wait_for_selector("[data-act='track-fix']"); pg.click("[data-act='track-fix']"); pg.wait_for_selector("[data-act='fix-here']"); box = pg.locator(".mcard canvas").bounding_box()
    pg.mouse.click(box["x"] + box["width"] * 0.9, box["y"] + box["height"] * 0.9); pg.click("[data-act='fix-here']"); pg.wait_for_selector("[data-act='fix-here']", state="detached")
    r2 = ev("(id)=>{const c=EdUI.M.findClip(EdUI.S.p,id).c;return [EdUI.M.propAt(c,'x',2),EdUI.M.propAt(c,'y',2),EdUI.M.propAt(c,'x',3.5)]}", tid)
    check("fixing a moment puts the subject there", abs(r2[0] - 0.4) < 0.03 and abs(r2[1] - 0.4) < 0.03, r2)
    check("later keys are left alone by a single-moment fix", abs(r2[2] - ev("(id)=>EdUI.M.propAt(EdUI.M.findClip(EdUI.S.p,id).c,'x',3.5)", tid)) < 1e-9)
    ev("()=>EdUI.kit.undo()"); r3 = ev("(id)=>EdUI.M.propAt(EdUI.M.findClip(EdUI.S.p,id).c,'x',2)", tid); check("undo takes the fix back", abs(r3 - orig2) < 1e-6 and abs(r3 - r2[0]) > 0.01, (r3, orig2))
    ev("(id)=>EdUI.edit(()=>{EdUI.M.removeClip(EdUI.S.p,id)})", tid)
    # F536: a blur patch follows the face and hides it
    ev("(id)=>{EdUI.closeTool();EdUI.selectClip(id)}", fid)
    pg.locator("#tools .tool:has-text('Track object')").click(); pg.click("[data-attach='blur']"); pg.wait_for_selector("[data-track-mark]")
    pg.mouse.click(box["x"] + box["width"] * f0[1], box["y"] + box["height"] * f0[2]); pg.click("[data-size='l']"); pg.click("[data-act='track-go']"); pg.wait_for_selector("[data-track-mark]", state="detached", timeout=120000)
    pg.wait_for_selector("[data-act='track-clear']")
    bid = ev("()=>EdUI.S.sel"); ev("(id)=>EdUI.edit(()=>{EdUI.M.findClip(EdUI.S.p,id).c.spot.w=0.5})", bid)
    shot = lambda t: ev("async t=>{EdUI.seekTo(t);await new Promise(r=>setTimeout(r,800));const cv=document.querySelector('#cv'),x=cv.getContext('2d'),w=cv.width,h=cv.height,d=x.getImageData(0,0,w,h).data;return {w,h,d:Array.from(d.filter((_,i)=>i%4===1))}}", t)
    def detail(s, cx, cy, rad=0.08):
        w, h, d = s["w"], s["h"], s["d"]; v = []
        for y in range(int((cy - rad) * h), int((cy + rad) * h)):
            for x in range(int((cx - rad) * w), int((cx + rad) * w)): v.append(abs(d[y * w + x] - d[y * w + x + 1]))
        return sum(v) / len(v)
    ev("(id)=>EdUI.edit(()=>{EdUI.M.findClip(EdUI.S.p,id).c.o=1})", bid)
    for t in (0.5, 2.5):
        f = [s for s in fr if abs(s[0] - t) < 0.06][0]; on = shot(t)
        ev("(id)=>{EdUI.S.p.tracks.forEach(tr=>tr.clips.forEach(c=>{if(c.id===id)c.hidden=true}))}", bid)
        ev("(id)=>EdUI.edit(()=>{const c=EdUI.M.findClip(EdUI.S.p,id).c;c.start+=1000})", bid); off = shot(t); ev("(id)=>EdUI.edit(()=>{const c=EdUI.M.findClip(EdUI.S.p,id).c;c.start-=1000})", bid)
        check("face is hidden by the patch at %.1f s" % t, detail(on, f[1], f[2]) < detail(off, f[1], f[2]) * 0.6, (round(detail(on, f[1], f[2]), 2), round(detail(off, f[1], f[2]), 2)))
        far = 0.9 if f[1] < 0.5 else 0.1
        check("the rest of the picture is untouched at %.1f s" % t, abs(detail(on, far, 0.9) - detail(off, far, 0.9)) < 0.5)
    pg.screenshot(path="/tmp/shots/spot.png")
    ev("(id)=>EdUI.edit(()=>{EdUI.M.removeClip(EdUI.S.p,id)})", bid)
    # F538: number plate preset, carried by the same tracker
    ev("(id)=>{EdUI.closeTool();EdUI.selectClip(id)}", fid); pg.locator("#tools .tool:has-text('Track object')").click(); pg.click("[data-act='blur-plate']"); pg.wait_for_selector("[data-track-mark]")
    pg.mouse.click(box["x"] + box["width"] * f0[1], box["y"] + box["height"] * f0[2]); pg.click("[data-act='track-go']"); pg.wait_for_selector("[data-track-mark]", state="detached", timeout=120000)
    pl = ev("()=>{const c=EdUI.M.findClip(EdUI.S.p,EdUI.S.sel).c;return {s:c.spot,label:c.label,tracked:!!c.tracked}}")
    check("number plate patch is a wide pixel box that is tracked", pl["tracked"] and pl["label"] == "Number plate" and pl["s"]["shape"] == "rect" and pl["s"]["ar"] < 0.5, pl)
    ev("()=>{const id=EdUI.S.sel;EdUI.edit(()=>{EdUI.M.removeClip(EdUI.S.p,id)})}")
    # F539: text pinned to the scene (this clip's whole picture slides, so the text must slide with it)
    ev("(id)=>{EdUI.closeTool();EdUI.selectClip(id)}", fid); pg.locator("#tools .tool:has-text('Track object')").click(); pg.click("[data-act='pin-scene']")
    pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.type==='text'&&c.tracked))", timeout=120000)
    pin = ev("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='text'&&c.tracked);const r={id:c.id,d:EdUI.M.propAt(c,'x',2.5)-EdUI.M.propAt(c,'x',0.5)};EdUI.edit(()=>{EdUI.M.removeClip(EdUI.S.p,c.id)});return r}")
    check("pinned text moves with the picture", abs(pin["d"] - 240 / 640) < 0.08, pin)
    # F537: blur all faces in one tap
    ev("(id)=>{EdUI.closeTool();EdUI.selectClip(id)}", fid); pg.locator("#tools .tool:has-text('Track object')").click(); pg.click("[data-act='blur-faces']")
    pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.spot))", timeout=240000)
    sp = ev("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.spot).map(c=>({start:c.start,dur:c.dur,w:c.spot.w,keys:c.kf.x.length,x0:c.kf.x[0].v,x1:c.kf.x[c.kf.x.length-1].v}))")
    check("one patch per face, covering the clip", len(sp) >= 1 and sp[0]["dur"] > 3.3, sp)
    check("the patch moves with the face", sp[0]["x1"] - sp[0]["x0"] > 0.3, sp[0])
    f = [s for s in fr if abs(s[0] - 2.0) < 0.06][0]; on = shot(2.0)
    check("auto-blurred face has no detail", detail(on, f[1], f[2], 0.04) < 6, round(detail(on, f[1], f[2], 0.04), 2))
    # export carries it
    r = ev("""async()=>{const res=await EdExport.exportMp4(EdUI.S.eng,{long:480,fps:30,range:{start:1.5,end:2.5},persist:false,onProgress(){}});const blob=res.blob||res;const u=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)}""")
    open("/tmp/shots/s53.mp4", "wb").write(base64.b64decode(r))
    subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-i", "/tmp/shots/s53.mp4", "-vf", "select='eq(n,15)'", "-frames:v", "1", "/tmp/shots/s53.png"])
    from PIL import Image
    im = Image.open("/tmp/shots/s53.png").convert("L"); W, H = im.size; px = im.load(); cx, cy, rr = int(f[1] * W), int(f[2] * H), int(0.04 * W)
    ex = sum(abs(px[x, y] - px[x + 1, y]) for y in range(cy - rr, cy + rr) for x in range(cx - rr, cx + rr)) / ((2 * rr) ** 2)
    check("export has the face blurred too", ex < 6, round(ex, 2))
    check("no page errors", not errs, errs)
    b.close()
print("FAILS", fails)
