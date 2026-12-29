"""The Audio screen (s74): full screen on phones, tabs, one add-and-return flow, voice from a clip, and "Post with a song".
Needs: python3 -m http.server 8765 in genesis/, Playwright Chromium."""
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

INIT = ("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    errors = []
    c = b.new_context(service_workers="block", viewport={"width": 390, "height": 844})
    c.add_init_script(INIT)
    c.route("https://genesis-signaling.onrender.com/**", lambda r: r.abort())
    pg = c.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html")
    pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("async()=>{const m=EdSfxLib.blob('impact-deep-boom');await EdUI.importBlobs([{blob:m.blob,name:'boom.wav'}])}")
    pg.wait_for_timeout(500)

    open_audio = "()=>{EdUI.selectClip(null);EdUI.openTool('audio')}"
    pg.evaluate(open_audio); pg.wait_for_selector(".mx-row[data-track-id^='genesis:']", timeout=15000)
    box = pg.evaluate("()=>{const r=document.querySelector('.sheet').getBoundingClientRect();return [r.y,r.height]}")
    check("the audio screen takes the whole phone", box == [0, 844], box)
    check("one search box", pg.locator(".sheet input[type=search]").count() == 1)
    check("music, effects and my audio tabs", pg.locator("[data-audio-tab]").all_inner_texts() == ["Music", "Effects", "My audio"])
    check("import, voiceover and text to speech are up front",
          all(pg.locator("[data-act='%s']" % a).is_visible() for a in ("audio-import", "audio-record", "open-tts")))
    check("the old stacked blocks are gone",
          pg.locator(".chip.sfx, .mx-head, .music-mood, [data-tab='online']").count() == 0)
    wide = pg.evaluate("()=>{const s=document.querySelector('#sheetBody');return s.scrollWidth-s.clientWidth}")
    check("nothing spills sideways", wide <= 0, wide)

    # a song by name that is not in the library: offered to post with, never presented as ours
    pg.fill("input[aria-label='Search music']", "last last burna")
    pg.wait_for_selector("text=No free track by that name", timeout=15000)
    card = pg.locator("[data-act='post-song']").inner_text()
    check("search offers to post with that song", "last last burna" in card and "TikTok" in card, card)
    pg.click("[data-act='post-song']")
    check("the dialog says the song is not copied", "not copied into your video" in pg.locator(".modal").last.inner_text())
    bpm = pg.evaluate("()=>[EdSound.bpmFromTaps([0,500,1000,1500,2000]),EdSound.bpmFromTaps([0,500,1000]),EdSound.beatTimes(120,2,0,3)]")
    check("tempo and beat maths", bpm == [120, 0, [0, 1, 2, 3]], bpm)
    pg.evaluate("""async()=>{const pad=document.querySelector("[data-act='tap-beat']");
      for(let i=0;i<6;i++){pad.dispatchEvent(new PointerEvent('pointerdown'));await new Promise(r=>setTimeout(r,500))}}""")
    check("tapping reads a tempo", "BPM" in pg.locator("[data-bpm]").inner_text())
    pg.click(".au-seg button:has-text('Every beat')")
    pg.evaluate("()=>EdUI.S.p.markers=[0.77]")
    pg.click("[data-act='post-save']")
    got = pg.evaluate("()=>({song:EdUI.S.p.postSong,markers:EdUI.S.p.markers,dur:EdModel.duration(EdUI.S.p)})")
    check("song is kept with the project", got["song"]["name"] == "last last burna" and 100 < got["song"]["bpm"] < 135, got["song"])
    check("beat markers added and the person's own marker kept",
          0.77 in got["markers"] and len(got["markers"]) >= 3 and max(got["markers"]) <= got["dur"], got)
    pg.wait_for_function("()=>/Posting|Post with/.test(document.querySelector(\"[data-act='post-song']\").textContent)")
    saved = pg.evaluate("""async()=>{await new Promise(r=>setTimeout(r,1500));const id=EdUI.S.p.id;
      const p=await (EdUI.Store.getProject?EdUI.Store.getProject(id):EdUI.Store.loadProject(id));return p&&p.postSong&&p.postSong.name}""")
    check("song survives saving the project", saved == "last last burna", saved)

    pg.fill("input[aria-label='Search music']", ""); pg.wait_for_selector(".mx-row[data-track-id^='genesis:']")
    pg.click(".mx-row[data-track-id^='genesis:'] .mx-add >> nth=0")
    pg.wait_for_function("()=>EdUI.S.tool===null", timeout=20000)
    n = pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(x=>x.type==='audio').length")
    check("adding music returns to the timeline with the clip", n == 2, n)

    # voice from a selected clip
    pg.wait_for_selector("[data-tool='voicefx']")
    pg.click("[data-tool='voicefx']")
    check("the clip's Voice button opens voice changer", pg.locator("[data-audio-tab='voice'].on").count() == 1 and pg.locator("text=Voice changer").count() == 1)

    # export: the reminder and the steps
    pg.evaluate("()=>{EdUI.closeTool();EdUI.openExport()}"); pg.wait_for_selector(".exsheet")
    check("export says the song is not in the file", "is not in this file" in pg.locator(".exsheet").inner_text())
    pg.click(".exsheet .btn:has-text('Cancel')")
    pg.evaluate("()=>EdSound.openPostSteps(new File(['x'],'v.mp4',{type:'video/mp4'}))")
    steps = pg.locator(".modal").last.inner_text()
    check("posting steps name the song", "last last" in steps and "Add sound" in steps, steps)
    pg.click(".modal >> text=Close")

    pg.evaluate("()=>EdSound.removeSong()")
    left = pg.evaluate("()=>({song:EdUI.S.p.postSong||null,markers:EdUI.S.p.markers})")
    check("removing the song removes only its markers", left == {"song": None, "markers": [0.77]}, left)

    # recording keeps the video in view
    wide_page = b.new_context(service_workers="block", viewport={"width": 1280, "height": 800}); wide_page.add_init_script(INIT)
    d = wide_page.new_page(); d.on("pageerror", lambda e: errors.append(str(e)))
    d.goto("http://localhost:8765/editor-pro.html"); d.wait_for_selector(".pcard.new"); d.click(".pcard.new"); d.click(".mcard .btn.key:has-text('Create')")
    d.wait_for_selector("#studio:not([hidden])"); d.evaluate(open_audio); d.wait_for_selector("[data-audio-tab]")
    w = d.evaluate("()=>document.querySelector('.sheet').getBoundingClientRect().width")
    check("on a wide screen it stays a side panel", w < 640, w)
    check("no page errors", not errors, errors[:3])
    b.close()

print("failed:", fails)
raise SystemExit(1 if fails else 0)
