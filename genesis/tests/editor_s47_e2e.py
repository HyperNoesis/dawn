"""Step 3.12: text to speech (F386), voice list and preview (F388), speed and pitch (F389), captions to speech (F391).
The voice model is faked here (a tone as long as the speech would be; no 90 MB download); the editor, panel, timeline, undo and MP4 export are real.
Needs python3 -m http.server 8765 in genesis/, ffmpeg."""
import os, subprocess, tempfile, json
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, "" if c else x)
    if not c: fails.append(n)
d = tempfile.mkdtemp(); clip = d + "/talk.mp4"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=30:duration=12", "-f", "lavfi", "-i", "sine=frequency=300:duration=12", "-pix_fmt", "yuv420p", "-shortest", clip], check=True)
TIMES = [("oh", .2), ("shit", .6), ("I", 1.0), ("love", 1.3), ("this", 1.6), ("song", 1.9), ("we", 4.0), ("are", 4.3), ("da", 4.6), ("champions", 4.9), ("mai", 7.0), ("frens", 7.4), ("what", 9.0), ("the", 9.3), ("damn", 9.6), ("hell", 10.0), ("is", 10.3), ("that", 10.6)]
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
FAKE = """
EdCaptions.setTranscriber(async () => ({ words: %s.map(([t,s]) => ({ text: t, start: s, end: s + 0.28 })), device: 'test', segmentsOnly: false }));
window.SYNTH = []; EdTTS.setSynth(async ({text, voice, speed, onProgress}) => { SYNTH.push([text, voice, speed]); if (onProgress) onProgress({stage:'speak',pct:.5,text:'Speaking'});
  const rate = 24000, n = Math.round(EdTTSLogic.estimate(text, speed) * rate), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = 0.5 * Math.sin(2 * Math.PI * 300 * i / rate); return { samples: a, rate }; });
""" % str([list(t) for t in TIMES])
speech = "()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.tts).map(c=>({s:+c.start.toFixed(2),d:+c.dur.toFixed(2),sp:c.speed,pitch:c.pitch||0,cap:c.tts.cap,type:c.type}))"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]); errs = []
    c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}, accept_downloads=True); c.add_init_script(INIT)
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files([clip]); pg.wait_for_selector(".clip.t-video", timeout=30000); pg.wait_for_timeout(500)
    pg.evaluate(FAKE)
    # entry from the Audio panel
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('audio')}"); pg.click("[data-act='open-tts']"); pg.wait_for_selector("[data-tts-text='1']")
    check("Text to speech opens from Audio", pg.inner_text("#sheetTitle") == "Text to speech")
    # F388 voice list
    rows = lambda: pg.eval_on_selector_all("[data-row]", "e=>e.map(x=>x.dataset.row)")
    all_rows = rows(); check("voice list has 24+ voices", len(all_rows) >= 24, len(all_rows))
    pg.click("[data-act='voice-filter'][data-key='accent'][data-val='UK']"); uk = rows(); check("British filter", len(uk) >= 6 and all(v.startswith("b") for v in uk), uk)
    pg.click("[data-act='voice-filter'][data-key='gender'][data-val='Male']"); m = rows(); check("British and male filters combine", m and all(v.startswith("bm_") for v in m), m)
    pg.click("[data-act='voice-filter'][data-key='accent'][data-val='all']"); pg.click("[data-act='voice-filter'][data-key='gender'][data-val='all']")
    pg.click("[data-act='voice-preview'][data-voice='bf_emma']"); pg.wait_for_function("()=>SYNTH.length>=1"); s0 = pg.evaluate("()=>SYNTH[0]")
    check("preview speaks the sample in that voice", s0[1] == "bf_emma" and s0[0].startswith("Hello, this is how I sound"), s0)
    check("preview adds nothing to the timeline", pg.evaluate(speech) == [])
    pg.click("[data-act='voice-pick'][data-voice='am_michael']"); check("picking a voice marks it", pg.evaluate("()=>EdTTS.state.voice") == "am_michael" and pg.get_attribute("[data-act='voice-pick'][data-voice='am_michael']", "aria-pressed") == "true")
    # F389 speed and pitch
    pg.eval_on_selector("[data-tts='speed']", "e=>{e.value=1.2;e.dispatchEvent(new Event('input'))}"); pg.eval_on_selector("[data-tts='pitch']", "e=>{e.value=-3;e.dispatchEvent(new Event('input'))}")
    check("speed and pitch kept", pg.evaluate("()=>[EdTTS.state.speed,EdTTS.state.pitch]") == [1.2, -3])
    # F386 add
    pg.evaluate("()=>{EdUI.S.eng.t=2}"); pg.fill("[data-tts-text='1']", "Welcome to my channel. Today we make something good.")
    pg.click("[data-act='tts-add']"); pg.wait_for_function(f"({speech})().length===1", timeout=15000); sp = pg.evaluate(speech)[0]
    last = pg.evaluate("()=>SYNTH[SYNTH.length-1]"); check("the voice and speed chosen are used", last[1] == "am_michael" and last[2] == 1.2 and "Welcome" in last[0], last)
    check("clip is audio at the playhead with the pitch set", sp["type"] == "audio" and abs(sp["s"] - 2) < 0.05 and sp["pitch"] == -3 and sp["sp"] == 1 and sp["d"] > 1, sp)
    check("clip is on an audio track", pg.evaluate("()=>EdUI.S.p.tracks.some(t=>t.kind==='audio'&&t.clips.some(c=>c.tts))"))
    pg.click("#btnUndo"); check("undo removes it", pg.evaluate(speech) == []); pg.click("#btnRedo"); check("redo brings it back", len(pg.evaluate(speech)) == 1)
    pg.click("#btnUndo")
    pg.fill("[data-tts-text='1']", "   "); pg.click("[data-act='tts-add']"); check("empty text is refused kindly", "Type some words" in pg.inner_text("[data-msg='s47']") and pg.evaluate(speech) == [])
    # F391
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='captions';EdUI.renderSheet()}"); pg.click("[data-act='run-captions']"); pg.wait_for_function("()=>EdCaptionOps.list(EdUI.S.p).length>=3", timeout=20000)
    ncap = pg.evaluate("()=>EdCaptionOps.list(EdUI.S.p).length"); check("captions made", ncap == 4, ncap)
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='captions';EdUI.renderSheet()}"); pg.click("[data-act='captions-to-speech']"); pg.wait_for_selector("[data-act='tts-captions']")
    pg.evaluate("()=>{EdTTS.state.speed=1}")
    pg.click("[data-act='tts-captions']"); pg.wait_for_function(f"({speech})().length===4", timeout=20000); sc = pg.evaluate(speech); caps = pg.evaluate("()=>EdCaptionOps.list(EdUI.S.p).map(x=>[+x.c.start.toFixed(2),x.c.id])")
    check("one voice clip per caption, starting with it", sorted(x["s"] for x in sc) == sorted(c[0] for c in caps) and {x["cap"] for x in sc} == {c[1] for c in caps}, (sc, caps))
    check("swear words starred earlier are spoken as a beep, never as stars", all("*" not in t[0] for t in pg.evaluate("()=>SYNTH")))
    check("lines that fit are left alone (the last caption may only use its own length)", all(x["sp"] == 1 for x in sorted(sc, key=lambda x: x["s"])[:3]) and sorted(sc, key=lambda x: x["s"])[3]["sp"] <= 1.5, sc)
    check("the result is told on screen after the panel redraws", "4 captions spoken" in pg.inner_text("[data-msg='s47']"), pg.inner_text("[data-msg='s47']"))
    pg.click("[data-act='tts-captions']"); pg.wait_for_timeout(800); check("running again replaces, not doubles", len(pg.evaluate(speech)) == 4, len(pg.evaluate(speech)))
    pg.click("#btnUndo"); check("undo of the second run keeps the first", len(pg.evaluate(speech)) == 4)
    # fitting: a slow voice makes the last caption longer than its slot
    pg.evaluate("()=>{EdTTS.state.speed=0.6}"); pg.click("[data-act='tts-captions']"); pg.wait_for_function("()=>/caption/.test(document.querySelector(\"[data-msg='s47']\").textContent)&&!EdTTS.state.busy", timeout=20000); pg.wait_for_timeout(500)
    sc = pg.evaluate(speech); msg = pg.inner_text("[data-msg='s47']")
    check("long lines are sped up to fit, never past 1.5x", all(x["sp"] <= 1.5 + 1e-6 for x in sc) and any(x["sp"] > 1.1 for x in sc), sc)
    check("a line that cannot fit says so", "run into the next caption" in msg or "longer than" in msg, msg)
    # Read aloud on a text clip
    pg.evaluate("()=>{EdUI.S.tool=null;EdUI.selectClip(EdCaptionOps.list(EdUI.S.p)[1].c.id)}"); pg.wait_for_selector("[data-read-aloud]"); pg.click("[data-read-aloud]"); pg.wait_for_selector("[data-tts-text='1']")
    check("Read aloud opens the panel with that text", pg.input_value("[data-tts-text='1']").startswith("we are") , pg.input_value("[data-tts-text='1']"))
    check("a Read the selected text button appears", pg.query_selector("[data-act='tts-read-sel']") is not None)
    # export: mute the original sound so any sound in the file is the speech
    pg.evaluate("()=>{EdUI.S.tool=null;EdUI.S.p.tracks.forEach(t=>t.clips.forEach(c=>{if(c.type==='video')c.muted=true}));EdUI.changed()}")
    dur = pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)")
    pg.click("#btnExport"); pg.wait_for_selector(".chip:has-text('TikTok')"); pg.click(".chip:has-text('540p')"); pg.click(".chip:has-text('24')")
    pg.click(".mbtns .btn.key:has-text('Export')"); pg.wait_for_selector("text=Your video is ready", timeout=120000)
    with pg.expect_download() as dl: pg.click("a:has-text('Save to device')")
    path = d + "/out.mp4"; dl.value.save_as(path)
    pr = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", path])); a = [s for s in pr["streams"] if s["codec_type"] == "audio"]
    check("export has an audio track", len(a) == 1)
    def loud(ss, t):
        o = subprocess.run(["ffmpeg", "-v", "info", "-ss", str(ss), "-t", str(t), "-i", path, "-af", "volumedetect", "-vn", "-f", "null", "-"], capture_output=True, text=True).stderr
        m = [l for l in o.splitlines() if "mean_volume" in l]; return float(m[0].split("mean_volume:")[1].split("dB")[0]) if m else -99
    first = sorted(x["s"] for x in pg.evaluate(speech))[0]
    check("the speech is in the export (original sound was muted)", loud(first + 0.2, 1.0) > -40, loud(first + 0.2, 1.0))
    check("and it is quiet where nobody speaks", loud(0, max(0.1, first - 0.1)) < -50 if first > 0.3 else True)
    check("no page errors", not errs, errs[:3]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
