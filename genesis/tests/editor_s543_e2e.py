"""Step 2.17 F543: detect scene changes and add editable review markers."""
import sys
from playwright.sync_api import sync_playwright

fails=[]
def check(name,ok,info=""):
    print(("PASS " if ok else "FAIL ")+name,info)
    if not ok:fails.append(name)

with sync_playwright() as p:
    browser=p.chromium.launch(args=["--no-sandbox"])
    page=browser.new_context(service_workers="block",viewport={"width":390,"height":844}).new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto("http://localhost:8765/editor-pro.html")
    page.wait_for_selector(".pcard.new")
    page.click(".pcard.new")
    page.click(".mcard .btn.key:has-text('Create')")
    page.wait_for_selector("#studio:not([hidden])")
    blob=page.evaluate("""async () => {
      const cv=document.createElement('canvas');cv.width=160;cv.height=90;
      const x=cv.getContext('2d'),stream=cv.captureStream(12);
      const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
      const rec=new MediaRecorder(stream,mime?{mimeType:mime}:{}),parts=[];
      const stopped=new Promise(resolve=>{rec.ondataavailable=e=>{if(e.data&&e.data.size)parts.push(e.data);};rec.onstop=resolve;});
      rec.start();
      const colors=['#e00000','#00d000','#0000e0','#f0f000'];
      for(const color of colors){x.fillStyle=color;x.fillRect(0,0,160,90);await new Promise(r=>setTimeout(r,900));}
      rec.stop();await stopped;stream.getTracks().forEach(t=>t.stop());
      return await new Blob(parts,{type:rec.mimeType||'video/webm'}).arrayBuffer();
    }""")
    page.evaluate("""async (buffer) => {
      const blob=new Blob([buffer],{type:'video/webm'});
      await EdUI.importBlobs([{blob,name:'scene-changes.webm'}],{at:0});
    }""",blob)
    page.wait_for_selector(".clip.t-video")
    page.click(".clip.t-video")
    page.wait_for_selector(".tool:has-text('Scene changes')")
    page.click(".tool:has-text('Scene changes')")
    page.wait_for_function("() => (EdUI.S.p.markers||[]).length >= 2",timeout=30000)
    markers=page.evaluate("() => EdUI.S.p.markers.slice()")
    check("three scene transitions produce review markers",len(markers)>=2,markers)
    page.click("#btnUndo")
    page.wait_for_timeout(150)
    count=page.evaluate("() => (EdUI.S.p.markers||[]).length")
    check("one undo removes the detected markers",count==0,count)
    check("no browser exceptions",not errors,errors)
    browser.close()
print("FAILED:",fails)
sys.exit(1 if fails else 0)
