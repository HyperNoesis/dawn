"""Step 3.11: music in the Audio panel (Audius, ccMixter, Saved, mini player). The two services are faked with route():
the real ones cannot be reached from the build machine. Needs python3 -m http.server 8765 in genesis/, ffmpeg."""
import json, subprocess, tempfile, re
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, "" if c else x)
    if not c: fails.append(n)
d = tempfile.mkdtemp(); clip = d + "/c.mp4"; wav = d + "/s.wav"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=30:duration=4", "-pix_fmt", "yuv420p", clip], check=True)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=3", wav], check=True)
WAV = open(wav, "rb").read()
AUD = [{"id": "a1", "title": "Lagos Nights", "duration": 200, "genre": "Afrobeats", "license": "All rights reserved", "user": {"name": "Tunde"}, "artwork": {}, "permalink": "/t/lagos"},
       {"id": "a2", "title": "Open Road", "duration": 180, "genre": "Pop", "license": "CC BY", "user": {"name": "Ada"}, "artwork": {}, "permalink": "/a/road"}]
MIX = [{"upload_id": 1, "upload_name": "Chill Loop", "user_name": "mixer", "license_name": "Attribution (3.0)", "file_page_url": "https://ccmixter.org/files/x/1",
        "files": [{"download_url": "https://ccmixter.org/content/x/chill.mp3", "file_format_info": {"default-ext": "mp3", "ps": "2:10"}}]}]
calls = []
def route(r):
    u = r.request.url; calls.append(u)
    if "api.audius.co" in u and "/stream" in u or u.endswith(".mp3"): return r.fulfill(status=200, body=WAV, content_type="audio/wav", headers={"access-control-allow-origin": "*"})
    cors = {"access-control-allow-origin": "*"}
    if "api.audius.co" in u:
        data = [t for t in AUD if "lagos" in u.lower() and "search" in u and t["id"] == "a1" or "search" not in u]
        return r.fulfill(status=200, body=json.dumps({"data": data}), content_type="application/json", headers=cors)
    if "ccmixter.org/api" in u: return r.fulfill(status=200, body=json.dumps(MIX), content_type="application/json", headers=cors)
    r.continue_()
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
count = "()=>EdUI.S.p.tracks.reduce((a,t)=>a+t.clips.length,0)"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]); errs = []
    c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); c.add_init_script(INIT)
    for pat in ["**/api.audius.co/**", "**/ccmixter.org/**"]: c.route(pat, route)
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files([clip]); pg.wait_for_selector(".clip.t-video", timeout=30000)
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='audio';EdUI.renderSheet()}")
    pg.wait_for_selector("[data-lib='browse'] [data-track]")
    check("no Apple Music or bundled library left", pg.locator("[data-lib='music']").count() == 0 and not any("itunes" in u for u in calls))
    check("Discover lists Audius tracks", pg.locator("[data-track][data-src='audius']").count() == 2)
    check("a rights-reserved track is flagged", pg.locator("[data-track='Lagos Nights'] [data-licence='locked']").count() == 1)
    check("a CC BY track is marked free", pg.locator("[data-track='Open Road'] [data-licence='free']").count() == 1)
    pg.click("[data-track='Open Road'] [data-play]"); pg.wait_for_function("()=>!document.querySelector('[data-box=player]').hidden", timeout=5000)
    check("mini player opens with the title", "Open Road" in pg.locator("[data-box='player']").inner_text())
    pg.wait_for_function("()=>document.querySelector('[data-act=player-toggle]').textContent==='⏸'", timeout=5000); pg.click("[data-act='player-toggle']")
    pg.wait_for_function("()=>document.querySelector('[data-act=player-toggle]').textContent==='▶'", timeout=5000); check("player plays then pauses", True)
    pg.click("[data-track='Open Road'] [data-act='save']"); pg.click("[data-music-tab='saved']"); pg.wait_for_selector("[data-track='Open Road']")
    check("saved track shows in Saved", pg.locator("[data-track]").count() == 1)
    pg.click("[data-music-tab='free']"); pg.wait_for_selector("[data-track][data-src='ccmixter']")
    check("Free tab lists ccMixter, nothing locked", pg.locator("[data-src='ccmixter']").count() == 1 and pg.locator("[data-licence='locked']").count() == 0 and not any("openverse" in u for u in calls))
    n = pg.evaluate(count); pg.click("[data-track='Chill Loop'] [data-act='add-track']"); pg.wait_for_function(f"({count})() === {n + 1}", timeout=20000)
    check("free track lands on the timeline with no prompt", True)
    provenance = pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.musicSource)?.musicSource || null")
    check("timeline clip retains licence and attribution provenance", bool(provenance and provenance.provider == "ccmixter" and provenance.sourceUrl == "https://ccmixter.org/files/x/1" and "Attribution" in provenance.licenceLabel and "Chill Loop" in provenance.attribution), provenance)
    pg.keyboard.press("Control+z"); pg.wait_for_function(f"({count})() === {n}", timeout=5000); check("undo removes the added track", True)
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='audio';EdUI.renderSheet()}"); pg.wait_for_selector("[data-music-tab='discover']")
    pg.click("[data-music-tab='discover']"); pg.wait_for_selector("[data-track='Lagos Nights']"); n = pg.evaluate(count)
    pg.click("[data-track='Lagos Nights'] [data-act='add-track']"); pg.wait_for_selector(".mcard")
    check("locked track asks for permission", "No verified export licence" in pg.locator(".mcard").inner_text())
    pg.click(".mcard .btn:has-text('Cancel')"); pg.wait_for_timeout(300); check("cancel adds nothing", pg.evaluate(count) == n)
    pg.click("[data-track='Lagos Nights'] [data-act='add-track']"); pg.click(".mcard .btn:has-text('I have permission')")
    pg.wait_for_function(f"({count})() === {n + 1}", timeout=20000); check("with permission it is added", True)
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='audio';EdUI.renderSheet()}"); pg.wait_for_selector("[data-music-tab='discover']")
    pg.fill("input[aria-label='Search music']", "lagos"); pg.wait_for_function("()=>document.querySelectorAll('[data-lib=browse] [data-track]').length===1", timeout=5000)
    check("search narrows Discover", True)
    pg.fill("input[aria-label='Search music']", ""); pg.wait_for_timeout(900); pg.click("[data-chip='free:']"); pg.wait_for_selector("[data-track='Open Road']", timeout=5000); pg.wait_for_timeout(300)
    check("Free to use shows only free Audius tracks", pg.locator("[data-licence='locked']").count() == 0 and pg.locator("[data-track='Open Road']").count() == 1)
    check("no page errors", not errs, errs[:3]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
