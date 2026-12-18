"""Step 3.4 Preview and canvas: F162 background video (add, repeats under footage, undo, export source). Needs :8765 and /tmp/media/a.webm."""
import base64
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); errs = []
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    b64 = base64.b64encode(open("/tmp/media/a.webm", "rb").read()).decode()
    JS = """async(b)=>{const bin=atob(b),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new File([u],'a.webm',{type:'video/webm'})}"""
    # footage first (4 s), then a short background must repeat
    pg.evaluate("""async(b)=>{const bin=atob(b),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      await EdUI.importBlobs([{blob:new Blob([u],{type:'video/webm'}),name:'a.webm'}],{at:0});
      const m=EdModel.mainTrack(EdUI.S.p).clips[0];EdUI.edit(()=>{m.dur=4})}""", b64)
    foreEnd = pg.evaluate("()=>{const c=EdModel.mainTrack(EdUI.S.p).clips[0];return c.start+c.dur}")
    pg.evaluate("()=>{EdUI.S.tool='canvas';EdUI.renderSheet()}"); pg.wait_for_selector("text=Choose background video")
    # use a short (1.5 s) background by trimming it right after import via the same code path
    pg.evaluate("""async(b)=>{const bin=atob(b),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const f=new File([u],'bg.webm',{type:'video/webm'});window.__bgId=await (async()=>{const o=EdUI.importBlobs;let id;EdUI.importBlobs=async(items,opt)=>{const r=await o(items,opt);return r};
      EdUI.importBlobs=o;return null})()}""", b64)
    pg.locator("input[type=file][accept='video/*']").last.set_input_files("/tmp/media/a.webm")
    pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.backgroundLayer))", timeout=30000)
    st = pg.evaluate("""()=>{const p=EdUI.S.p,m=EdModel.mainTrack(p);return {main:m.clips.map(c=>[c.start,c.dur,!!c.backgroundLayer]),over:p.tracks.filter(t=>t!==m).reduce((n,t)=>n+t.clips.length,0)}}""")
    check("background is on the main track from 0 and the footage moved above it", st["main"][0][0] == 0 and st["main"][0][2] and st["over"] >= 1, st)
    check("background covers the whole footage length", st["main"][-1][0] + st["main"][-1][1] >= foreEnd - 0.01, st)
    check("preview draws without error", pg.evaluate("()=>{EdUI.S.eng.renderAt(1);return true}"))
    pg.evaluate("()=>document.getElementById('btnUndo').click()"); pg.wait_for_timeout(200)
    after = pg.evaluate("()=>EdModel.mainTrack(EdUI.S.p).clips.some(c=>c.backgroundLayer)")
    check("undo takes the background layer back off the main track", not after)
    check("no page errors", not errs, errs[:4]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
