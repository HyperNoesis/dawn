"""Talking photo and community panel. Needs python3 -m http.server 8765 in genesis/, ffmpeg. Pass a face photo as FACE=path for the full render."""
import os, subprocess, tempfile
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, "" if c else x)
    if not c: fails.append(n)
d = tempfile.mkdtemp(); pic = d + "/face.png"; wav = d + "/v.wav"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=600x600", "-frames:v", "1", pic], check=True)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=300:duration=2", wav], check=True)
pic = os.environ.get("FACE", pic)
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]); errs = []
    c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); c.add_init_script(INIT)
    used = []; stand = os.environ.get("LIP_STANDIN")
    def model(route):
        used.append(1)
        route.fulfill(path=stand, content_type="application/octet-stream", headers={"Access-Control-Allow-Origin": "*"}) if stand else route.abort()
    c.route("**/huggingface.co/**", model)
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files([pic, wav]); pg.wait_for_selector(".clip.t-image", timeout=30000); pg.wait_for_timeout(1000)
    pg.evaluate("()=>EdUI.selectClip(null)"); pg.wait_for_timeout(300)
    check("tool buttons", pg.locator("[data-tool='talk']").count() == 1 and pg.locator("[data-tool='community']").count() == 1)
    pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='image');EdUI.selectClip(c.id);EdUI.openTool('talk')}")
    pg.click("[data-voice='0']")
    vids = "()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='video').length"
    if os.environ.get("FACE"):
        pg.wait_for_function(vids + ">0", timeout=120000); check("talking video added", pg.evaluate(vids) == 1)
        check("lip model requested", len(used) > 0)
        if stand: pg.wait_for_selector("text=Talking photo added.", timeout=5000); check("model path used", True)
    else:
        pg.wait_for_selector("text=No face found", timeout=90000); check("no-face message", True)
    pg.evaluate("()=>EdUI.openTool('community')"); pg.wait_for_timeout(3000); check("community panel opens", pg.locator("text=Approved").count() >= 1)
    check("no page errors", not errs, errs)
    print("failed:", fails)
