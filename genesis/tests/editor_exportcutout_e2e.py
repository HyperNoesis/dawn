"""W3: the MP4 export asks MatteBake for a matte per frame (stand-in matte, left half kept) and bakes it into the file.
Also reports (not asserts) whether the REAL MatteBake engine can open in this browser. Needs /tmp/media/a.webm, ffmpeg, a server on :8765."""
import sys, base64, subprocess
from playwright.sync_api import sync_playwright
errs = []; fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
CL = "EdUI.S.p.tracks.find(t=>t.kind==='main').clips[0]"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"])
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/a.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(1500)
    real = pg.evaluate("""async()=>{try{const m=await VS.MatteBake.open({width:640,height:360,tier:'xs'});const c=m.matte(document.createElement('canvas'));m.dispose();return 'opened'}catch(e){return 'cannot open: '+e.message}}""")
    print("INFO real MatteBake in this browser:", real)
    pg.evaluate("""()=>{window.__calls=0;VS.MatteBake.open=async(o)=>({width:o.width,height:o.height,matte(src){window.__calls++;const c=document.createElement('canvas');c.width=64;c.height=36;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,32,36);return c},dispose(){}})}""")
    pg.evaluate("()=>{const c=%s;EdUI.edit(()=>{c.cutout={on:true}})}" % CL)
    data = pg.evaluate("""async()=>{const eng=EdUI.S.eng;const blob=await EdExport.exportMp4(eng,{long:640,fps:12,persist:false});if(!blob)return null;const ab=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<ab.length;i+=32768)s+=String.fromCharCode.apply(null,ab.subarray(i,i+32768));return btoa(s)}""")
    calls = pg.evaluate("()=>window.__calls")
    check("export produced a file", bool(data)); check("matte requested for every frame", calls >= 40, calls)
    open("/tmp/ec.mp4", "wb").write(base64.b64decode(data))
    out = subprocess.run("ffmpeg -loglevel error -y -ss 1.0 -i /tmp/ec.mp4 -frames:v 1 -vf scale=2:1:flags=area -f rawvideo -pix_fmt rgb24 -", shell=True, capture_output=True).stdout
    L, R = list(out[0:3]), list(out[3:6])
    check("kept half has picture", sum(L) > 60, L); check("removed half is gone (dark)", sum(R) < 45 and sum(R) < sum(L), R)
    b.close()
check("zero console errors", not errs, errs)
sys.exit(1 if fails else 0)
