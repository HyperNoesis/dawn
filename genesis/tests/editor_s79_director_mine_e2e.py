"""Your style (s75): save the pieces with a font, a colour and a logo; the same piece gives the same edit in a new project.
Needs: python3 -m http.server 8765 in genesis/, ffmpeg, Playwright Chromium."""
import json, os, subprocess, tempfile
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

media = tempfile.mkdtemp(prefix="mine-")
def ff(name, *args):
    path = os.path.join(media, name)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args, path], check=True)
    return path
FILES = [ff("a.webm", "-f", "lavfi", "-i", "testsrc2=size=320x568:rate=15:duration=12", "-f", "lavfi", "-i", "sine=frequency=330:duration=12", "-c:v", "libvpx", "-c:a", "libopus"),
         ff("b.webm", "-f", "lavfi", "-i", "mandelbrot=size=568x320:rate=15", "-t", "9", "-c:v", "libvpx")]
LOGO = ff("logo.png", "-f", "lavfi", "-i", "color=c=0xe04880:size=900x300", "-frames:v", "1")
WORDS = [{"text": w, "start": 1 + i * 0.6, "end": 1.5 + i * 0.6} for i, w in enumerate("Hello from the campus today.".split())]
KEYS = ["style", "ratio", "len", "pace", "cuts", "warm", "light", "mono", "order", "slow", "tail", "music", "captions"]

STATE = """()=>{const S=EdUI.S,all=S.p.tracks.flatMap(t=>t.clips),main=EdModel.mainTrack(S.p).clips;
  return {id:S.p.id,ratio:S.p.ratio,settings:S.p.director&&S.p.director.settings,total:main.reduce((n,c)=>n+c.dur,0),
    title:all.filter(c=>c.type==='text'&&!c.cap).map(c=>[c.text.str,c.text.font,c.text.color]),
    caps:all.filter(c=>c.cap).map(c=>[c.text.font,c.text.color]),
    logo:all.filter(c=>c.brandLogo).map(c=>({dur:c.dur,s:c.tf.s,has:!!S.blobs[c.assetId]})),
    footage:EdDirect.sources().length,undo:S.hist.u.length}}"""
ROWS = "()=>[...document.querySelectorAll('.dr-piece[aria-checked=true]')].map(n=>n.dataset.v)"

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    c = b.new_context(service_workers="block", viewport={"width": 390, "height": 844})
    c.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    c.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("http://localhost", "blob:", "data:")) else r.abort())
    pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.evaluate("w=>EdCaptions.setTranscriber(async()=>({words:w}))", WORDS)

    def panel():
        pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('director')}"); pg.wait_for_selector(".dr-say")
    def direct(words=""):
        panel(); n = pg.evaluate("()=>EdUI.S.hist.u.length"); pg.fill(".dr-say", words); pg.press(".dr-say", "Enter")
        pg.wait_for_function("n=>EdUI.S.hist.u.length>n&&!document.querySelector('.dr-wait')", arg=n, timeout=90000)
        return pg.evaluate(STATE)

    pg.locator("#autoPick").set_input_files(FILES); pg.wait_for_selector(".dr-go", timeout=30000)
    pg.click(".dr-styles [data-v='pulse']"); pg.click(".dr-shapes [data-v='1:1']"); pg.click(".dr-lengths [data-v='15']")
    first = direct("warmer")
    panel(); pg.click(".dr-styles [data-v='mine']"); pg.wait_for_selector(".dr-save")
    pg.fill(".dr-colour", "#ff0000"); pg.select_option(".dr-font", "Georgia, serif")
    with pg.expect_file_chooser() as fc: pg.click("[data-act='style-logo']")
    fc.value.set_files(LOGO); pg.wait_for_selector(".dr-logo img")
    pg.screenshot(path="/tmp/shot/mine-save.png")
    pg.click("[data-act='style-save']"); pg.wait_for_selector(".dr-save", state="detached")
    saved = pg.evaluate("()=>JSON.parse(localStorage.getItem('genesis.director.style.v1'))")
    check("the pieces, font, colour and logo are saved", [saved["settings"][k] for k in ("style", "ratio", "len", "warm")] == ["pulse", "1:1", 15, 15]
          and saved["font"] == "Georgia, serif" and saved["color"] == "#ff0000" and saved["logo"].startswith("data:image/"), {k: saved[k] for k in ("settings", "font", "color")})
    check("the new piece is chosen", "mine" in pg.evaluate(ROWS), pg.evaluate(ROWS))

    # a new project
    pg.click("#btnClose"); pg.wait_for_selector(".pcard.new")
    pg.locator("#autoPick").set_input_files(FILES); pg.wait_for_selector(".dr-go", timeout=30000)
    pg.wait_for_function("id=>EdUI.S.p.id!==id", arg=first["id"]); panel()
    check("a new project starts on the plain pieces", "mine" not in pg.evaluate(ROWS), pg.evaluate(ROWS))
    pg.click(".dr-styles [data-v='mine']")
    check("one tap moves all three rows", pg.evaluate(ROWS) == ["mine", "1:1", "15"], pg.evaluate(ROWS))
    pg.screenshot(path="/tmp/shot/mine-panel.png")
    before = pg.evaluate(STATE)
    st = direct('"Campus"')
    check("a saved piece gives the same settings in a new project", all(st["settings"][k] == saved["settings"][k] for k in KEYS), st["settings"])
    check("in the saved shape", st["ratio"] == "1:1", st["ratio"])
    check("the title wears the font and colour", st["title"] == [["Campus", "Georgia, serif", "#ff0000"]], st["title"])
    check("so do the captions", st["caps"] and all(x == ["Georgia, serif", "#ff0000"] for x in st["caps"]), st["caps"])
    check("the logo covers the whole video", len(st["logo"]) == 1 and abs(st["logo"][0]["dur"] - st["total"]) < 0.01 and st["logo"][0]["has"], st)
    check("the logo is not taken for footage", st["footage"] == 2, st["footage"])
    pg.wait_for_timeout(900); pg.screenshot(path="/tmp/shot/mine-done.png")
    pg.click("#btnUndo")
    check("one Undo takes it all back", pg.evaluate(STATE)["logo"] == [] and pg.evaluate(STATE)["title"] == before["title"])
    pg.click("#btnRedo")
    again = direct("warmer")
    check("a restyle keeps the look", len(again["logo"]) == 1 and again["title"][0][1:] == ["Georgia, serif", "#ff0000"], again)

    panel(); pg.click(".dr-styles [data-v='film']")
    plain = direct("")
    check("a built-in piece leaves the look behind", not plain["logo"] and not plain["settings"].get("mine") and all(x[0] != "Georgia, serif" for x in plain["caps"]), plain)

    panel(); pg.click(".dr-styles [data-v='mine']"); pg.click(".dr-styles [data-v='mine']"); pg.wait_for_selector(".dr-save")
    pg.click("[data-act='style-delete']"); pg.wait_for_selector(".dr-save", state="detached")
    check("it can be deleted", pg.inner_text(".dr-piece[data-v='mine'] i") == "＋" and "mine" not in pg.evaluate(ROWS), pg.evaluate(ROWS))
    check("no page errors", not errors, errors[:3])
    b.close()

print("ALL PASS" if not fails else "FAILED: %s" % fails)
raise SystemExit(1 if fails else 0)
