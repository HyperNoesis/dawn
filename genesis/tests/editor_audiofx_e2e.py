"""Noise gate, pitch-preserving speed (export) and live reversed audio."""
import sys, subprocess, base64, numpy as np
from playwright.sync_api import sync_playwright
def pcm(path, ss, t):
    r = subprocess.run(["ffmpeg","-v","error","-ss",str(ss),"-t",str(t),"-i",path,"-ac","1","-ar","48000","-f","f32le","-"],capture_output=True).stdout
    return np.frombuffer(r, dtype=np.float32)
def db(x): return 20*np.log10(np.sqrt(np.mean(x**2))+1e-9) if len(x) else -99
def peak(x): 
    f=np.abs(np.fft.rfft(x*np.hanning(len(x)))); return np.argmax(f)*48000/len(x)
ok_all = True
def check(n, c, extra=""):
    global ok_all; ok_all &= bool(c); print("PASS" if c else "FAIL", n, extra)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"]); pg=b.new_context(viewport={"width":390,"height":844}).new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/noisy.webm"]); pg.wait_for_selector(".clip.t-video",timeout=20000); pg.wait_for_timeout(1500)
    pg.click(".clip.t-video"); pg.evaluate("()=>EdUI.openTool('audio')"); pg.click("[data-audio-tab='voice']"); pg.wait_for_selector("text=Reduce noise",timeout=8000)
    def export(**kw):
        pg.evaluate("(k)=>{EdUI.edit(()=>{const c=EdUI.M.mainTrack(EdUI.S.p).clips[0];delete c.denoise;c.rev=false;c.speed=1;Object.assign(c,k)})}", kw)
        d=pg.evaluate("""async()=>{const blob=await EdExport.exportMp4(EdUI.S.eng,{long:360,fps:30,persist:false});const u=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)}""")
        path="/tmp/afx.mp4"; open(path,"wb").write(base64.b64decode(d)); return path
    a=export(); n0=db(pcm(a,3,2)); t0=db(pcm(a,0.3,1.2))
    a=export(denoise="strong"); n1=db(pcm(a,3,2)); t1=db(pcm(a,0.3,1.2))
    check("gate lowers the noise bed", n1 < n0-8 and t1 > t0-2, "noise %.1f -> %.1f dB, tone %.1f -> %.1f dB"%(n0,n1,t0,t1))
    a=export(speed=2); f=peak(pcm(a,0.2,0.8)); check("2x speed keeps pitch ~440 Hz", abs(f-440)<25, "peak %.0f Hz"%f)
    a=export(speed=0.5); f=peak(pcm(a,0.4,1.2)); check("0.5x speed keeps pitch ~440 Hz", abs(f-440)<25, "peak %.0f Hz"%f)
    # live reversed audio: reverse the clip, play, and read the master level
    pg.evaluate("()=>{EdUI.edit(()=>{const c=EdUI.M.mainTrack(EdUI.S.p).clips[0];delete c.denoise;c.speed=1;c.rev=true})}")
    lv=pg.evaluate("""async()=>{const e=EdUI.S.eng;e.initAudio();await e.ac.resume();e.t=0;e.play();let mx=-Infinity;const t0=performance.now();while(performance.now()-t0<5000){await new Promise(r=>setTimeout(r,50));const l=e.level();if(l>mx)mx=l}e.pause();return mx}""")
    check("reversed clip is audible in preview", lv > -35, "peak level %.1f dB"%lv)
    check("no page errors", not errs, str(errs)[:200]); b.close(); sys.exit(0 if ok_all else 1)
