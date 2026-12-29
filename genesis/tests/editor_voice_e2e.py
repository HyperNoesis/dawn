"""Voice changer: Echo leaves a tail after the sound stops, in the exported MP4 (same audio chain as preview)."""
import sys, subprocess, base64
from playwright.sync_api import sync_playwright
def vol(path, ss, t):
    o = subprocess.run(["ffmpeg","-hide_banner","-ss",str(ss),"-t",str(t),"-i",path,"-af","volumedetect","-f","null","-"],capture_output=True,text=True).stderr
    for l in o.splitlines():
        if "mean_volume" in l: return float(l.split("mean_volume:")[1].split("dB")[0])
    return -99
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox"]); pg=b.new_context(viewport={"width":390,"height":844}).new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/sil.webm"]); pg.wait_for_selector(".clip.t-video",timeout=20000); pg.wait_for_timeout(1500)
    pg.click(".clip.t-video"); pg.evaluate("()=>EdUI.openTool('audio')"); pg.click("[data-audio-tab='voice']"); pg.wait_for_selector("text=Voice changer",timeout=8000)
    labels=pg.eval_on_selector_all(".chip","e=>e.map(x=>x.textContent)"); has=all(n in labels for n in ["Telephone","Robot","Echo","Cave","Megaphone"]); print("PASS" if has else "FAIL","voice presets listed")
    def export(v):
        pg.evaluate("(v)=>{EdUI.edit(()=>{const c=EdUI.M.mainTrack(EdUI.S.p).clips[0];if(v)c.voice=v;else delete c.voice})}", v)
        d=pg.evaluate("""async()=>{const blob=await EdExport.exportMp4(EdUI.S.eng,{long:360,fps:30,persist:false});const u=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)}""")
        path="/tmp/voice_%s.mp4"%(v or "none"); open(path,"wb").write(base64.b64decode(d)); return path
    a=export(None); e=export("echo")
    tail0=vol(a,1.15,0.5); tail1=vol(e,1.15,0.5); tone0=vol(a,0.2,0.7); tone1=vol(e,0.2,0.7)   # sil.webm: tone 0-1 s, silent 1-3 s
    print("silence window: none %.1f dB, echo %.1f dB | tone window: none %.1f, echo %.1f"%(tail0,tail1,tone0,tone1))
    ok = tail0<-60 and tail1>-45 and tone1>-40 and not errs
    print("PASS" if ok else "FAIL","echo leaves a tail after the sound stops"); b.close(); sys.exit(0 if ok and has else 1)
