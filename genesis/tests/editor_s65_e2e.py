"""F383 stem split and F512 photo deblur through the editor UI. Needs genesis/ served on :8765."""
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, "" if c else x)
    if not c: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); c = b.new_context(service_workers="block", viewport={"width": 390, "height": 844})
    c.add_init_script("localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); ev = pg.evaluate
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    ev("""async()=>{const sr=44100,n=sr*2,L=new Float32Array(n),R=new Float32Array(n);for(let i=0;i<n;i++){const v=Math.sin(i*2*Math.PI*440/sr)*0.3,s=Math.sin(i*2*Math.PI*1500/sr)*0.3;L[i]=v+s;R[i]=v-s;}
      await EdUI.importBlobs([{blob:new Blob([EdAudioAiLogic.wavBytes([L,R],sr)],{type:'audio/wav'}),name:'song.wav'}],{audio:true,at:0});}""")
    audio = lambda: ev("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='audio').map(c=>({id:c.id,start:c.start,dur:c.dur,name:EdUI.S.p.assets[c.assetId].name}))")
    pg.wait_for_function("EdUI.S.p.tracks.flatMap(t=>t.clips).some(c=>c.type==='audio')")
    ev("(id)=>{EdUI.selectClip(id);EdUI.openTool('volume')}", audio()[0]["id"]); pg.click("[data-a='s65-stems']")
    pg.wait_for_function("EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='audio').length===2", timeout=30000)
    a = audio(); names = sorted(x["name"] for x in a)
    check("F383 gives a voice clip and a music clip at the same time", names == ["song.wav music", "song.wav voice"] and a[0]["start"] == a[1]["start"], a)
    ev("""async()=>{const v=document.createElement('canvas');v.width=320;v.height=240;const x=v.getContext('2d');x.filter='blur(2px)';for(let i=0;i<8;i++){x.fillStyle=i%2?'#ddd':'#222';x.fillRect(i*40,0,40,240);}
      await EdUI.importBlobs([{blob:await new Promise(r=>v.toBlob(r,'image/png')),name:'soft.png'}],{at:0});}""")
    pg.wait_for_function("EdUI.S.p.tracks.flatMap(t=>t.clips).some(c=>c.type==='image')")
    ev("()=>{EdUI.selectClip(EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='image').id);EdUI.openTool('upscale')}"); pg.wait_for_timeout(1000)
    pg.click("[data-act='deblur-2']")
    pg.wait_for_function("Object.values(EdUI.S.p.assets).some(a=>a.name==='deblurred.png')", timeout=30000)
    check("F512 adds a deblurred copy", True)
    check("no page errors", not errs, errs)
    b.close()
print("FAILS", fails); raise SystemExit(1 if fails else 0)
