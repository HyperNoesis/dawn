"""The Director's eye (s75): asked once, "no" sends nothing, and what the model sees changes the cut and the framing.
The model is a stand-in that reads the picture grid it is sent: pink means cake, anything else is wall.
Needs: python3 -m http.server 8765 in genesis/, ffmpeg, Playwright Chromium, Pillow."""
import base64, io, json, os, re, subprocess, tempfile
from PIL import Image
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

media = tempfile.mkdtemp(prefix="sight-")
def ff(name, *args):
    path = os.path.join(media, name)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args, path], check=True)
    return path
# a sharp empty wall, then a soft pink "cake" on the right with a busy patch on the left
ff("wall.webm", "-f", "lavfi", "-i", "color=c=0x909090:size=48x36:rate=15:duration=6", "-vf", "noise=c0s=70:c0f=t+u,scale=640:360:flags=neighbor", "-c:v", "libvpx", "-b:v", "2M")
ff("cake.webm", "-f", "lavfi", "-i", "color=c=0x283040:size=640x360:rate=15:duration=6", "-f", "lavfi", "-i", "color=c=0xe04880:size=110x110:rate=15:duration=6",
   "-f", "lavfi", "-i", "testsrc2=size=90x90:rate=15:duration=6", "-filter_complex", "[0][1]overlay=457:145[a];[a][2]overlay=40:60", "-c:v", "libvpx", "-b:v", "2M")
open(os.path.join(media, "list.txt"), "w").write("file 'wall.webm'\nfile 'cake.webm'\n")
FILM = ff("party.webm", "-f", "concat", "-safe", "0", "-i", os.path.join(media, "list.txt"), "-c", "copy")

GATE = "genesis-ai-v2/api/ai/complete"
CORS = {"access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST, OPTIONS"}
sent, mode = [], ["ok"]

def tiles_of(body):
    img = Image.open(io.BytesIO(base64.b64decode(body["image"]))).convert("RGB")
    out = []
    for i in range(int(re.search(r"grid of (\d+)", body["prompt"]).group(1))):
        px = img.crop(((i % 4) * 384, (i // 4) * 384, (i % 4) * 384 + 384, (i // 4) * 384 + 384)).load()
        pink = [(x, y) for x in range(4, 380, 3) for y in range(46, 380, 3) if px[x, y][0] > 170 and px[x, y][1] < 125 and 80 < px[x, y][2] < 185]
        if len(pink) > 40:
            out.append({"n": i + 1, "what": "birthday cake", "q": 9, "keep": True, "x": sum(p[0] for p in pink) / len(pink) / 384, "y": sum(p[1] for p in pink) / len(pink) / 384})
        else:
            out.append({"n": i + 1, "what": "empty wall", "q": 2, "keep": True})
    return out

def serve(route):
    url = route.request.url
    if GATE in url:
        if route.request.method == "OPTIONS": return route.fulfill(status=204, headers=CORS)
        body = route.request.post_data_json; sent.append(body)
        if mode[0] == "hang": return None                                   # never answers
        if mode[0] == "limit": return route.fulfill(status=429, headers=CORS, content_type="application/json", body=json.dumps({"ok": False, "code": "daily_limit", "error": "used"}))
        return route.fulfill(status=200, headers=CORS, content_type="application/json", body=json.dumps({"ok": True, "text": "", "json": {"moments": tiles_of(body)}, "remainingToday": 40}))
    return route.continue_() if url.startswith(("http://localhost", "blob:", "data:")) else route.abort()

SHOTS = "()=>EdModel.mainTrack(EdUI.S.p).clips.map(c=>({from:c.in,to:c.in+c.dur*c.speed,aim:c.aim&&c.aim.x}))"
KEPT = "()=>JSON.stringify([EdModel.snap(EdUI.S.p),Object.keys(EdUI.S.p.assets),EdUI.S.hist.u.length])"

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    c = b.new_context(service_workers="block", viewport={"width": 390, "height": 844})
    c.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    c.route("**/*", serve)
    pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.evaluate("()=>{VS.auth.getAccessToken=async()=>'test-token'}")
    pg.locator("#autoPick").set_input_files([FILM]); pg.wait_for_selector(".dr-go", timeout=30000)

    def open_panel():
        pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('director')}"); pg.wait_for_selector(".dr-say")
    def start(words="clean 5 seconds"):
        open_panel(); pg.fill(".dr-say", words); n = pg.evaluate("()=>EdUI.S.hist.u.length"); pg.press(".dr-say", "Enter"); return n
    def done(n):
        pg.wait_for_function("n=>EdUI.S.hist.u.length>n&&!document.querySelector('.dr-wait')", arg=n, timeout=60000)
        return pg.evaluate(SHOTS), pg.inner_text("#toast")

    n = start(); pg.wait_for_selector(".dr-ask", timeout=10000); pg.screenshot(path="/tmp/shot/sight-ask.png")
    pg.click("[data-act='eye-no']"); shots, toast = done(n)
    check("'no' sends nothing", not sent, len(sent))
    check("unseen, the sharper wall is used", any(q["to"] <= 6.05 for q in shots), shots)

    pg.evaluate("()=>{localStorage.setItem('genesis.ai.vision.v1','1');localStorage.removeItem('genesis.director.eye.v1')}")
    open_panel()
    check("a yes given in chat does not switch the Director's eye on by itself", pg.get_attribute(".dr-eye", "aria-pressed") == "false")
    pg.click(".dr-eye"); pg.wait_for_selector(".dr-ask"); pg.click("[data-act='eye-yes']")
    pg.wait_for_function("()=>document.querySelector('.dr-eye').getAttribute('aria-pressed')==='true'")
    pg.screenshot(path="/tmp/shot/sight-panel.png")
    shots, toast = done(start())
    check("at most three requests", 1 <= len(sent) <= 3, len(sent))
    check("each asks for JSON about one picture", all(s["task"] == "assist" and s["json"] and len(s["image"]) < 800000 for s in sent))
    check("seen, the cake beats the sharper wall", shots and all(q["from"] >= 5.95 for q in shots), shots)
    check("framed on what the model saw, not on the busy patch", all(q["aim"] and q["aim"] > 0.7 for q in shots), shots)
    check("it says it looked", "👁" in toast, toast)

    count = len(sent); again, toast = done(start())
    check("a second pass sends nothing and cuts the same", len(sent) == count and again == shots, (len(sent) - count, again))
    pg.wait_for_timeout(1500); pid = pg.evaluate("()=>EdUI.S.p.id")
    saved = pg.evaluate("async id=>Object.values((await EdStore.getProject(id)).assets).filter(a=>a.sight&&a.sight.n.length).length", pid)
    check("the notes are saved with the project", saved == 1, saved)

    pg.evaluate("()=>Object.values(EdUI.S.p.assets).forEach(a=>delete a.sight)")
    mode[0] = "hang"; count = len(sent); open_panel(); kept = pg.evaluate(KEPT); start()
    pg.wait_for_selector(".dr-stop")
    for _ in range(100):
        if len(sent) > count: break
        pg.wait_for_timeout(100)
    pg.click(".dr-stop"); pg.wait_for_selector(".dr-wait", state="detached", timeout=3000)
    check("Cancel while looking leaves everything untouched", len(sent) > count and pg.evaluate(KEPT) == kept)

    mode[0] = "limit"; shots, toast = done(start("clean 6 seconds"))
    check("with today's AI used up it still cuts, and says so", len(shots) >= 1 and "used up" in toast, (shots, toast))

    mode[0] = "ok"; count = len(sent); open_panel(); pg.click(".dr-eye")
    check("the eye switches off", pg.get_attribute(".dr-eye", "aria-pressed") == "false")
    shots, toast = done(start("clean 5 seconds"))
    check("eye off: nothing is sent and notes are not used", len(sent) == count and "👁" not in toast, (len(sent) - count, toast))
    check("no page errors", not errors, errors[:3])
    b.close()
print("FAILED:" if fails else "ALL PASS", fails if fails else "")
raise SystemExit(1 if fails else 0)
