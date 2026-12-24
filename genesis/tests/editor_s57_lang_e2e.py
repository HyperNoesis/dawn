"""Step 3.12 F387: other-language voices (preview) in the Text to speech panel. The voice models are faked (a tone); panel, routing, timeline are real.
Needs python3 -m http.server 8765 in genesis/, ffmpeg."""
import subprocess, tempfile
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, "" if c else x)
    if not c: fails.append(n)
d = tempfile.mkdtemp(); clip = d + "/talk.mp4"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=30:duration=6", "-f", "lavfi", "-i", "sine=frequency=300:duration=6", "-shortest", "-pix_fmt", "yuv420p", clip], check=True)
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
FAKE = """window.SYNTH = []; EdTTS.setSynth(async ({text, voice, speed}) => { SYNTH.push([text, voice, speed]); const rate = 22050, n = Math.round(EdTTSLogic.estimate(text, speed) * rate), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = 0.5 * Math.sin(2 * Math.PI * 300 * i / rate); return { samples: a, rate }; });"""
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]); errs = []
    c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); c.add_init_script(INIT)
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files([clip]); pg.wait_for_selector(".clip.t-video", timeout=30000); pg.wait_for_timeout(500)
    pg.evaluate(FAKE); pg.evaluate("()=>{window.VS=window.VS||{};VS.config=VS.config||{};VS.config.testOtherVoices=true}")
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('audio')}"); pg.click("[data-act='open-tts']"); pg.wait_for_selector("[data-tts-text='1']")
    chips = lambda: pg.eval_on_selector_all("[data-key='lang']", "e=>e.map(x=>x.dataset.val)")
    check("no language chips while the preview is off", chips() == [], chips())
    check("no other-language voice rows while the preview is off", pg.locator("[data-lang]").count() == 0)
    pg.check("[data-tts-preview='1']"); pg.wait_for_timeout(200)
    ch = chips(); check("language chips appear with the preview on", ch[:3] == ["all", "en", "es"] and "fr" in ch and "hi" in ch and "sw" in ch, ch)
    check("Yoruba, Hausa and Igbo are not offered", not any(x in ch for x in ("yo", "ha", "ig")), ch)
    pg.click("[data-key='lang'][data-val='es']"); pg.wait_for_timeout(200)
    rows = pg.eval_on_selector_all("[data-row]", "e=>e.map(x=>x.dataset.row)")
    check("Spanish shows its two voices", rows == ["pp_es_ES-davefx-medium", "pp_es_MX-ald-medium"], rows)
    pg.click("[data-act='voice-preview'][data-voice='pp_es_ES-davefx-medium']"); pg.wait_for_function("window.SYNTH.length>0")
    s = pg.evaluate("SYNTH[SYNTH.length-1]"); check("Hear sends the Spanish voice a Spanish sample", s[1] == "pp_es_ES-davefx-medium" and s[0].startswith("Hola"), s)
    pg.click("[data-act='voice-pick'][data-voice='pp_es_ES-davefx-medium']"); pg.fill("[data-tts-text='1']", "Hola, esto es una prueba."); pg.click("[data-act='tts-add']")
    pg.wait_for_function("EdUI.S.p.tracks.flatMap(t=>t.clips).some(c=>c.tts)", timeout=15000)
    v = pg.evaluate("EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.tts).map(c=>c.tts.v)"); check("speech lands on the timeline with that voice", v == ["pp_es_ES-davefx-medium"], v)
    pg.click("[data-tts-preview='1']"); pg.wait_for_timeout(200)
    check("turning the preview off puts back an English voice", pg.evaluate("EdTTS.state.voice") == "af_heart" and pg.locator("[data-lang]").count() == 0, pg.evaluate("EdTTS.state.voice"))
    check("no page errors", not errs, errs)
    br.close()
print("failed:", fails)
raise SystemExit(1 if fails else 0)
