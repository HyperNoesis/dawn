"""Phase 3 device-intelligence features in a real browser: timelines, track colour, SVG, image sequence, background video, ASS, privacy/RTL.
Needs a server on :8765 and /tmp/media/{a,b}.webm (tools/make-test-media.sh)."""
import io, os
from PIL import Image
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
def png(path, c):
    Image.new("RGB", (64, 36), c).save(path, "PNG")
os.makedirs("/tmp/seq", exist_ok=True)
for i, c in [(1, (200, 30, 30)), (2, (30, 200, 30)), (10, (30, 30, 200))]: png(f"/tmp/seq/f{i}.png", c)
EVIL = b'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" onload="alert(1)"><script>alert(2)</script><image href="https://evil.test/x.png"/><rect width="100" height="100" fill="#0a0" onclick="x()"/></svg>'
open("/tmp/evil.svg", "wb").write(EVIL)
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); errs = []
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("dialog", lambda d: (errs.append("DIALOG " + d.message), d.dismiss()))
    pg.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    check("module loaded", pg.evaluate("()=>typeof EdDeviceIntelligence==='object'"))
    # media: add a video so there is a track
    pg.evaluate("()=>{EdUI.S.tool='media';EdUI.S.mediaTab='dev';EdUI.renderSheet()}")
    pg.wait_for_timeout(600)
    if pg.query_selector(".ph-more summary"): pg.click(".ph-more summary")
    pg.wait_for_selector("text=Import image sequence")
    pg.locator("input[type=file][accept*='image/png']").set_input_files(["/tmp/seq/f10.png", "/tmp/seq/f2.png", "/tmp/seq/f1.png"])
    pg.wait_for_function("()=>EdUI.S.p.tracks.reduce((a,t)=>a+t.clips.length,0)>=3", timeout=20000)
    clips = pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).map(c=>({s:c.start,d:c.dur,k:c.kind||c.type}))")
    check("image sequence = 3 frames", len(clips) == 3, clips)
    ds = sorted(round(x["d"], 3) for x in clips)
    check("30 fps frame duration", all(abs(d - 1 / 30) < 0.002 for d in ds), ds)
    check("frames are back to back", all(abs(sorted(clips, key=lambda x: x["s"])[i + 1]["s"] - (sorted(clips, key=lambda x: x["s"])[i]["s"] + sorted(clips, key=lambda x: x["s"])[i]["d"])) < 0.002 for i in range(2)))
    n0 = pg.evaluate("()=>EdUI.S.p.tracks.reduce((a,t)=>a+t.clips.length,0)")
    pg.evaluate("()=>{EdUI.S.tool='media';EdUI.S.mediaTab='dev';EdUI.renderSheet()}"); pg.wait_for_timeout(600)
    if pg.query_selector(".ph-more:not([open]) summary"): pg.click(".ph-more summary")
    pg.wait_for_selector("text=Import SVG")
    pg.locator("input[type=file][accept*='svg']").set_input_files("/tmp/evil.svg")
    pg.wait_for_function("(n)=>EdUI.S.p.tracks.reduce((a,t)=>a+t.clips.length,0)>n", arg=n0, timeout=20000)
    check("SVG imported", True)
    check("SVG sanitiser strips script, handlers, external refs", pg.evaluate("""()=>{const s=EdDeviceIntelligence.sanitizeSvgText(%r);return !/script|onload|onclick|evil\\.test/i.test(s)&&/<rect/.test(s)}""" % EVIL.decode()))
    # timelines
    pg.evaluate("()=>{EdUI.S.tool=null;EdUI.renderSheet&&EdUI.renderSheet()}")
    pg.click("[data-device-hub]"); pg.click("text=Manage timelines"); pg.wait_for_selector("[data-ctl='timeline-list']")
    check("one timeline at start", pg.locator("[data-sequence]").count() == 1)
    errs_before = list(errs)
    seqs = pg.evaluate("""async()=>{const D=EdDeviceIntelligence,p=EdUI.S.p;D.ensureSequences(p);const a=p.activeSequenceId;
      D.createSequence(p,'Second',false);const b=p.activeSequenceId;const emptyB=p.tracks.reduce((n,t)=>n+t.clips.length,0);
      D.activateSequence(p,a);const backA=p.tracks.reduce((n,t)=>n+t.clips.length,0);
      D.createSequence(p,'Copy',true);const copyN=p.tracks.reduce((n,t)=>n+t.clips.length,0);
      const ids=p.sequences.map(s=>s.id);D.deleteSequence(p,p.activeSequenceId);
      return {total:ids.length,emptyB,backA,copyN,left:p.sequences.length}}""")
    check("new timeline is empty; original keeps clips; duplicate copies clips; delete works", seqs["emptyB"] == 0 and seqs["backA"] >= 4 and seqs["copyN"] == seqs["backA"] and seqs["left"] == 2, seqs)
    pg.keyboard.press("Escape")
    # undo/redo around sequence
    # background video
    pg.evaluate("()=>{EdUI.S.tool='canvas';EdUI.renderSheet()}")
    pg.wait_for_selector("text=Choose background video")
    before = pg.evaluate("()=>EdModel.mainTrack(EdUI.S.p).clips.length")
    pg.locator("input[type=file][accept='video/*']").last.set_input_files("/tmp/media/a.webm")
    pg.wait_for_function("()=>{const m=EdModel.mainTrack(EdUI.S.p);return m.clips.length===1&&m.clips[0].start===0&&(m.clips[0].kind==='video'||m.clips[0].type==='video')}", timeout=30000)
    check("background video is the only main-track clip, at 0", True)
    check("earlier main footage kept above background", pg.evaluate("()=>EdUI.S.p.tracks.some(t=>t.kind==='overlay'&&t.clips.length>=before)".replace('before', str(before))) or before == 0)
    # track colour
    pg.evaluate("()=>{EdUI.S.tool=null;EdUI.renderTimeline()}")
    check("track colour buttons present", pg.locator("[data-device-color]").count() >= 1)
    pg.evaluate("()=>{const t=EdUI.S.p.tracks[0];EdUI.edit(()=>{t.color='#ff00aa'});}")
    print("lane ids", pg.evaluate("()=>[...document.querySelectorAll('.tl-lane')].map(l=>l.className+':'+l.getAttribute('data-id'))"), pg.evaluate("()=>EdUI.S.p.tracks.map(t=>t.id)"))
    pg.wait_for_timeout(200)
    check("track colour stored and rendered", pg.evaluate("()=>EdUI.S.p.tracks[0].color==='#ff00aa'") and "rgb(255, 0, 170)" in pg.evaluate("()=>document.querySelector('.tl-lane[data-id=\"'+EdUI.S.p.tracks[0].id+'\"]').style.borderLeft"))
    # ASS
    pg.evaluate("()=>{EdUI.S.tool='captions';EdUI.renderSheet()}")
    ass = pg.evaluate("()=>{const p=EdUI.S.p;const m=EdModel.mainTrack(p);return EdDeviceIntelligence.exportASS(p,{captionsOnly:false})}")
    check("ASS has header and styles", "[Script Info]" in ass and "[V4+ Styles]" in ass and "[Events]" in ass)
    # privacy + RTL
    pg.evaluate("()=>{EdUI.S.tool=null;EdUI.renderSheet&&EdUI.renderSheet()}")
    pg.click("[data-device-hub]"); pg.click("text=Privacy dashboard"); pg.wait_for_selector("text=Device & privacy")
    check("privacy dashboard shows project count and storage", "project(s)" in pg.inner_text("body") and "Browser storage" in pg.inner_text("body"))
    pg.click("[data-act='rtl-toggle']")
    check("RTL toggle sets dir and persists", pg.evaluate("()=>document.documentElement.dir==='rtl'&&localStorage.getItem('genesis.editor.rtl')==='1'"))
    pg.click("[data-act='rtl-toggle']")
    check("RTL toggle turns off", pg.evaluate("()=>document.documentElement.dir==='ltr'"))
    check("no page errors", not errs, errs[:5]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
