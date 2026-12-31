"""Say anything (s75): a sentence the phone cannot read goes to a model as text, its answer is clamped to the real
footage, three takes can be picked from, and without a network the local reader still works. The model is a stand-in.
Needs: python3 -m http.server 8765 in genesis/, ffmpeg, Playwright Chromium."""
import json, os, subprocess, tempfile
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

media = tempfile.mkdtemp(prefix="words-")
def clip(name, src, secs):
    path = os.path.join(media, name)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "%s=size=640x360:rate=15:duration=%d" % (src, secs), "-c:v", "libvpx", "-b:v", "1M", path], check=True)
    return path
FILES = [clip("a.webm", "testsrc2", 9), clip("b.webm", "smptebars", 9)]

GATE = "genesis-ai-v2/api/ai/complete"
CORS = {"access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST, OPTIONS"}
sent, answer = [], [{}]

def serve(route):
    url = route.request.url
    if GATE in url:
        if route.request.method == "OPTIONS": return route.fulfill(status=204, headers=CORS)
        body = route.request.post_data_json
        if body.get("image"):                                       # the eye: nothing interesting here
            return route.fulfill(status=200, headers=CORS, content_type="application/json", body=json.dumps({"ok": True, "text": "", "json": {"moments": [{"n": n, "what": "test card", "q": 5, "keep": True} for n in range(1, 9)]}}))
        sent.append(body)
        if answer[0] == "hang": return None
        return route.fulfill(status=200, headers=CORS, content_type="application/json", body=json.dumps({"ok": True, "text": "", "json": answer[0], "remainingToday": 40}))
    return route.continue_() if url.startswith(("http://localhost", "blob:", "data:")) else route.abort()

CLIPS = "()=>EdModel.mainTrack(EdUI.S.p).clips.map(c=>({id:c.assetId,in:c.in,dur:c.dur}))"
KEPT = "()=>JSON.stringify([EdModel.snap(EdUI.S.p),Object.keys(EdUI.S.p.assets),EdUI.S.hist.u.length])"
TEXTS = "()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='text').length"

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    c = b.new_context(service_workers="block", viewport={"width": 390, "height": 844})
    c.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    c.route("**/*", serve)
    pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.evaluate("()=>{VS.auth.getAccessToken=async()=>null}")
    pg.locator("#autoPick").set_input_files(FILES); pg.wait_for_selector(".dr-go", timeout=30000)

    def open_panel():
        pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('director')}"); pg.wait_for_selector(".dr-say")
    def say(words):
        open_panel(); pg.fill(".dr-say", words); pg.evaluate("()=>{const t=document.querySelector('#toast');if(t)t.textContent=''}"); pg.press(".dr-say", "Enter")
        pg.wait_for_function("()=>document.querySelector('#toast')&&document.querySelector('#toast').textContent&&!document.querySelector('.dr-wait')", timeout=60000)
        return pg.inner_text("#toast")
    total = lambda: sum(x["dur"] for x in pg.evaluate(CLIPS))
    base = lambda: pg.evaluate(KEPT)

    toast = say("make it feel like home")
    check("signed out, a sentence it cannot read still cuts with the pieces", pg.evaluate("()=>!!EdUI.S.p.director") and "sign in" in toast.lower(), toast)
    kept = base(); toast = say("something dreamier than that somehow")
    check("and does not recut an edit for words nobody read", base() == kept and "Sign in" in toast, toast)
    check("signed out sends nothing", not sent)

    c.set_offline(True)
    toast = say("clean 5 seconds")
    check("with no network the local reader still works", "Done" in toast and 3 <= total() <= 8, (toast, total()))
    kept = base(); toast = say("like a sunday morning")
    check("offline, unknown words change nothing and say why", base() == kept and "offline" in toast, toast)
    c.set_offline(False)

    pg.evaluate("()=>{VS.auth.getAccessToken=async()=>'test-token'}")
    answer[0] = {"settings": {"style": "pulse", "len": 6}}
    open_panel(); pg.fill(".dr-say", "joyful and quick on its feet"); pg.press(".dr-say", "Enter")
    pg.wait_for_selector(".dr-ask", timeout=10000); pg.click("[data-act='eye-no']")
    pg.wait_for_function("()=>EdUI.S.p.director.settings.style==='pulse'&&!document.querySelector('.dr-wait')", timeout=60000)
    check("the model's settings are used", total() <= 8.5, total())
    check("eye off: the words go as text, with no picture and no notes", len(sent) == 1 and not sent[0].get("image") and "joyful and quick" in sent[0]["prompt"] and "test card" not in sent[0]["prompt"] and len(sent[0]["prompt"]) < 4000, sent[:1])

    n = len(sent); toast = say("clean 6 seconds")
    check("words the phone reads are never sent", len(sent) == n, len(sent) - n)

    kept = base(); answer[0] = None; toast = say("zorp the blick")
    check("a useless reply changes nothing", base() == kept and "catch" in toast, toast)

    answer[0] = {"settings": {"len": 9999, "pace": -5, "style": "evil", "title": "BUY NOW"}, "plan": {"shots": [{"src": 99}, {"src": 0, "in": -100, "dur": 1e9}, "x", None, {"src": 1, "in": 900}]}}
    say("go completely wild")
    clips = pg.evaluate(CLIPS)
    check("a nonsense reply is clamped to the footage", clips and all(x["in"] >= 0 and x["in"] + x["dur"] <= 9.2 for x in clips) and total() <= 18.4, clips)
    check("and puts no words on screen", pg.evaluate(TEXTS) == 0)

    kept = base(); answer[0] = "hang"; n = len(sent); open_panel(); pg.fill(".dr-say", "surprise me somehow"); pg.press(".dr-say", "Enter")
    for _ in range(150):
        if len(sent) > n: break
        pg.wait_for_timeout(100)
    pg.click(".dr-stop"); pg.wait_for_selector(".dr-wait", state="detached", timeout=3000)
    check("Cancel while the model thinks leaves everything untouched", len(sent) > n and base() == kept)

    pg.evaluate("()=>{localStorage.setItem('genesis.ai.vision.v1','1');localStorage.setItem('genesis.director.eye.v1','1')}")
    say("clean 7 seconds")                                          # looks, and saves the notes
    want = pg.evaluate("()=>EdDirect.sources().map(s=>s.assetId)")
    answer[0] = {"plan": {"shots": [{"src": 1, "in": 4, "dur": 2}, {"src": 0, "in": 1, "dur": 2}]}}
    say("open on the test card and finish on the other one")
    check("with the eye on, the notes go too", "test card" in sent[-1]["prompt"], sent[-1]["prompt"][:600])
    clips = pg.evaluate(CLIPS)
    check("the model's order and moments are built", [x["id"] for x in clips] == [want[1], want[0]] and abs(clips[0]["in"] - 4) < 0.05, (want, clips))

    open_panel(); pg.fill(".dr-say", "6 seconds"); kept = base(); n = len(sent)
    pg.click("[data-act='direct-three']"); pg.wait_for_selector(".dr-take", timeout=60000)
    check("three takes are offered", pg.locator(".dr-take").count() == 3)
    check("drawing them changes nothing", base() == kept)
    lit = pg.evaluate("()=>[...document.querySelectorAll('.dr-take canvas')].map(cv=>{const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<d.length;i+=4)n+=d[i]+d[i+1]+d[i+2];return n/(d.length/4)})")
    check("each shows a frame of the footage", all(v > 30 for v in lit), lit)
    box = pg.locator(".dr-takes").bounding_box()
    check("the takes fit a phone", box and box["x"] >= 0 and box["x"] + box["width"] <= 390, box)
    pg.screenshot(path="/tmp/shot/takes.png")
    pg.keyboard.press("Escape"); pg.wait_for_selector(".dr-takes", state="detached", timeout=3000)
    check("Escape closes them, nothing changed", base() == kept)

    open_panel(); pg.fill(".dr-say", "6 seconds"); pg.click("[data-act='direct-three']"); pg.wait_for_selector(".dr-take", timeout=60000)
    depth = pg.evaluate("()=>EdUI.S.hist.u.length"); before = pg.evaluate("()=>EdModel.snap(EdUI.S.p)")
    feel = pg.locator(".dr-take").nth(1).get_attribute("aria-label").split(",")[0].lower()
    pg.locator(".dr-take").nth(1).click()
    pg.wait_for_function("n=>EdUI.S.hist.u.length>n&&!document.querySelector('.dr-wait')", arg=depth, timeout=60000)
    check("tapping a take builds it", pg.evaluate("()=>EdUI.S.p.director.settings.style") == feel, (feel, pg.evaluate("()=>EdUI.S.p.director.settings.style")))
    pg.evaluate("()=>document.querySelector('#btnUndo').click()")
    check("one Undo takes it back", pg.evaluate("()=>EdModel.snap(EdUI.S.p)") == before)
    check("no page errors", not errors, errors[:3])
    b.close()
print("FAILED:" if fails else "ALL PASS", fails if fails else "")
raise SystemExit(1 if fails else 0)
