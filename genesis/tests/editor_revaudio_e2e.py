"""Reversed video keeps its sound in the exported MP4 (played backwards). Needs /tmp/media/loud_then_quiet.webm: 1 s tone then 1 s silence (see ffmpeg line in tests/README.md)."""
import sys
import subprocess, base64, json
from playwright.sync_api import sync_playwright
def vol(path, ss, t):
    o = subprocess.run(["ffmpeg","-hide_banner","-ss",str(ss),"-t",str(t),"-i",path,"-af","volumedetect","-f","null","-"],capture_output=True,text=True).stderr
    for l in o.splitlines():
        if "mean_volume" in l: return float(l.split("mean_volume:")[1].split("dB")[0])
    return -99
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox"]); pg=b.new_context(viewport={"width":390,"height":844}).new_page(); pg.on("pageerror",lambda e:print("ERR",e))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/loud_then_quiet.webm"]); pg.wait_for_selector(".clip.t-video",timeout=20000); pg.wait_for_timeout(1500)
    def export(rev):
        pg.evaluate("(r)=>{EdUI.edit(()=>{EdUI.M.mainTrack(EdUI.S.p).clips[0].rev=r})}", rev)
        data=pg.evaluate("""async()=>{const blob=await EdExport.exportMp4(EdUI.S.eng,{long:360,fps:30,persist:false});const u=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)}""")
        path="/tmp/rev_%s.mp4"%rev; open(path,"wb").write(base64.b64decode(data)); return path
    f=export(False); r=export(True)
    print("forward  first half %.1f dB, second half %.1f dB"%(vol(f,0,0.9),vol(f,1.1,0.8)))
    print("reversed first half %.1f dB, second half %.1f dB"%(vol(r,0,0.9),vol(r,1.1,0.8)))
    ff,fs,rf,rs=vol(f,0,0.9),vol(f,1.1,0.8),vol(r,0,0.9),vol(r,1.1,0.8); ok=ff>-35 and fs<-55 and rf<-55 and rs>-35
    print("PASS" if ok else "FAIL","reversed export plays the sound backwards"); b.close(); sys.exit(0 if ok else 1)
