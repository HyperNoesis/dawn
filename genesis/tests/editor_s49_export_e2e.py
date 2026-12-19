"""Step 3.22 F584 120 fps export. Serve genesis/ on :8765 with /_m/ mapped to the media folder. Needs ffprobe."""
import base64, json, subprocess
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    ev = pg.evaluate
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])")
    ev("async()=>{const b=await (await fetch('/_m/a.webm')).blob();await EdUI.importBlobs([{blob:b,name:'a.webm'}])}")
    caps = ev("async()=>{const c=await EdExport.capabilities('9:16');return c}")
    check("capabilities report fps120 per size", isinstance(caps.get("fps120"), dict) and len(caps["fps120"]) > 0, caps.get("fps120"))
    check("120 fps listed in the option set", 120 in ev("()=>EdExportOpts.FPS"))
    r = ev("""async()=>{const S=EdUI.S;const o={long:480,fps:120,range:{start:0,end:1},persist:false,onProgress(){}};
      const res=await EdExport.exportMp4(S.eng,o);const blob=res.blob||res;const buf=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=32768)s+=String.fromCharCode.apply(null,buf.subarray(i,i+32768));return {b64:btoa(s),keys:Object.keys(res)}}""")
    open("/tmp/shots/f120.mp4", "wb").write(base64.b64decode(r["b64"]))
    j = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=r_frame_rate,nb_read_frames,width,height", "-of", "json", "/tmp/shots/f120.mp4"]))["streams"][0]
    check("file is 120 fps", j["r_frame_rate"] == "120/1", j)
    check("about 120 frames for one second", 118 <= int(j["nb_read_frames"]) <= 122, j["nb_read_frames"])
    # F599 transparent background
    ev("""()=>{const U=EdUI,M=U.M;U.edit(()=>{const c=M.stickerClip(0,'\u2B50');c.dur=1;c.tf.s=1.6;M.addClip(U.S.p,c);});EdUI.S.p.bg.type='blur';}""")
    ev("()=>{EdUI.openExport()}"); pg.wait_for_selector("[data-act='alpha']")
    check("transparent option is in the export panel", "MP4 cannot be transparent" in pg.inner_text("body"))
    pg.click("[data-act='alpha']"); pg.wait_for_selector("a.btn.key[download$='_alpha.zip']", timeout=180000)
    z = ev("""async()=>{const a=document.querySelector("a.btn.key[download$='_alpha.zip']");const u=new Uint8Array(await (await fetch(a.href)).arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)}""")
    import os, zipfile, io
    zf = zipfile.ZipFile(io.BytesIO(base64.b64decode(z))); names = zf.namelist()
    check("zip holds a PNG per frame", len(names) >= 25 and all(n.endswith(".png") for n in names), len(names))
    from PIL import Image
    im = Image.open(io.BytesIO(zf.read(names[0]))).convert("RGBA"); W, H = im.size; px = im.load()
    check("corner is fully clear", px[3, 3][3] == 0, px[3, 3])
    check("sticker pixels are opaque", px[W // 2, H // 2][3] > 200, px[W // 2, H // 2])
    check("export left the editor normal", ev("()=>!EdUI.S.eng.transparent"))
    check("no page errors", not errs, errs)
    b.close()
print("FAILS", fails)
