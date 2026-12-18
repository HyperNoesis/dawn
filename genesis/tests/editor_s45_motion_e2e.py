"""Step 3.8: 3D zoom (F264) and drawn path (F265), phone size. Serve genesis/ on :8765. Needs /tmp/media/photo.png."""
import sys, subprocess, json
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
    fc.value.set_files(["/tmp/media/photo.png"]); pg.wait_for_selector(".clip.t-image", timeout=20000); pg.wait_for_timeout(1000)
    J = pg.evaluate
    open_ = lambda: (J("()=>{EdUI.selectClip(EdUI.S.p.tracks[0].clips[0].id);EdUI.openTool('transform')}"), pg.wait_for_selector("[data-k='draw']"))
    shot = lambda t: J("async t=>{EdUI.seekTo(t);await new Promise(r=>setTimeout(r,400));return document.querySelector('#cv').toDataURL()}", t)
    flat = shot(1.5); open_(); pg.click("[data-k='in']"); check("3D zoom changes the picture", shot(1.5) != flat); check("and moves over time", shot(0.2) != shot(2.8))
    J("()=>EdUI.seekTo(1)"); open_(); pg.click("[data-k='pick']"); box = pg.locator("#drawLayer").bounding_box()
    pg.mouse.click(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.3)
    f = J("()=>EdUI.S.p.tracks[0].clips[0].p3d"); check("subject tapped", abs(f["fx"] - 0.5) < 0.05 and f["fy"] < 0.45, f)
    pg.screenshot(path="/tmp/s45.png"); open_(); pg.click("[data-k='draw']"); box = pg.locator("#drawLayer").bounding_box()
    at = lambda u, v: (box["x"] + box["width"] * u, box["y"] + box["height"] * v)
    pg.mouse.move(*at(0.2, 0.5)); pg.mouse.down(); pg.mouse.move(*at(0.8, 0.5), steps=12); pg.mouse.move(*at(0.8, 0.8), steps=6); pg.mouse.up()
    x = lambda t: J("t=>{const c=EdUI.S.p.tracks[0].clips[0];return [EdUI.M.propAt(c,'x',t),EdUI.M.propAt(c,'y',t),c.dur]}", t)
    a, z = x(0), x(3); check("path followed", abs(a[0] + 0.3) < 0.03 and abs(z[0] - 0.3) < 0.03 and abs(z[1] - 0.3) < 0.03, (a, z))
    J("()=>EdUI.kit.undo()"); check("undo path", x(0)[0] == 0); J("()=>EdUI.kit.redo()")
    pg.click("#btnExport"); pg.click(".chip:has-text('540p')"); pg.click(".mbtns .btn.key:has-text('Export')"); pg.wait_for_selector("text=Your video is ready", timeout=180000)
    with pg.expect_download() as dl: pg.click("a:has-text('Save to device')")
    dl.value.save_as("/tmp/s45.mp4")
    subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-i", "/tmp/s45.mp4", "-vf", "select='eq(n,0)+eq(n,45)+eq(n,85)',scale=270:-1,tile=3x1", "-frames:v", "1", "/tmp/s45-frames.png"])
    check("no page errors", not errs, "; ".join(errs[:3]))
    b.close()
print("FAILED: " + ", ".join(fails) if fails else "ALL PASSED"); sys.exit(1 if fails else 0)
