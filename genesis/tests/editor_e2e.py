import json,sys
from playwright.sync_api import sync_playwright
errs=[];logs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox","--autoplay-policy=no-user-gesture-required","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"])
    ctx=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,has_touch=True,is_mobile=True)
    pg=ctx.new_page()
    pg.on("pageerror",lambda e:errs.append("PAGEERR "+str(e)))
    pg.on("console",lambda m:(errs.append("CONSOLE "+m.text) if m.type=="error" and "404" not in m.text else None))
    pg.goto("http://localhost:8765/editor-pro.html")
    pg.wait_for_selector(".pcard.new")
    pg.screenshot(path="/tmp/s1_home.png")
    pg.click(".pcard.new"); pg.wait_for_selector(".mcard .btn.key"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.wait_for_timeout(300)
    # media sheet is open (fresh). switch to device tab
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/a.webm","/tmp/media/b.webm"])
    pg.wait_for_selector(".clip.t-video",timeout=20000); pg.wait_for_timeout(1500)
    n=pg.eval_on_selector_all(".clip.t-video","e=>e.length"); print("video clips",n)
    pg.screenshot(path="/tmp/s2_clips.png")
    px=pg.evaluate("()=>{const c=document.getElementById('cv');const d=c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data;return Array.from(d)}"); print("center px",px)
    # add overlay image via device
    pg.click("#btnAdd") if pg.query_selector("#btnAdd") else None
    pg.wait_for_timeout(300)
    pg.screenshot(path="/tmp/s3_sheet.png")
    # add text
    pg.evaluate("()=>EdUI.openTool('text')"); pg.wait_for_selector(".tile.tp"); pg.click(".tile.tp >> nth=1"); pg.wait_for_selector(".clip.t-text"); pg.wait_for_timeout(300)
    # effect zigzag
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('effects')}"); pg.click(".tile.fxt >> nth=0"); pg.wait_for_selector(".clip.t-fx"); pg.wait_for_timeout(300)
    # select 2nd video, transition
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.find(t=>t.kind==='main').clips[1];EdUI.selectClip(c.id);EdUI.openTool('transition')}")
    pg.click(".tile.trt >> nth=11"); pg.wait_for_timeout(2200)
    pg.screenshot(path="/tmp/s4_trans.png")
    # filter + speed
    pg.evaluate("()=>EdUI.openTool('filters')"); pg.click(".tile.ft >> nth=4"); pg.wait_for_timeout(300)
    pg.evaluate("()=>EdUI.openTool('speed')"); pg.click(".chip:has-text('2x')"); pg.wait_for_timeout(300)
    # split at playhead in first clip
    pg.evaluate("()=>{const S=EdUI.S;const c=S.p.tracks.find(t=>t.kind==='main').clips[0];EdUI.selectClip(c.id);S.eng.t=1.5;}")
    pg.evaluate("()=>EdUI.closeTool()"); pg.click(".tool:has-text('Split')"); pg.wait_for_timeout(300)
    nm=pg.evaluate("()=>EdUI.S.p.tracks.find(t=>t.kind==='main').clips.length"); print("main clips after split",nm)
    # keyframe preset
    pg.evaluate("()=>EdUI.openTool('transform')"); pg.click(".chip:has-text('Zoom in')"); pg.wait_for_timeout(600)
    # audio
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('audio')}")
    with pg.expect_file_chooser() as fc2: pg.click("button:has-text('Import audio file')")
    fc2.value.set_files(["/tmp/media/m.ogg"]); pg.wait_for_selector(".clip.t-audio",timeout=15000); pg.wait_for_timeout(1500)
    pg.screenshot(path="/tmp/s5_full.png")
    print("tracks",pg.evaluate("()=>EdUI.S.p.tracks.map(t=>t.kind+':'+t.clips.length).join(',')"))
    # undo/redo
    pg.click("#btnUndo"); pg.wait_for_timeout(200); pg.click("#btnRedo"); pg.wait_for_timeout(200)
    # play 1.5s
    pg.evaluate("()=>{EdUI.S.eng.t=0}"); pg.click("#btnPlay"); pg.wait_for_timeout(1500); t=pg.evaluate("()=>EdUI.S.eng.t"); print("t after play",round(t,2)); pg.click("#btnPlay")
    # export 540p short
    pg.click("#btnExport"); pg.click(".mcard .chip:has-text('540p')"); pg.click(".mcard .btn.key:has-text('Export')")
    pg.wait_for_selector(".rvid",timeout=60000)
    info=pg.evaluate("async()=>{const v=document.querySelector('.rvid');const r=await fetch(v.src);const b=await r.blob();return [b.size,b.type]}"); print("export",info)
    pg.screenshot(path="/tmp/s6_export.png")
    # reopen from home
    pg.click(".mcard .btn:has-text('Done')"); pg.click("#btnClose"); pg.wait_for_selector(".pcard:not(.new)"); pg.screenshot(path="/tmp/s7_home2.png")
    pg.click(".pcard:not(.new)"); pg.wait_for_selector(".clip.t-video"); pg.wait_for_timeout(800)
    print("reopen tracks",pg.evaluate("()=>EdUI.S.p.tracks.map(t=>t.kind+':'+t.clips.length).join(',')"))
    # desktop view
    pg.set_viewport_size({"width":1280,"height":800}); pg.wait_for_timeout(600); pg.evaluate("()=>EdUI.selectClip(EdUI.S.p.tracks[0].clips[0].id)"); pg.evaluate("()=>EdUI.openTool('adjust')"); pg.wait_for_timeout(400); pg.screenshot(path="/tmp/s8_desktop.png")
    b.close()
print("ERRORS:",json.dumps(errs,indent=1))
