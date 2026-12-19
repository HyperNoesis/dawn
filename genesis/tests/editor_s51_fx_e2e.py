"""Step 3.14: weather, echo, stylise effects (F463, F465, F466) and body effects (F467). Serve genesis/ on :8765. Needs /tmp/media/astro.webm and photo.png."""
import sys, subprocess
from playwright.sync_api import sync_playwright
errs, fails = [], []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, accept_downloads=True, service_workers="block")
    ctx.add_init_script("try{localStorage.setItem('ged_tour_v1','1')}catch(e){}")
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/astro.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(1500)
    J = pg.evaluate
    shot = lambda t: J("async t=>{EdUI.seekTo(t);await new Promise(r=>setTimeout(r,700));return document.querySelector('#cv').toDataURL()}", t)
    base = shot(1.0)
    ids = J("()=>EdGLFx.ids()")
    need = ["gx.fog", "gx.sparks", "gx.echo", "gx.rain", "gx.snow", "gx.comic", "gx.sketch", "gx.halftone", "gx.posterize", "gx.neonedge"]
    check("all effects registered", all(i in ids for i in need), [i for i in need if i not in ids])
    cats = J("()=>Object.fromEntries(EdModel.FX.filter(f=>/^gx\\.(rain|snow|fog|sparks)$/.test(f.id)).map(f=>[f.id,f.cat]))")
    check("weather family", set(cats.values()) == {"Weather"} and len(cats) == 4, cats)
    for fx in need:
        J("fx=>{const S=EdUI.S,M=EdUI.M;EdUI.edit(()=>{S.p.tracks.forEach(t=>t.clips=t.clips.filter(c=>c.type!=='fx'));const c=M.fxClip(0,fx);c.dur=3;c.fxi=100;M.addClip(S.p,c)})}", fx)
        s = shot(1.0); check(fx + " changes the picture", s != base)
    J("()=>{EdUI.edit(()=>EdUI.S.p.tracks.forEach(t=>t.clips=t.clips.filter(c=>c.type!=='fx')))}")
    J("()=>EdUI.edit(()=>{const c=EdUI.S.p.tracks[0].clips[0];const f=EdUI.M.fxClip(0,'gx.sparks');f.dur=3;f.fxi=100;EdUI.M.addClip(EdUI.S.p,f)})")
    a, c2 = shot(0.5), shot(1.5); check("sparks move over time", a != c2)
    # echo on a smaller clip: copies show in the transparent border
    J("()=>EdUI.edit(()=>{const S=EdUI.S,M=EdUI.M;S.p.tracks.forEach(t=>t.clips=t.clips.filter(c=>c.type!=='fx'));const v=S.p.tracks[0].clips[0];v.tf.s=0.5;const f=M.fxClip(0,'gx.echo');f.dur=3;f.fxi=100;f.target=v.id;M.addClip(S.p,f)})")
    e1 = shot(1.0); J("()=>EdUI.edit(()=>EdUI.S.p.tracks.forEach(t=>t.clips=t.clips.filter(c=>c.type!=='fx')))"); e0 = shot(1.0); check("echo adds copies around a smaller clip", e1 != e0)
    # body effects
    J("()=>{EdUI.selectClip(EdUI.S.p.tracks[0].clips[0].id);EdUI.openTool('effects')}"); pg.wait_for_selector("[data-lib='body']")
    pg.click("[data-lib='body'] [data-k='neon']"); pg.wait_for_function("()=>EdUI.S.p.tracks[0].clips[0].body", timeout=120000)
    B = J("()=>{const b=EdUI.S.p.tracks[0].clips[0].body;return {n:b.trk.n,found:b.trk.p.filter(v=>v>=0).length/2,style:b.style}}")
    check("pose found on the astronaut", B["found"] > 20, B)
    n = shot(1.0); J("()=>EdUI.edit(()=>{EdUI.S.p.tracks[0].clips[0].body.style='halo'})"); h = shot(1.0)
    J("()=>EdUI.edit(()=>{delete EdUI.S.p.tracks[0].clips[0].body})"); o = shot(1.0)
    check("neon skeleton draws", n != o); check("halo draws", h != o and h != n)
    pg.screenshot(path="/tmp/s51.png")
    # sparks from a made-up track with a moving wrist (the astronaut's hands are out of frame)
    J("""()=>EdUI.edit(()=>{const c=EdUI.S.p.tracks[0].clips[0],n=25,K=13,p=new Array(n*K*2).fill(-1);
      for(let i=0;i<n;i++){p[(i*K+5)*2]=200+i*20;p[(i*K+5)*2+1]=500;p[(i*K+6)*2]=700;p[(i*K+6)*2+1]=400}
      c.body={style:'sparks',color:'#7DF9FF',size:1,trk:{dt:0.125,n,p}}})""")
    s1, s2 = shot(1.0), shot(2.0); check("hand sparks follow the wrist", s1 != s2 and s1 != o)
    J("()=>EdUI.kit.undo()"); J("()=>EdUI.kit.redo()")
    pg.click("#btnExport"); pg.click(".chip:has-text('540p')"); pg.click(".mbtns .btn.key:has-text('Export')"); pg.wait_for_selector("text=Your video is ready", timeout=240000)
    with pg.expect_download() as dl: pg.click("a:has-text('Save to device')")
    dl.value.save_as("/tmp/s51.mp4")
    subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-i", "/tmp/s51.mp4", "-vf", "select='eq(n,30)',scale=360:-1", "-frames:v", "1", "/tmp/s51-frame.png"])
    check("no page errors", not errs, "; ".join(errs[:3]))
    b.close()
print("FAILED: " + ", ".join(fails) if fails else "ALL PASSED"); sys.exit(1 if fails else 0)
