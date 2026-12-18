"""Audius-only music library in the Editor Audio panel.
Uses mocked Audius API and stream responses; real-browser network access is not needed.
Needs: python3 -m http.server 8765 in genesis/, Playwright."""
import json, math, struct, tempfile, wave
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

tmp = tempfile.mkdtemp()
wav = tmp + "/licensed-audio.wav"
with wave.open(wav, "wb") as audio_file:
    audio_file.setnchannels(1)
    audio_file.setsampwidth(2)
    audio_file.setframerate(44100)
    samples = (
        struct.pack("<h", int(10000 * math.sin(2 * math.pi * 440 * i / 44100)))
        for i in range(44100 * 3)
    )
    audio_file.writeframes(b"".join(samples))
with open(wav, "rb") as audio_file:
    WAV = audio_file.read()

AUD = [
    {"id": "a1", "title": "Lagos Nights", "duration": 200, "genre": "Afrobeats",
     "isStreamable": "true", "license": "CC BY 4.0", "isDownloadable": True,
     "user": {"name": "Tunde", "handle": "tunde"},
     "artwork": {}, "permalink": "/tunde/lagos-nights"},
    {"id": "a2", "title": "Open Road", "duration": 180, "genre": "Pop",
     "isStreamable": "true", "user": {"name": "Ada", "handle": "ada"},
     "artwork": {}, "permalink": "/ada/open-road"},
    {"id": "a3", "title": "OML Cleared Track", "duration": 150, "genre": "Afrobeats",
     "isStreamable": "true", "license": "Audius Open Music License", "isDownloadable": True,
     "user": {"name": "Mira", "handle": "mira"},
     "artwork": {}, "permalink": "/mira/oml-track"}
]
calls = []
def route(r):
    url = r.request.url
    calls.append(url)
    if "api.audius.co" in url and "/stream" in url:
        return r.fulfill(status=200, body=WAV, content_type="audio/wav",
                         headers={"access-control-allow-origin": "*"})
    if "api.audius.co" in url:
        if "/v1/tracks/a3" in url:
            data = AUD[2]
        elif "/search" in url and "lagos" in url.lower():
            data = [AUD[0]]
        elif "/search" in url:
            data = []
        else:
            data = AUD
        return r.fulfill(status=200, body=json.dumps({"data": data}),
                         content_type="application/json",
                         headers={"access-control-allow-origin": "*"})
    r.continue_()

INIT = ("localStorage.setItem('vs_guest','1');"
        "localStorage.setItem('g_onboarded','1');"
        "localStorage.setItem('ged_tour_v1','1')")
clip_count = "()=>EdUI.S.p.tracks.reduce((n,t)=>n+t.clips.length,0)"

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    errors = []
    context = browser.new_context(service_workers="block", viewport={"width": 390, "height": 844})
    context.add_init_script(INIT)
    context.route("**/api.audius.co/**", route)
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://localhost:8765/editor-pro.html")
    page.wait_for_selector(".pcard.new")
    page.click(".pcard.new")
    page.click(".mcard .btn.key:has-text('Create')")
    page.wait_for_selector("#studio:not([hidden])")
    # Open Audio directly; a video fixture is not required to validate this panel.
    page.evaluate("()=>{EdUI.S.tool='audio';EdUI.renderSheet()}")
    page.wait_for_selector(".genesis-music .music-track", timeout=15000)

    check("one Audius library appears inside Audio", page.locator(".genesis-music").count() == 1)
    check("no provider tabs or legacy free-for-video filter",
          page.locator("[data-music-tab], [data-chip='free:'], [data-src='ccmixter']").count() == 0)
    check("Audius results show title and artist",
          "Lagos Nights" in page.locator(".genesis-music").inner_text() and
          "Tunde" in page.locator(".genesis-music").inner_text())
    rights_row = page.locator(".music-track[data-track-id='audius:a1']")
    check("track licence and Audius download setting are visible",
          "CC BY 4.0" in rights_row.inner_text() and
          "Downloads enabled on Audius" in rights_row.inner_text())
    check("downloadability is not presented as video-export permission",
          "Alternative licence requires separate rights review" in rights_row.inner_text())
    check("alternative-licence track cannot be inserted for video export",
          rights_row.locator(".music-add").is_disabled() and
          rights_row.locator(".music-add").inner_text() == "Add to timeline")

    page.click(".music-track [data-play-track]")
    page.wait_for_function("()=>!document.querySelector('.music-player').hidden", timeout=5000)
    check("preview player opens with track title",
          "Lagos Nights" in page.locator(".music-player").inner_text())
    page.wait_for_function("()=>document.querySelector('.music-player-toggle').textContent==='Ⅱ'", timeout=5000)
    page.click(".music-player-toggle")
    page.wait_for_function("()=>document.querySelector('.music-player-toggle').textContent==='▶'", timeout=5000)
    check("Audius preview plays and pauses", True)
    check("preview requested the official Audius stream endpoint",
          any("/v1/tracks/a1/stream" in url for url in calls))

    # Genre selection must issue a new API request with the selected genre.
    with page.expect_response(
        lambda response: "api.audius.co" in response.url and
        "/v1/tracks/trending" in response.url and "genre=Afrobeats" in response.url,
        timeout=10000
    ):
        page.select_option("select[aria-label='Filter by genre']", "Afrobeats")
    check("genre filter sends the selected genre to Audius",
          any("genre=Afrobeats" in url for url in calls))

    page.fill("input[aria-label='Search Audius music']", "lagos")
    page.wait_for_function("()=>document.querySelectorAll('.music-track').length===1", timeout=5000)
    check("search filters Audius results", page.locator(".music-track").count() == 1)
    check("genre filter remains compact and usable",
          page.locator("select[aria-label='Filter by genre'] option").count() >= 8)

    # A track with an explicit Audius OML signal can enter the native editor timeline.
    page.fill("input[aria-label='Search Audius music']", "")
    page.wait_for_function("()=>document.querySelectorAll('.music-track').length===3", timeout=5000)
    cleared = page.locator(".music-track[data-track-id='audius:a3']")
    check("explicit OML track is eligible for native timeline insertion",
          not cleared.locator(".music-add").is_disabled())
    before_add = page.evaluate(clip_count)
    cleared.locator(".music-add").click()
    page.wait_for_function(
        "()=>Object.values(EdUI.S.p.assets).some(a=>a.audius&&a.audius.providerId==='a3')",
        timeout=10000
    )
    check("OML track is inserted as a native Genesis audio asset",
          page.evaluate(clip_count) == before_add + 1)
    refreshed = page.evaluate("""async () => {
      const pair = Object.entries(EdUI.S.p.assets).find(([,a]) => a.audius && a.audius.providerId === 'a3');
      const id = pair[0];
      EdUI.S.eng.assets[id].url = 'https://expired.example.test/old-stream';
      await EdMusicLogic.prepareProjectStreams(EdUI.S.eng);
      return EdUI.S.eng.assets[id].url;
    }""")
    check("export preflight refreshes the current Audius stream",
          "/v1/tracks/a3/stream" in refreshed and "expired.example.test" not in refreshed)

    page.evaluate("()=>{EdUI.S.tool='audio';EdUI.renderSheet()}")
    page.wait_for_selector("button:has-text('Import audio file')")
    check("voiceover option remains available", page.locator("button:has-text('Record voiceover')").count() == 1)
    n = page.evaluate(clip_count)
    with page.expect_file_chooser() as audio_chooser:
        page.click("button:has-text('Import audio file')")
    audio_chooser.value.set_files([wav])
    page.wait_for_function(f"({clip_count})() === {n + 1}", timeout=15000)
    check("separately licensed local audio still imports to the editor timeline", True)
    check("no ccMixter or Openverse API calls", not any("ccmixter" in u.lower() or "openverse" in u.lower() for u in calls))
    check("no browser page errors", not errors, errors[:3])
    browser.close()

print("failed:", fails)
raise SystemExit(1 if fails else 0)
