"""Object removal (s80) with the real LaMa model: paint, erase, the fill stays on every frame, one Undo, Reset.
Needs: ffmpeg, Playwright Chromium, and ERASE_MODEL=/path/to/inpainting_lama_2025jan.onnx (93 MB, OpenCV Zoo).
Serves genesis/ itself on :8766 with the isolation headers the live site sends, so the model gets threads."""
import functools, http.server, os, subprocess, sys, tempfile, threading, time
from playwright.sync_api import sync_playwright

MODEL = os.environ.get("ERASE_MODEL")
if not MODEL: print("SKIP: set ERASE_MODEL"); sys.exit(0)
SHOTS = os.environ.get("SHOTS") or tempfile.mkdtemp(prefix="er-shot-")
fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin"); self.send_header("Cross-Origin-Embedder-Policy", "credentialless"); super().end_headers()
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8766), functools.partial(H, directory=os.path.join(os.path.dirname(__file__), "..")))
threading.Thread(target=srv.serve_forever, daemon=True).start()

media = tempfile.mkdtemp(prefix="er-")
video = os.path.join(media, "room.webm")
# a striped wall, a black "tripod" standing still, and something small moving along the top
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=0xb08050:size=720x1280:rate=15:duration=6",
    "-f", "lavfi", "-i", "color=c=white:size=60x60:rate=15:duration=6", "-filter_complex",
    "[0]drawgrid=w=90:h=1280:t=30:c=0xc89868,drawbox=x=330:y=560:w=60:h=460:c=black:t=fill,drawbox=x=280:y=1000:w=160:h=40:c=black:t=fill[a];[a][1]overlay=x=t*100:y=100",
    "-c:v", "libvpx", "-b:v", "2M", video], check=True)

# colour at a point of the source picture, through the engine (what preview and export draw)
AT = """async([t,u,v])=>{const S=EdUI.S;await S.eng.renderAt(t);const c=EdModel.mainTrack(S.p).clips.find(c=>t>=c.start&&t<c.start+c.dur);
  const s=S.eng._src(c,t),cv=document.createElement('canvas');cv.width=720;cv.height=1280;const x=cv.getContext('2d');x.drawImage(s,0,0,720,1280);
  return Array.from(x.getImageData(u*720,v*1280,1,1).data).slice(0,3)}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    c = b.new_context(service_workers="block", viewport={"width": 390, "height": 844})
    c.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    asked = []
    def model(route):
        asked.append(route.request.url)
        route.fulfill(path=MODEL, headers={"Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin", "Content-Type": "application/octet-stream"})
    c.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("http://127.0.0.1", "blob:", "data:")) else r.abort())
    c.route("https://media.githubusercontent.com/**", model)
    pg = c.new_page(); errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://127.0.0.1:8766/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.locator("#autoPick").set_input_files([video]); pg.wait_for_selector(".dr-go", timeout=30000)
    pg.evaluate("()=>{EdUI.closeTool&&EdUI.closeTool();EdUI.selectClip(EdModel.mainTrack(EdUI.S.p).clips[0].id)}")
    before = pg.evaluate(AT, [1.0, 0.5, 0.6])
    check("the tripod is in the picture", sum(before) < 90, before)

    def paint():
        pg.wait_for_selector(".er-paint")
        box = pg.locator(".er-paint").bounding_box()
        for u, top, bot in ((0.47, 0.43, 0.81), (0.53, 0.43, 0.81), (0.5, 0.43, 0.81), (0.42, 0.78, 0.81), (0.58, 0.78, 0.81)):
            pg.mouse.move(box["x"] + u * box["width"], box["y"] + top * box["height"]); pg.mouse.down()
            pg.mouse.move(box["x"] + u * box["width"], box["y"] + bot * box["height"], steps=6); pg.mouse.up()

    pg.locator("[data-tool='eraser']").click()
    paint(); pg.screenshot(path=SHOTS + "/er-painted.png")
    check("the first use shows the download size", "93 MB" in pg.inner_text("[data-act='er-go']"), pg.inner_text("[data-act='er-go']"))
    t0 = time.time(); pg.click("[data-act='er-go']")
    pg.wait_for_function("()=>(EdModel.mainTrack(EdUI.S.p).clips[0].fill||[]).length", timeout=400000)
    print("first erase took %.1f s" % (time.time() - t0))
    pg.wait_for_function("()=>document.querySelector('[data-act=er-go]').textContent==='Erase'")
    pg.screenshot(path=SHOTS + "/er-done.png")
    wall = pg.evaluate(AT, [1.0, 0.2, 0.6])
    for t in (0.5, 5.5):
        now = pg.evaluate(AT, [t, 0.5, 0.6]); base = pg.evaluate(AT, [t, 0.5, 0.9])
        check("gone at %.1f s, filled with wall" % t, sum(now) > 250, (now, wall))
    check("the rest of the picture is untouched", pg.evaluate(AT, [1.0, 0.2, 0.6]) == wall)
    size = pg.evaluate("()=>EdModel.mainTrack(EdUI.S.p).clips[0].fill[0].src.length")
    check("the saved fill is small", size < 200000, size)
    pg.click("[data-act='er-done']"); pg.evaluate(AT, [1.0, 0.5, 0.6]); pg.screenshot(path=SHOTS + "/er-editor.png")

    pg.click("#btnUndo")
    check("one Undo brings it back", sum(pg.evaluate(AT, [1.0, 0.5, 0.6])) < 90)
    pg.click("#btnRedo")
    # cut the clip in two: both halves keep the fill
    pg.evaluate("()=>{EdUI.selectClip(EdModel.mainTrack(EdUI.S.p).clips[0].id);EdUI.seekTo(3)}"); pg.wait_for_timeout(800)
    pg.locator("[data-tool='split']").click()
    clips = pg.evaluate("()=>EdModel.mainTrack(EdUI.S.p).clips.map(c=>(c.fill||[]).length)")
    check("a split keeps the fill on both halves", clips == [1, 1], clips)

    pg.evaluate("()=>EdUI.selectClip(EdModel.mainTrack(EdUI.S.p).clips[0].id)"); pg.evaluate(AT, [1.0, 0.5, 0.6])
    pg.locator("[data-tool='eraser']").click(); paint()
    check("the model is kept after the first time", "93 MB" not in pg.inner_text("[data-act='er-go']"))
    t0 = time.time(); pg.click("[data-act='er-go']")
    pg.wait_for_function("()=>EdModel.mainTrack(EdUI.S.p).clips[0].fill.length===2", timeout=400000)
    print("erase after reopening the tool (model already downloaded) took %.1f s" % (time.time() - t0))
    pg.wait_for_function("()=>!document.querySelector('[data-act=er-reset]').disabled")
    pg.click("[data-act='er-reset']")
    clips = pg.evaluate("()=>EdModel.mainTrack(EdUI.S.p).clips.map(c=>(c.fill||[]).length)")
    check("Reset takes the fill off every clip of that file", clips == [0, 0], clips)
    pg.click("[data-act='er-done']")
    pg.click("#btnUndo"); pg.wait_for_timeout(2500)
    pg.reload(); pg.wait_for_selector(".pcard:not(.new)"); pg.locator(".pcard:not(.new)").first.click()
    pg.wait_for_function("()=>EdUI.S.p&&EdModel.mainTrack(EdUI.S.p).clips.length===2", timeout=30000)
    clips = pg.evaluate("()=>EdModel.mainTrack(EdUI.S.p).clips.map(c=>(c.fill||[]).length)")
    check("the fill is saved with the project", clips == [2, 2], clips)
    pg.wait_for_timeout(1500); now = pg.evaluate(AT, [1.0, 0.5, 0.6])
    check("and still drawn after reopening", sum(now) > 250, now)
    check("downloaded once", len(asked) == 1, asked)
    check("no page errors", not errors, errors)
    b.close()
srv.shutdown()
print("ALL PASS" if not fails else "FAILED: %s" % fails, "screenshots in", SHOTS)
sys.exit(1 if fails else 0)
