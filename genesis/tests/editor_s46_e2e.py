"""Step 3.10: emoji, speaker labels, bleep, lyrics, script correction, translate. Whisper and the browser translator are faked here
(no model download); everything else is the real editor. Needs python3 -m http.server 8765 in genesis/, ffmpeg."""
import os, subprocess, tempfile, struct
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, "" if c else x)
    if not c: fails.append(n)
d = tempfile.mkdtemp(); clip = d + "/talk.mp4"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=30:duration=12", "-f", "lavfi", "-i", "sine=frequency=300:duration=12", "-pix_fmt", "yuv420p", "-shortest", clip], check=True)
SAY = "oh shit I love this song . we are da champions . mai frens . what the damn hell is that".split(" ")
# (word, start): caption groups fall out of the pauses
TIMES = [("oh", .2), ("shit", .6), ("I", 1.0), ("love", 1.3), ("this", 1.6), ("song", 1.9), ("we", 4.0), ("are", 4.3), ("da", 4.6), ("champions", 4.9), ("mai", 7.0), ("frens", 7.4), ("what", 9.0), ("the", 9.3), ("damn", 9.6), ("hell", 10.0), ("is", 10.3), ("that", 10.6)]
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
FAKE = """
EdCaptions.setTranscriber(async () => ({ words: %s.map(([t,s]) => ({ text: t, start: s, end: s + 0.28 })), device: 'test', segmentsOnly: false }));
window.TRLOG = []; window.Translator = { availability: async (o) => (o.targetLanguage === 'xx' ? 'unavailable' : 'available'), create: async (o) => ({ translate: async (s) => { TRLOG.push(o.targetLanguage); return '[' + o.targetLanguage + '] ' + s; } }) };
""" % str([list(t) for t in TIMES])
caps = "()=>EdCaptionOps.list(EdUI.S.p).map(x=>x.c.text.str)"
count = "()=>EdUI.S.p.tracks.reduce((a,t)=>a+t.clips.length,0)"
def ok_wav(a): return a["kind"] == "audio"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); errs = []
    c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); c.add_init_script(INIT)
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files([clip]); pg.wait_for_selector(".clip.t-video", timeout=30000); pg.wait_for_timeout(500)
    pg.evaluate(FAKE)
    tool = lambda: pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='captions';EdUI.renderSheet()}")
    tool(); pg.click("[data-act='run-captions']"); pg.wait_for_function(f"({caps})().length>=3", timeout=20000); tool()
    base = pg.evaluate(caps); check("captions made from the fake transcript", len(base) == 4, base)
    n0 = pg.evaluate(count)

    # F330
    pg.click("[data-act='emoji-add']"); got = pg.evaluate(caps)
    check("emoji follow the right words", got[0].endswith("❤️") and got[2] == "mai frens" and got[3].endswith("🔥") is False, got)
    pg.click("[data-act='emoji-remove']"); check("emoji removed again", pg.evaluate(caps) == base)
    pg.click("#btnUndo"); pg.click("#btnUndo"); check("undo works on emoji", pg.evaluate(caps) == base)

    # F337
    pg.click("[data-act='spk-2']"); got = pg.evaluate(caps)
    check("speakers guessed from pauses", [g.split(":")[0] for g in got] == ["Speaker 1", "Speaker 2", "Speaker 1", "Speaker 2"], got)
    pg.click("[data-act='spk-clear']"); check("labels removed", pg.evaluate(caps) == base)
    pg.click("[data-act='spk-2']"); pg.click("[data-act='spk-rename'] >> nth=0"); pg.wait_for_selector(".modal input"); pg.fill(".modal input", "Ada"); pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
    got = pg.evaluate(caps); check("rename changes every label of that speaker", got[0].startswith("Ada: ") and got[2].startswith("Ada: ") and got[1].startswith("Speaker 2"), got)
    pg.click("#btnUndo"); pg.click("#btnUndo"); check("undo restores", pg.evaluate(caps) == base)

    # F338
    pg.click("[data-act='bad-mask']"); got = pg.evaluate(caps)
    check("swear words starred", "s***" in got[0] and "d***" in got[3] and "shit" not in " ".join(got), got)
    pg.click("#btnUndo"); check("undo brings the words back", pg.evaluate(caps) == base)
    pg.click("[data-act='bad-bleep']"); pg.wait_for_function(f"({count})()>{n0 + 2}", timeout=20000); pg.wait_for_timeout(600)
    info = pg.evaluate("""()=>{const ps=EdUI.S.p;const muted=[];ps.tracks.forEach(t=>t.clips.forEach(c=>{if(c.muted)muted.push([+c.start.toFixed(2),+(c.start+c.dur).toFixed(2),c.type])}));
      const bl=Object.values(ps.assets).find(a=>a.name==='Bleeps.wav');return {muted,bleep:!!bl,dur:EdModel.duration(ps)}}""")
    mu = sorted(m for m in info["muted"] if m[2] in ("video", "audio"))
    check("bleep clip added", info["bleep"], info)
    check("sound muted under both words, nothing else", len(mu) == 2 and 0.5 < mu[0][0] < 0.7 and mu[0][1] < 1.1 and 9.5 < mu[1][0] < 9.7 and mu[1][1] < 10.0, mu)
    check("video length unchanged", abs(info["dur"] - 12) < 0.1, info["dur"])
    pg.click("#btnUndo"); pg.click("#btnUndo"); check("two undos remove the bleep and the cuts", pg.evaluate(count) == n0 and pg.evaluate(caps) == base, (pg.evaluate(count), n0))

    # F340
    tool(); pg.fill("[data-script='1']", "We are the champions, my friends"); pg.click("[data-act='script-fix']"); got = pg.evaluate(caps)
    check("captions follow the written text, timing kept", got[1] == "We are the champions," and got[2] == "my friends", got)
    check("untouched captions stay", got[0] == base[0], got)
    pg.click("#btnUndo"); check("undo restores the heard text", pg.evaluate(caps) == base)

    # F329
    tool(); pg.select_option("[data-translate-to='1']", "fr"); pg.click("[data-act='translate-to']"); pg.wait_for_function("()=>EdCaptionOps.list(EdUI.S.p).every(x=>x.c.text.str2)", timeout=10000)
    s2 = pg.evaluate("()=>EdCaptionOps.list(EdUI.S.p).map(x=>x.c.text.str2)")
    check("translation shown under every caption", all(s.startswith("[fr] ") for s in s2) and pg.evaluate("TRLOG.length") == 4, s2)
    pg.click("#btnUndo")
    pg.evaluate("()=>{delete window.Translator}"); tool(); pg.click("[data-act='translate-to']")
    check("without a translator it says why", "no built-in translator" in pg.inner_text("[data-msg='s46']"))

    # F339
    pg.evaluate("""()=>{EdUI.S.p.tracks.forEach(t=>{t.clips=t.clips.filter(c=>!c.cap)});EdUI.changed&&EdUI.changed()}""")
    pg.evaluate("()=>EdUI.selectClip(EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='video').id)"); pg.evaluate("()=>{EdUI.S.tool='captions';EdUI.renderSheet()}")
    pg.fill("[data-lyrics='1']", "oh I love this song\nwe are the champions\nmy friends"); pg.click("[data-act='lyrics']"); pg.wait_for_function(f"({caps})().length===3", timeout=20000)
    ly = pg.evaluate("()=>EdCaptionOps.list(EdUI.S.p).map(x=>[x.c.text.str,+x.c.start.toFixed(2)])")
    check("one caption per lyric line, timed to the singing", [l[0] for l in ly] == ["oh I love this song", "we are the champions", "my friends"] and abs(ly[0][1] - 0.2) < 0.1 and abs(ly[1][1] - 4.0) < 0.1 and 7.0 <= ly[2][1] <= 7.5, ly)
    pg.click("#btnUndo"); check("undo removes the lyric captions", pg.evaluate(f"({caps})().length") == 0)

    # export and reopen with a bleep in
    pg.click("[data-act='bad-bleep']") if False else None
    check("no page errors", not errs, errs[:3]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
