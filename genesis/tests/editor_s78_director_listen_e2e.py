"""The Director listens (s75): shots start and end between words, long silences go, captions come from the same words,
and without a speech model the edit still happens. Speech is faked with EdCaptions.setTranscriber.
Needs: python3 -m http.server 8765 in genesis/, ffmpeg, Playwright Chromium."""
import json, os, subprocess, tempfile
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

media = tempfile.mkdtemp(prefix="listen-")
def ff(name, *args):
    path = os.path.join(media, name)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args, path], check=True)
    return path

# five sentences with two long silences; the tone is only on while someone "speaks"
SENTENCES = [(1.0, 3.4, "Welcome to the campus tour today."), (4.0, 6.8, "This is where we all meet."),
             (12.0, 15.5, "The library stays open very late."), (15.9, 19.0, "Come and see it for yourself."),
             (24.0, 27.0, "Thank you and see you soon.")]
WORDS = []
for a, b, text in SENTENCES:
    parts = text.split(); step = (b - a) / len(parts)
    WORDS += [{"text": w, "start": round(a + i * step, 2), "end": round(a + (i + 1) * step - 0.04, 2)} for i, w in enumerate(parts)]
TONE = "aevalsrc='0.5*sin(2*PI*220*t)*(%s)':d=30" % "+".join("between(t,%s,%s)" % (a, b) for a, b, _ in SENTENCES)
FILES = [ff("talk.webm", "-f", "lavfi", "-i", "testsrc2=size=320x568:rate=15:duration=30", "-f", "lavfi", "-i", TONE, "-c:v", "libvpx", "-c:a", "libopus"),
         ff("view.webm", "-f", "lavfi", "-i", "mandelbrot=size=568x320:rate=15", "-t", "9", "-c:v", "libvpx")]

FAKE = """words=>{window.heard=0;window.hang=false;EdCaptions.setTranscriber(async audio=>{window.heard++;
  if(window.hang) await new Promise(()=>{}); return {words: audio.length>16000*20?words:[]}})}"""
STATE = """()=>{const S=EdUI.S,m=EdModel.mainTrack(S.p).clips,talk=Object.keys(S.p.assets).find(id=>S.p.assets[id].name.startsWith('talk'));
  return {shots:m.map(c=>({id:c.id,talk:c.assetId===talk,from:c.in,to:c.in+c.dur*c.speed,at:c.start,dur:c.dur,speed:c.speed})),
    caps:S.p.tracks.flatMap(t=>t.clips).filter(c=>c.cap).map(c=>({cap:c.cap,at:c.start,dur:c.dur,text:c.text.str})),
    saved:(S.p.assets[talk].heard||{}).w,undo:S.hist.u.length}}"""
KEPT = "()=>JSON.stringify([EdModel.snap(EdUI.S.p),Object.keys(EdUI.S.p.assets),EdUI.S.hist.u.length])"

def inside(t): return [w["text"] for w in WORDS if w["start"] + 0.003 < t < w["end"] - 0.003]

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    def page():
        c = b.new_context(service_workers="block", viewport={"width": 390, "height": 844})
        c.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
        c.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("http://localhost", "blob:", "data:")) else r.abort())
        pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
        return c, pg, errors
    def upload(pg):
        pg.locator("#autoPick").set_input_files(FILES); pg.wait_for_selector(".dr-go", timeout=30000)
    def start(pg, words):
        pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('director')}"); pg.wait_for_selector(".dr-say")
        n = pg.evaluate("()=>EdUI.S.hist.u.length"); pg.fill(".dr-say", words); pg.press(".dr-say", "Enter"); return n
    def done(pg, n):
        pg.wait_for_function("n=>EdUI.S.hist.u.length>n&&!document.querySelector('.dr-wait')", arg=n, timeout=90000)
        return pg.evaluate(STATE), pg.inner_text("#toast")
    def edges(name, st):
        bad = [(round(s["from"], 3), round(s["to"], 3), inside(s["from"]) + inside(s["to"])) for s in st["shots"] if s["talk"] and (inside(s["from"]) or inside(s["to"]))]
        check(name + ": no shot begins or ends inside a word", not bad, bad)

    c, pg, errors = page(); pg.evaluate(FAKE, WORDS); upload(pg)

    pg.evaluate("()=>{window.hang=true}")
    kept = pg.evaluate(KEPT); start(pg, "clean 30 seconds"); pg.wait_for_function("()=>window.heard>0", timeout=60000)
    pg.click(".dr-stop"); pg.wait_for_selector(".dr-wait", state="detached", timeout=3000)
    check("Cancel while listening leaves the project untouched", pg.evaluate(KEPT) == kept)
    pg.evaluate("()=>{window.hang=false;window.heard=0}")

    st, toast = done(pg, start(pg, "clean 30 seconds"))
    talk = [s for s in st["shots"] if s["talk"]]
    check("the talk is used", len(talk) >= 3, st["shots"])
    edges("30 s", st)
    check("talk plays at normal speed", all(abs(s["speed"] - 1) < 1e-6 for s in talk), talk)
    quiet = [max(0, min(s["to"], b_) - max(s["from"], a)) for s in talk for a, b_ in ((6.8, 12.0), (19.0, 24.0))]
    check("long silences are dropped", max(quiet) < 0.4, talk)
    check("shots run forward through the talk", [s["from"] for s in talk] == sorted(s["from"] for s in talk), talk)
    ids = {s["id"]: s for s in st["shots"]}
    said = [w["text"] for w in WORDS if any(s["from"] - 0.01 <= w["start"] and w["end"] <= s["to"] + 0.01 for s in talk)]
    check("captions say exactly the words in the cut", " ".join(c_["text"] for c_ in st["caps"]).split() == said, (st["caps"], said))
    check("every caption sits on its own shot", all(c_["cap"] in ids and c_["at"] >= ids[c_["cap"]]["at"] - 0.01 and c_["at"] + c_["dur"] <= ids[c_["cap"]]["at"] + ids[c_["cap"]]["dur"] + 0.01 for c_ in st["caps"]), st["caps"])
    check("the words are kept with the file", st["saved"] and len(st["saved"]) == len(WORDS), st["saved"])
    mid = st["caps"][1]; pg.evaluate("t=>EdUI.seekTo(t)", mid["at"] + mid["dur"] / 2); pg.wait_for_timeout(900); pg.screenshot(path="/tmp/shot/listen.png")

    calls = pg.evaluate("()=>window.heard")
    st2, toast = done(pg, start(pg, "pulse 15 seconds"))
    edges("15 s", st2)
    check("a second pass does not listen again", pg.evaluate("()=>window.heard") == calls, (calls, pg.evaluate("()=>window.heard")))
    check("captions are replaced, not piled up", all(c_["cap"] in {s["id"] for s in st2["shots"]} for c_ in st2["caps"]), st2["caps"])

    st3, _ = done(pg, start(pg, "no captions"))
    check("'no captions' removes them and keeps the cut", not st3["caps"] and [s["id"] for s in st3["shots"]] == [s["id"] for s in st2["shots"]], st3["caps"])
    st4, _ = done(pg, start(pg, "add captions"))
    check("'add captions' brings them back", len(st4["caps"]) == len(st2["caps"]), (len(st4["caps"]), len(st2["caps"])))
    pg.click("#btnUndo")
    check("one Undo takes it back", not pg.evaluate(STATE)["caps"])
    check("no page errors", not errors, errors[:3]); c.close()

    # no stand-in and no network: the real engine cannot be had
    c, pg, errors = page(); upload(pg)
    st, toast = done(pg, start(pg, "clean 15 seconds"))
    check("without a speech model the edit still happens", len(st["shots"]) >= 3 and not st["caps"], st)
    check("and says so", "without listening" in toast, toast)
    check("and will try again next time", st["saved"] is None, st["saved"])
    check("no page errors without a model", not errors, errors[:3]); c.close()
    b.close()

print("ALL PASS" if not fails else "FAILED: %s" % fails)
raise SystemExit(1 if fails else 0)
