"""Step 2.19 in the page: codecs, bitrate, queue, several ratios, M4A/MP3, GIF, cover. Serve genesis/ on :8765."""
import base64, json, subprocess, tempfile, os
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
tmp=tempfile.mkdtemp()
def probe(path):
    r=subprocess.run(["ffprobe","-v","error","-count_frames","-show_entries","stream=codec_name,codec_type,width,height,nb_read_frames:format=duration","-of","json",path],capture_output=True,text=True)
    return json.loads(r.stdout or "{}")
def save(dl,name):
    p=os.path.join(tmp,name); dl.save_as(p); return p
with sync_playwright() as p:
    br=p.chromium.launch(args=["--no-sandbox"]); ctx=br.new_context(service_workers="block", viewport={"width":390,"height":844}, has_touch=True, accept_downloads=True)
    ctx.add_init_script("localStorage.setItem('ged_tour_v1','1');localStorage.setItem('g_onboarded','1')")
    pg=ctx.new_page(); pg.set_default_timeout(120000)
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload()
    pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    ev=pg.evaluate
    ev("""async()=>{const cv=document.createElement('canvas');cv.width=360;cv.height=640;const x=cv.getContext('2d');x.fillStyle='#00cc00';x.fillRect(0,0,360,640);x.fillStyle='#d02020';x.fillRect(0,0,180,320);
      const pic=await new Promise(r=>cv.toBlob(r,'image/png'));
      const n=48000*3,b=new ArrayBuffer(44+n*2),d=new DataView(b),s=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));
      s(0,'RIFF');d.setUint32(4,36+n*2,true);s(8,'WAVE');s(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,48000,true);d.setUint32(28,96000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,'data');d.setUint32(40,n*2,true);
      for(let i=0;i<n;i++)d.setInt16(44+i*2,Math.sin(i*2*Math.PI*440/48000)*8000,true);
      await EdUI.importBlobs([{blob:pic,name:'pic.png'}]);await EdUI.importBlobs([{blob:new Blob([b],{type:'audio/wav'}),name:'tone.wav'}]);}""")
    pg.wait_for_timeout(1500)
    dur=ev("EdModel.duration(EdUI.S.p)")
    def sheet():
        ev("EdUI.openExport()"); pg.wait_for_selector("[data-ctl='ex219']"); pg.wait_for_timeout(800)
    def close(): ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    sheet()
    codecs=ev("[...document.querySelectorAll(\"[data-ctl='codec'] button\")].map(b=>b.textContent)")
    ok(codecs and codecs[0]=="Auto","codec chips offered: "+str(codecs))
    pg.fill("input[aria-label='Bitrate in Mbps']","2"); pg.press("input[aria-label='Bitrate in Mbps']","Tab"); pg.wait_for_timeout(500)
    ok(ev("document.querySelector(\"input[aria-label='Bitrate in Mbps']\").value")=="2","custom bitrate kept in the sheet")
    pg.wait_for_function("!document.querySelector(\"[data-act='m4a']\")||true"); pg.wait_for_timeout(500)
    has_m4a=ev("!document.querySelector(\"[data-act='m4a']\").hidden")
    for kind in (["m4a"] if has_m4a else [])+["mp3"]:
        if kind!="m4a" or not has_m4a: close(); sheet()
        pg.click("[data-act='%s']"%kind); pg.wait_for_selector("a:has-text('Save to device')")
        with pg.expect_download() as d: pg.click("a:has-text('Save to device')")
        j=probe(save(d.value,"a."+kind)); s=j.get("streams",[{}])
        ok(len(s)==1 and s[0].get("codec_name")==("aac" if kind=="m4a" else "mp3") and abs(float(j["format"]["duration"])-dur)<0.3,"%s holds only sound, right length %s %s"%(kind,s[0].get("codec_name"),j.get("format")))
    if not has_m4a: print("SKIP m4a: this browser has no AAC encoder")
    close()
    # F579: a real AV1 file when this browser can encode it
    if "AV1" in codecs:
        sheet(); pg.click("[data-codec='av1']"); pg.wait_for_timeout(500); pg.click(".mbtns button:has-text('Export')")
        pg.wait_for_selector("a:has-text('Save to device')",timeout=300000)
        with pg.expect_download() as d: pg.click("a:has-text('Save to device')")
        v=[x for x in probe(save(d.value,"av1.mp4"))["streams"] if x["codec_type"]=="video"][0]
        ok(v["codec_name"]=="av1","AV1 export is really AV1: "+v["codec_name"])
    close(); sheet()
    pg.click("[data-act='gif']"); pg.wait_for_selector("a:has-text('Save to device')")
    with pg.expect_download() as d: pg.click("a:has-text('Save to device')")
    gp=save(d.value,"a.gif"); j=probe(gp); s=j["streams"][0]
    want=round(min(15,dur)*10)
    ok(s["codec_name"]=="gif" and s["width"]==360 and abs(int(s["nb_read_frames"])-want)<=1,"gif decodes: %sx%s %s frames, wanted %s"%(s["width"],s["height"],s["nb_read_frames"],want))
    subprocess.run(["ffmpeg","-v","error","-y","-i",gp,"-frames:v","1",os.path.join(tmp,"f.png")])
    from PIL import Image
    im=Image.open(os.path.join(tmp,"f.png")).convert("RGB"); a=im.getpixel((im.width//5,im.height//5)); b=im.getpixel((im.width*4//5,im.height*4//5))
    ok(a[0]>170 and a[1]<70 and b[1]>170 and b[0]<60,"gif colours are right %s %s"%(a,b))
    # several ratios
    close(); sheet()
    for r in ["16:9","1:1"]: pg.click("[data-ctl='ratios'] button:has-text('%s')"%r)
    before=ev("[EdUI.S.p.ratio,EdUI.S.eng.w,EdUI.S.eng.h]")
    pg.click("[data-act='batch']"); pg.wait_for_selector("[data-ctl='queue'] a:has-text('Save') >> nth=1",timeout=300000)
    shapes=[]
    for i in range(2):
        with pg.expect_download() as d: pg.click("[data-ctl='queue'] a:has-text('Save') >> nth=%d"%i)
        j=probe(save(d.value,"q%d.mp4"%i)); v=[x for x in j["streams"] if x["codec_type"]=="video"][0]; au=[x for x in j["streams"] if x["codec_type"]=="audio"]
        shapes.append((v["width"],v["height"],len(au),round(float(j["format"]["duration"]),1),v["codec_name"]))
    ok(shapes[0][0]>shapes[0][1] and shapes[1][0]==shapes[1][1] and all(x[2]==1 and abs(x[3]-dur)<0.3 for x in shapes),"two shapes exported with sound "+str(shapes))
    ok(ev("[EdUI.S.p.ratio,EdUI.S.eng.w,EdUI.S.eng.h]")==before and ev("EdUI.S.eng.p===EdUI.S.p"),"open project is unchanged after the batch")
    # cover
    close(); sheet(); pg.click("[data-act='cover']"); pg.wait_for_selector("[data-ctl='cover']"); pg.wait_for_timeout(1200)
    pg.fill("input[aria-label='Cover title']","My first video"); pg.wait_for_timeout(300)
    with pg.expect_download() as d: pg.click(".mbtns button:has-text('PNG')")
    im=Image.open(save(d.value,"c.png")); ok(im.size==(720,1280),"cover PNG is 9:16 %s"%(im.size,))
    pg.screenshot(path=os.path.join("/tmp/claude-0","cover.png"))
    pg.click("[data-act='cover-use']"); pg.wait_for_timeout(600); ok(ev("(EdUI.S.p.cover||'').startsWith('data:image/jpeg')"),"cover saved on the project")
    close(); sheet(); pg.screenshot(path="/tmp/claude-0/sheet.png")
    br.close()
print("ERRORS",errs) if errs else print("all passed")
