"""Step 3.7: smooth slow motion (F232) and stutter (F240), phone size. Serve genesis/ on :8765. Needs /tmp/media/s.webm (3 s, with sound)."""
import sys, subprocess, json
from playwright.sync_api import sync_playwright
errs, fails = [], []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, accept_downloads=True, service_workers="block")
    ctx.add_init_script("try{localStorage.setItem('ged_tour_v1','1')}catch(e){}")
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/s.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(1000)
    J = pg.evaluate
    clips = "()=>EdUI.S.p.tracks.flatMap(t=>t.clips.map(c=>({kind:t.kind,type:c.type,speed:c.speed,dur:c.dur,muted:!!c.muted,asset:c.assetId})))"
    J("()=>{const S=EdUI.S,c=S.p.tracks[0].clips[0];EdUI.selectClip(c.id);EdUI.edit(()=>EdUI.M.setSpeed(S.p,c,0.5));EdUI.openTool('speed')}")
    pg.wait_for_selector("#smDo"); orig = J(clips)[0]["asset"]
    pg.click("#smDo"); pg.wait_for_function("(a)=>EdUI.S.p.tracks[0].clips[0].assetId!==a", arg=orig, timeout=150000)
    now = J(clips); check("video replaced, sound kept", now[0]["speed"] == 1 and now[0]["muted"] and any(c["type"] == "audio" and c["speed"] == 0.5 for c in now), now)
    J("()=>EdUI.kit.undo()"); check("undo", J(clips)[0]["asset"] == orig and len(J(clips)) == 1)
    J("()=>EdUI.kit.redo()"); J("()=>EdUI.seekTo(1)")
    J("()=>{const c=EdUI.S.p.tracks[0].clips[0];EdUI.selectClip(c.id);EdUI.openTool('speed')}"); pg.wait_for_selector("#stDo"); pg.click("#stDo")
    d = J("()=>EdUI.M.duration(EdUI.S.p)"); check("stutter adds two repeats", abs(d - 6.5) < 0.05, d)
    pg.screenshot(path="/tmp/s44.png")
    pg.click("#btnExport"); pg.click(".chip:has-text('540p')"); pg.click(".mbtns .btn.key:has-text('Export')"); pg.wait_for_selector("text=Your video is ready", timeout=180000)
    with pg.expect_download() as dl: pg.click("a:has-text('Save to device')")
    dl.value.save_as("/tmp/s44.mp4")
    pr = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", "/tmp/s44.mp4"]))
    check("export length and sound", abs(float(pr["format"]["duration"]) - 6.5) < 0.2 and any(s["codec_type"] == "audio" for s in pr["streams"]), pr["format"]["duration"])
    check("no page errors", not errs, "; ".join(errs[:3]))
    b.close()
print("FAILED: " + ", ".join(fails) if fails else "ALL PASSED"); sys.exit(1 if fails else 0)
