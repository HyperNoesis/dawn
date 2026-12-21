"""B26: Studio-grade cutout on the GPU service, through the real editor UI (headless Chromium, phone width).
Needs: static server on :8765 with _m -> media folder, and three stand-ins from tests/gpu_standin_server.py:
  :8801 token tok123 (works)   :8802 token other (rejects our token)   :8803 FAIL=1 (every job fails)
The stand-in runs the real gpu/export_api.py; only the renderer is faked (a soft white disc moving across a black grey video)."""
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, "" if ok else i)
    if not ok: fails.append(n)
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}); ctx.add_init_script(INIT)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); ev = pg.evaluate
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])")
    ev("async()=>{const b=await (await fetch('/_m/a.webm')).blob();await EdUI.importBlobs([{blob:b,name:'a.webm'}])}"); pg.wait_for_selector(".clip.t-video", timeout=30000)
    cid = ev("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='video').id"); aid = ev("(id)=>EdUI.M.findClip(EdUI.S.p,id).c.assetId", cid)
    open_panel = lambda: (ev("(id)=>{EdUI.selectClip(null);EdUI.selectClip(id);EdUI.openTool('key')}", cid), pg.wait_for_selector("button:has-text('Remove background'), button:has-text('Redo cutout')"))
    # 1. no service set up -> the option is not offered
    open_panel(); check("no service set: GPU option is not offered", pg.locator("[data-a='gpu-cutout']").count() == 0)
    # 1b. connect on the device: a plain http address is refused, a good one is kept
    pg.click("[data-a='gpu-connect']"); pg.fill("input[aria-label='Service address']", "http://example.com"); pg.click("[data-a='gpu-save']"); check("insecure address refused", "starts with https" in pg.inner_text("body"))
    pg.fill("input[aria-label='Service address']", "http://127.0.0.1:8801"); pg.fill("input[aria-label='Service password']", "tok123"); pg.click("[data-a='gpu-save']"); pg.wait_for_selector("[data-a='gpu-cutout']")
    check("connecting on the device offers the GPU option", True)
    ev("()=>EdGpuCutout.connect('')")
    # 2. service set -> offered
    ev("()=>{VS.config.renderRelayUrl='http://127.0.0.1:8801';VS.config.renderRelayToken='tok123'}"); open_panel()
    check("service set: Studio quality (GPU) is offered", pg.locator("[data-a='gpu-cutout']").count() == 1)
    # 3. declining the consent sends nothing
    reqs = []; pg.on("request", lambda r: reqs.append(r.method + " " + r.url) if ":880" in r.url else None)
    pg.click("[data-a='gpu-cutout']"); pg.wait_for_selector(".modal, .mcard"); check("asks before sending, says what is sent", "sent to your Genesis GPU service" in pg.inner_text("body") and "deletes your original" in pg.inner_text("body"))
    pg.click("button:has-text('Cancel')"); pg.wait_for_timeout(300)
    check("declining sends nothing", not any(r.startswith("POST") for r in reqs), reqs)
    # 4. happy path
    pg.click("[data-a='gpu-cutout']"); pg.wait_for_selector(".modal, .mcard"); pg.click(".mbtns button:has-text('Send')")
    pg.wait_for_function("document.body.innerText.includes('Cutting out on the GPU') || document.body.innerText.includes('Waiting for a GPU')", timeout=15000)
    check("shows progress while the GPU works", True)
    pg.wait_for_function("(a)=>{const r=EdCutout.get(a);return r&&r.gpu}", arg=aid, timeout=90000)
    pg.wait_for_function("(id)=>!!EdUI.M.findClip(EdUI.S.p,id).c.cutout", arg=cid, timeout=15000)  # switched on once the record is saved
    rec = ev("(a)=>{const r=EdCutout.get(a);return {q:r.q,n:r.frames.length,w:r.w,h:r.h,gpu:r.gpu,on:!!EdUI.M.findClip(EdUI.S.p,'%s').c.cutout}}" % cid, aid)
    check("preview matte recorded from the GPU result (%s)" % rec, rec["gpu"] and rec["q"] == 3 and rec["n"] >= 40 and rec["on"], rec)
    pg.wait_for_selector("text=Studio quality (GPU)")
    # where is the matte? the stand-in disc is centred at x = W/2 + 0.25*W*sin(2t), y = H/2, radius 0.3*H
    def centroid(t):
        return ev("""(a)=>{const m=EdCutout.matteAt(a,%f);if(!m)return null;const f=m.f,r=m.rec,al=f.a||EdCutout.rleDecode(f.z,r.w*r.h);let sx=0,sy=0,n=0,sum=0;for(let y=0;y<r.h;y++)for(let x=0;x<r.w;x++){const v=al[y*r.w+x];if(v>127){sx+=x;sy+=y;n++}sum+=v}return {cx:sx/n/r.w,cy:sy/n/r.h,area:n/(r.w*r.h)}}""" % t, aid)
    import math
    for t in (0.5, 1.5, 2.5):
        c = centroid(t); ex = 0.5 + 0.25 * math.sin(2 * t)
        check("matte at %.1fs sits on the disc (x %.2f vs %.2f)" % (t, c["cx"], ex) if c else "matte at %.1fs exists" % t, bool(c) and abs(c["cx"] - ex) < 0.04 and abs(c["cy"] - 0.5) < 0.04, c)
    # 5. export reads the kept full-size alpha video, frame exact
    r = ev("""async(cid)=>{const eng=EdUI.S.eng,c=EdUI.M.findClip(EdUI.S.p,cid).c,cut=await EdExport.openCutouts(eng,()=>{});
      const out=[];for(const t of [0.5,1.5,2.5]){await cut.before(t);const s=eng._src(c,t),cv=eng.exportMatte(c,s),d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let sx=0,n=0;for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++){if(d[(y*cv.width+x)*4+3]>127){sx+=x;n++}}out.push({w:cv.width,cx:sx/n/cv.width})}
      const g=cut.gpuClips;cut.close();return {g,out}}""", cid)
    check("export uses the GPU alpha video for this clip", r["g"] == 1, r)
    sw = ev("(id)=>EdUI.S.eng._src(EdUI.M.findClip(EdUI.S.p,id).c,1).videoWidth", cid)
    check("export matte has the full size of the clip (%d px; preview is capped at 640)" % r["out"][0]["w"], r["out"][0]["w"] == sw and rec["w"] <= 640, (r, sw))
    check("export matte is frame exact", all(abs(o["cx"] - (0.5 + 0.25 * math.sin(2 * t))) < 0.02 for o, t in zip(r["out"], (0.5, 1.5, 2.5))), r)
    # 5b. a real export: the exported video shows the picture only inside the GPU matte
    import subprocess, os
    ev("()=>{const p=EdUI.S.p;p.ratio='16:9';p.bg={type:'color',color:'#000000'};EdUI.changed()}")  # plain black behind the cutout, so only the matted picture is lit
    ev("EdUI.openExport()"); pg.wait_for_selector("[data-ctl='ex219']"); pg.wait_for_timeout(600); pg.click(".mbtns button:has-text('Export')")
    pg.wait_for_selector("a:has-text('Save to device')", timeout=280000)
    with pg.expect_download() as d: pg.click("a:has-text('Save to device')")
    out = "/tmp/shots/b26_export.mp4"; d.value.save_as(out)
    def px(t):
        raw = subprocess.check_output(["ffmpeg", "-v", "error", "-ss", str(t), "-i", out, "-frames:v", "1", "-vf", "scale=160:90,format=gray", "-f", "rawvideo", "-"]); return raw
    for t in (0.5, 1.5, 2.5):
        g = px(t); W, H = 160, 90; xs = [x for y in range(H) for x in range(W) if g[y * W + x] > 40]; cx = sum(xs) / max(1, len(xs)) / W
        check("export frame at %.1fs: picture only where the matte is (centre %.2f vs %.2f, %d%% lit)" % (t, cx, 0.5 + 0.25 * math.sin(2 * t), 100 * len(xs) // (W * H)), len(xs) > 0.05 * W * H and abs(cx - (0.5 + 0.25 * math.sin(2 * t))) < 0.06 and len(xs) < 0.6 * W * H, (cx, len(xs)))
    ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # 6. cancel mid-way leaves the project exactly as it was
    before = ev("(a)=>JSON.stringify(EdCutout.get(a).frames.length)", aid); ev("(a)=>EdCutout.drop(a)", aid); ev("(id)=>{EdUI.M.findClip(EdUI.S.p,id).c.cutout=null}", cid); ev("(a)=>EdGpuCutout.drop(a)", aid)
    open_panel(); pg.click("[data-a='gpu-cutout']"); pg.wait_for_selector(".mbtns button:has-text('Send')"); pg.click(".mbtns button:has-text('Send')"); pg.wait_for_selector("[data-a='gpu-cutout']:has-text('Cancel')"); pg.wait_for_timeout(600)
    pg.click("[data-a='gpu-cutout']"); pg.wait_for_function("document.body.innerText.includes('Cancelled. Nothing changed.')", timeout=10000)
    check("cancel: says nothing changed, no matte stored, cutout not switched on", ev("(a)=>!EdCutout.get(a)", aid) and not ev("(id)=>!!EdUI.M.findClip(EdUI.S.p,id).c.cutout", cid))
    # 7. the service refuses our token
    ev("()=>{VS.config.renderRelayUrl='http://127.0.0.1:8802'}"); open_panel(); pg.click("[data-a='gpu-cutout']"); pg.wait_for_selector(".mbtns button:has-text('Send')"); pg.click(".mbtns button:has-text('Send')")
    pg.wait_for_function("document.body.innerText.includes('did not accept this device')", timeout=15000)
    check("wrong token: plain message, nothing changed", ev("(a)=>!EdCutout.get(a)", aid))
    # 8. the GPU job fails
    ev("()=>{VS.config.renderRelayUrl='http://127.0.0.1:8803'}"); open_panel(); pg.click("[data-a='gpu-cutout']"); pg.wait_for_selector(".mbtns button:has-text('Send')"); pg.click(".mbtns button:has-text('Send')")
    pg.wait_for_function("document.body.innerText.includes('GPU cutout failed') && document.body.innerText.includes('out of memory')", timeout=30000)
    check("GPU failure: reason shown, nothing changed", ev("(a)=>!EdCutout.get(a)", aid) and "Nothing changed" in pg.inner_text("body"))
    # 9. service down
    ev("()=>{VS.config.renderRelayUrl='http://127.0.0.1:8899'}"); open_panel(); pg.click("[data-a='gpu-cutout']"); pg.wait_for_selector(".mbtns button:has-text('Send')"); pg.click(".mbtns button:has-text('Send')")
    pg.wait_for_function("document.body.innerText.includes('Could not reach the GPU service')", timeout=15000)
    check("service unreachable: says so, the on-device cutout still works", ev("(a)=>!EdCutout.get(a)", aid) and pg.locator("button:has-text('Remove background')").count() == 1)
    check("no page errors", not errs, errs)
    pg.screenshot(path="/tmp/shots/b26.png"); b.close()
print("FAILS", fails)
raise SystemExit(1 if fails else 0)
