"""The Director (s75): raw files in, an editable cut out. One Undo, typed refinements, no network.
Needs: python3 -m http.server 8765 in genesis/, ffmpeg, Playwright Chromium."""
import os, subprocess, tempfile
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

media = tempfile.mkdtemp(prefix="dir-")
def make(name, *args):
    path = os.path.join(media, name)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args, path], check=True)
    return path
FILES = [make("a.webm", "-f", "lavfi", "-i", "testsrc2=size=320x568:rate=15:duration=12", "-f", "lavfi", "-i", "sine=frequency=330:duration=12", "-c:v", "libvpx", "-c:a", "libopus"),
         make("b.webm", "-f", "lavfi", "-i", "mandelbrot=size=568x320:rate=15", "-t", "9", "-c:v", "libvpx"),
         make("c.png", "-f", "lavfi", "-i", "smptebars=size=600x600", "-frames:v", "1")]

INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1');localStorage.setItem('genesis.ai.wake2','0')"  # wake word off: it fetches its model 6 s after load
STATE = """()=>{const S=EdUI.S,m=EdModel.mainTrack(S.p).clips,all=S.p.tracks.flatMap(t=>t.clips);
  return {ratio:S.p.ratio,n:m.length,ids:m.map(c=>c.id),warm:m.map(c=>c.adj.te||0),
    total:m.reduce((a,c)=>Math.max(a,c.start+c.dur),0),gaps:m.filter((c,i)=>i&&Math.abs(c.start-(m[i-1].start+m[i-1].dur))>0.05).length,
    files:new Set(m.map(c=>c.assetId)).size,fit:m.every(c=>c.fit==='fill'),
    music:all.filter(c=>c.type==='audio').map(c=>{const a=S.p.assets[c.assetId];return {licence:a.music&&a.music.licence,credit:!!a.ccmixter,dur:c.dur,duck:c.duck||0}}),
    titles:all.filter(c=>c.type==='text').map(c=>c.text.str),undo:S.hist.u.length}}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    for name, view in (("phone", {"width": 390, "height": 844}), ("desktop", {"width": 1280, "height": 800})):
        c = b.new_context(service_workers="block", viewport=view)
        c.add_init_script(INIT)
        outside = []
        c.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("http://localhost", "blob:", "data:")) else (outside.append(r.request.url), r.abort())[1])
        pg = c.new_page(); errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
        pg.evaluate("()=>EdCaptions.setTranscriber(async()=>({words:[]}))")   # listening has its own test (s77)
        check(name + ": Direct is on the first screen", pg.locator("#home button:visible", has_text="Direct").count() >= 1)
        pg.locator("#autoPick").set_input_files(FILES)
        pg.wait_for_selector(".dr-go", timeout=30000)
        raw = pg.evaluate(STATE)
        pg.click(".dr-styles [data-v='pulse']"); pg.click(".dr-shapes [data-v='1:1']"); pg.click(".dr-lengths [data-v='15']")
        pg.screenshot(path="/tmp/shot/dr-%s.png" % name)
        outside.clear()
        # Cancel part-way, on a slowed download so the music step is still running
        pg.evaluate("()=>{const L=EdMusicLogic,d=L.downloadTrack;window._dl=d;L.downloadTrack=async t=>{await new Promise(r=>setTimeout(r,8000));return d.call(L,t)}}")
        kept = pg.evaluate("()=>JSON.stringify([EdModel.snap(EdUI.S.p),Object.keys(EdUI.S.p.assets),EdUI.S.hist.u.length])")
        pg.click(".dr-go"); pg.wait_for_selector(".dr-stop"); pg.wait_for_timeout(2500)
        check(name + ": a ring shows progress", int(pg.get_attribute(".dr-ring", "aria-valuenow")) > 0)
        pg.screenshot(path="/tmp/shot/dr-%s-wait.png" % name)
        pg.click(".dr-stop"); pg.wait_for_selector(".dr-wait", state="detached", timeout=3000)
        check(name + ": Cancel leaves timeline, bin and undo untouched", pg.evaluate("()=>JSON.stringify([EdModel.snap(EdUI.S.p),Object.keys(EdUI.S.p.assets),EdUI.S.hist.u.length])") == kept and not pg.evaluate("()=>EdUI.S.p.director"))
        pg.evaluate("()=>{EdMusicLogic.downloadTrack=window._dl}")
        pg.wait_for_selector(".dr-go")
        pg.click(".dr-go")
        pg.wait_for_function("()=>EdUI.S.p.director", timeout=60000)
        one = pg.evaluate(STATE)
        check(name + ": the chosen shape is used", one["ratio"] == "1:1" and one["fit"], one)
        check(name + ": it cuts several shots from every file", one["n"] >= 6 and one["files"] == 3, one)
        check(name + ": close to the chosen length, with no gaps", 9 <= one["total"] <= 20 and one["gaps"] == 0, one)
        check(name + ": built-in music that needs no credit", len(one["music"]) == 1 and one["music"][0]["licence"] == "CC0" and not one["music"][0]["credit"], one["music"])
        check(name + ": music ends with the video and ducks under sound", one["music"][0]["dur"] <= one["total"] + 0.05 and one["music"][0]["duck"] > 0, one["music"])
        check(name + ": the whole pass is one undo step", one["undo"] == raw["undo"] + 1, (raw["undo"], one["undo"]))
        check(name + ": nothing was sent anywhere", not outside, outside[:3])
        pg.wait_for_timeout(800); pg.screenshot(path="/tmp/shot/dr-%s-done.png" % name)
        pg.click("#btnUndo")
        check(name + ": one Undo gives the raw clips back", pg.evaluate(STATE)["ids"] == raw["ids"])
        pg.click("#btnRedo")

        def say(words):
            pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('director')}")
            pg.fill(".dr-say", words); before = pg.evaluate("()=>EdUI.S.hist.u.length")
            pg.press(".dr-say", "Enter")
            pg.wait_for_function("n=>EdUI.S.hist.u.length>n", arg=before, timeout=60000)
            return pg.evaluate(STATE)
        warm = say("warmer, 'Lagos Days'".replace("'", '"'))
        check(name + ": a colour wish restyles without recutting", warm["ids"] == one["ids"] and min(warm["warm"]) > 0, warm)
        check(name + ": quoted words become the title", warm["titles"] == ["Lagos Days"], warm["titles"])
        slow = say("slower")
        check(name + ": a pace wish recuts from the same footage", slow["n"] < warm["n"] and slow["files"] == 3, (warm["n"], slow["n"]))
        check(name + ": recutting does not stack music or titles", len(slow["music"]) == 1 and slow["titles"] == ["Lagos Days"], slow)
        pg.wait_for_timeout(1500); pid = pg.evaluate("()=>EdUI.S.p.id")
        pg.reload(); pg.wait_for_selector(".pcard.new")
        kept_on = pg.evaluate("async id=>{const p=await EdStore.getProject(id);return Object.values(p.assets).filter(a=>a.measure&&a.measure.s.length).length}", pid)
        check(name + ": measurements survive a reload", kept_on == 3, kept_on)
        check(name + ": no page errors", not errors, errors[:3])
        c.close()
    # A hard cut, with the subject on the right before it and on the left after it
    def half(name, colour, x):
        return make(name, "-f", "lavfi", "-i", "color=c=%s:size=640x360:rate=15:duration=6" % colour, "-f", "lavfi", "-i", "testsrc2=size=110x200:rate=15:duration=6",
                    "-filter_complex", "[0][1]overlay=%d:80" % x, "-c:v", "libvpx", "-b:v", "1M")
    half("l.webm", "0x303030", 480); half("r.webm", "0xb0b0b0", 40)
    listing = os.path.join(media, "list.txt")
    open(listing, "w").write("file 'l.webm'\nfile 'r.webm'\n")
    joined = make("cut.webm", "-f", "concat", "-safe", "0", "-i", listing, "-c", "copy")
    c = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}); c.add_init_script(INIT)
    c.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("http://localhost", "blob:", "data:")) else r.abort())
    pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.locator("#autoPick").set_input_files([joined]); pg.wait_for_selector(".dr-go", timeout=30000)
    pg.click(".dr-styles [data-v='pulse']"); pg.click(".dr-shapes [data-v='9:16']"); pg.click(".dr-lengths [data-v='15']")
    pg.click(".dr-go"); pg.wait_for_function("()=>EdUI.S.p.director", timeout=60000)
    shots = pg.evaluate("()=>EdModel.mainTrack(EdUI.S.p).clips.map(c=>({from:c.in,to:c.in+c.dur*c.speed,x:EdModel.propAt(c,'x',c.dur/2)}))")
    check("cut: no shot crosses the scene boundary", all(q["to"] <= 6.01 or q["from"] >= 5.99 for q in shots), shots)
    check("cut: both scenes are used", any(q["to"] <= 6.01 for q in shots) and any(q["from"] >= 5.99 for q in shots), shots)
    check("cut: each scene is framed on its subject", all((q["x"] < -0.3) if q["to"] <= 6.01 else (q["x"] > 0.3) for q in shots), shots)
    for i, t in enumerate((1.0, None)):
        pg.evaluate("t=>{const m=EdModel.mainTrack(EdUI.S.p).clips;const k=t!=null?m.find(c=>c.in+c.dur<=6.01):m.find(c=>c.in>=5.99);EdUI.selectClip(null);EdUI.seekTo(k.start+k.dur/2)}", t)
        pg.wait_for_timeout(900); pg.screenshot(path="/tmp/shot/dr-cut-%d.png" % i)
    check("cut: no page errors", not errors, errors[:3])
    c.close()
    b.close()
print("FAILED:" if fails else "ALL PASS", fails if fails else "")
raise SystemExit(1 if fails else 0)
