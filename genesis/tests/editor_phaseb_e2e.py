"""Phase B items 6-9 in a real browser: version history, templates, GPU LUT grading, Whisper caption placement (injected transcriber), resumable MP4 export.
Needs: python playwright + chromium, ffmpeg, and `python3 -m http.server 8765` in genesis/. Set CHROMIUM=/path/to/chrome if playwright's browser is not installed."""
import os, sys, subprocess, base64
from playwright.sync_api import sync_playwright
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append(m)
os.makedirs("/tmp/media", exist_ok=True)
for n, hz, d in (("t.webm", 440, 7), ("t2.webm", 330, 5)):
    if not os.path.exists("/tmp/media/" + n):
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=%d" % d, "-f", "lavfi", "-i", "sine=frequency=%d:duration=%d" % (hz, d), "-c:v", "libvpx", "-b:v", "1M", "-c:a", "libvorbis", "/tmp/media/" + n], check=True)
def start(b):
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE " + m.text) if m.type == "error" and "404" not in m.text and "ERR_" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload(); pg.wait_for_selector("#btnTpl")
    return pg
def add(pg, files):
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("text=Choose photos, videos or audio")
    fc.value.set_files(files)
def name_ok(pg):
    pg.wait_for_selector(".modal input"); pg.wait_for_timeout(200); pg.keyboard.press("Enter")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None, args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], headless=True)
    pg = start(b); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    add(pg, ["/tmp/media/t.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(800)
    # --- LUT grading (GPU, switching looks must not corrupt the lookup table; GPU matches the CPU reference)
    pg.click(".clip.t-video"); pg.click(".tool:has-text('Filters')"); pg.wait_for_selector("[data-lut]")
    def shot():
        return pg.evaluate("""async()=>{const e=EdUI.S.eng;await e.renderAt(1);const x=e.cv.getContext('2d').getImageData(0,0,e.cv.width,e.cv.height).data;let s=[0,0,0];for(let i=0;i<x.length;i+=4){s[0]+=x[i];s[1]+=x[i+1];s[2]+=x[i+2];}return {s,path:e.lutPath};}""")
    base = shot(); pg.click("[data-lut='b:teal-orange']"); pg.wait_for_timeout(300); a = shot()
    ok(a["path"] in ("gpu", "cpu") and a["s"] != base["s"], "LUT changes the frame (%s)" % a["path"])
    pg.click("[data-lut='b:noir2']"); pg.wait_for_timeout(300); shot(); pg.click("[data-lut='b:teal-orange']"); pg.wait_for_timeout(300)
    ok(shot()["s"] == a["s"], "switching looks and back gives identical pixels")
    d = pg.evaluate("""()=>{const W=64,H=48,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,'#f00');g.addColorStop(.5,'#2a8');g.addColorStop(1,'#33f');x.fillStyle=g;x.fillRect(0,0,W,H);let worst=0;for(const id of ['teal-orange','noir2','film']){const lut=EdGpu.builtin(id),cpu=EdGpu.applyCPU(new Uint8ClampedArray(x.getImageData(0,0,W,H).data),lut,1),out=EdGpu.gradeGL(c,lut,1);if(!out)return -1;const t=document.createElement('canvas');t.width=W;t.height=H;const tx=t.getContext('2d');tx.drawImage(out,0,0);const gp=tx.getImageData(0,0,W,H).data;for(let i=0;i<gp.length;i++)worst=Math.max(worst,Math.abs(gp[i]-cpu[i]));}return worst;}""")
    ok(d == -1 or d <= 3, "GPU matches CPU reference (max diff %s%s)" % (d, ", WebGL unavailable" if d == -1 else ""))
    # --- versions
    pg.click('#btnHist'); pg.wait_for_selector(".vlist"); pg.click("[data-act='save-version']")
    pg.wait_for_selector(".modal input"); pg.locator(".modal input").fill("Saved Phase B version"); pg.locator(".modal .btn.key").last.click()
    pg.wait_for_function("""async()=>document.querySelectorAll('.modal').length===0&&(await EdStore.listVersions(EdUI.S.p.id)).some(v=>v.label==='Saved Phase B version'&&v.dur>5)""", timeout=10000)
    ok(pg.locator(".modal").count() == 0, "Save version resolves and closes")
    pg.evaluate("()=>EdUI.edit(()=>{EdUI.M.removeClip(EdUI.S.p,EdUI.S.p.tracks[0].clips[0].id)})"); ok(pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)") == 0, "clip removed")
    pg.click('#btnHist'); pg.locator(".vrow").filter(has_text="Saved Phase B version").locator("[data-act='restore']").click()
    pg.wait_for_function("()=>EdUI.M.duration(EdUI.S.p)>5", timeout=10000)
    ok(pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)") > 5, "Restore brings the clip back")
    # --- captions (transcriber injected; the Whisper model itself needs the network)
    pg.evaluate("""()=>EdCaptions.setTranscriber(async()=>({words:[{text:'Hello',start:0.2,end:0.6},{text:'there',start:0.7,end:1.1},{text:'my',start:1.2,end:1.4},{text:'friend.',start:1.5,end:2.0},{text:'Next',start:3.5,end:3.9},{text:'line',start:4.0,end:4.5}],device:'test',segmentsOnly:false}))""")
    pg.evaluate("()=>EdUI.openTool('captions')"); pg.click("[data-act='run-captions']"); pg.wait_for_timeout(1500)
    ok(pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.cap).length") >= 2, "captions placed as text clips")
    # --- resumable export: pause after the first saved segment, resume, check the file
    pg.evaluate("()=>EdUI.closeTool()"); pg.click("#btnExport"); pg.wait_for_selector(".chip")
    pg.locator(".modal .chip:text-is('540p')").click(); pg.locator(".modal .chip:text-is('24')").click(); pg.locator(".modal .btn.key:has-text('Export')").click(); pg.wait_for_selector("[data-act='pause']")
    for _ in range(240):
        if pg.evaluate("()=>EdStore.getJob('job_'+EdUI.S.p.id).then(j=>!!(j&&j.segs>=1))"): break
        pg.wait_for_timeout(250)
    pg.click("[data-act='pause']"); pg.wait_for_timeout(1500)
    ok(pg.evaluate("()=>EdStore.getJob('job_'+EdUI.S.p.id).then(j=>!!j&&j.segs>=1)"), "paused export keeps its encoded segments")
    pg.click("#btnExport"); pg.wait_for_selector("[data-act='resume']"); pg.click("[data-act='resume']"); pg.wait_for_selector("video.rvid", timeout=240000)
    open("/tmp/phaseb_out.mp4", "wb").write(base64.b64decode(pg.evaluate("""async()=>{const r=await fetch(document.querySelector('video.rvid').src),a=new Uint8Array(await r.arrayBuffer());let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode.apply(null,a.subarray(i,i+8192));return btoa(s);}""")))
    pr = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames", "-of", "default=nw=1:nk=1", "/tmp/phaseb_out.mp4"], capture_output=True, text=True)
    ok(pr.stdout.strip() == "168", "resumed MP4 has every frame (168, got %s)" % pr.stdout.strip())
    ok(pg.evaluate("()=>EdStore.getJob('job_'+EdUI.S.p.id).then(j=>!j)"), "finished export clears its saved job")
    # --- templates
    pg.click(".modal .btn:has-text('Done')"); pg.click("#btnClose"); pg.wait_for_selector("#btnTpl"); pg.click("#btnTpl"); pg.wait_for_selector(".tplcard")
    pg.click(".tplcard[data-tpl='Vlog opener'] .tplmain"); name_ok(pg); pg.wait_for_selector("#studio:not([hidden])")
    ok(pg.evaluate("()=>EdUI.S.p.tplSlots.length") == 2, "template project waits for 2 clips")
    add(pg, ["/tmp/media/t.webm", "/tmp/media/t2.webm"]); pg.wait_for_timeout(6000)
    r = pg.evaluate("()=>{const m=EdUI.M.mainTrack(EdUI.S.p).clips;return {n:m.length,left:EdUI.S.p.tplSlots?EdUI.S.p.tplSlots.length:0,f:m.map(c=>c.filter&&c.filter.id),d:m.map(c=>+c.dur.toFixed(1))}}")
    ok(r["n"] == 2 and r["left"] == 0 and r["f"] == ["warm", "warm"] and r["d"] == [4, 4], "template fills its slots: %s" % r)
    pg.click('#btnHist'); pg.wait_for_selector("[data-act='save-template']"); pg.click("[data-act='save-template']"); name_ok(pg); pg.wait_for_timeout(800)
    ok(pg.evaluate("()=>EdStore.listTemplates().then(l=>l.length)") == 1, "Save as template stores it")
    b.close()
print("ERRORS:", errs if errs else "none"); sys.exit(1 if errs else 0)
