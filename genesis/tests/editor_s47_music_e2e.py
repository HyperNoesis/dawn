"""ccMixter CC BY library inside the Genesis Editor Audio panel.
Uses a mocked catalogue and audio file for deterministic browser integration checks.
Needs: python3 -m http.server 8765 in genesis/, Playwright."""
import math, struct, tempfile, wave, json
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

tmp = tempfile.mkdtemp()
wav = tmp + "/ccmixter-licensed-track.wav"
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

CC_BY = {
    "upload_id": "70881",
    "upload_name": "Lagos Nights",
    "user_real_name": "Tunde",
    "user_name": "tunde",
    "upload_license": "by",
    "upload_url": "https://ccmixter.org/files/tunde/70881",
    "download_url": "https://ccmixter.org/files/tunde/70881/download/lagos-nights.wav",
    "duration": 3,
    "genre": "Afrobeats",
    "upload_tags": "afrobeats;cinematic;instrumental",
    "cover_url": "https://ccmixter.org/images/tunde.jpg"
}
NOT_ALLOWED = {
    "upload_id": "70882",
    "upload_name": "Non Commercial Track",
    "user_real_name": "Ada",
    "user_name": "ada",
    "upload_license": "by-nc",
    "upload_url": "https://ccmixter.org/files/ada/70882",
    "download_url": "https://ccmixter.org/files/ada/70882/download/not-allowed.wav",
    "duration": 3,
    "genre": "Electronic"
}
calls = []
def route(r):
    url = r.request.url
    calls.append(url)
    if "ccmixter.org/api/query" in url:
        params = dict(__import__("urllib.parse", fromlist=["urlparse"]).parse.parse_qsl(
            __import__("urllib.parse", fromlist=["urlparse"]).parse.urlparse(url).query
        ))
        rows = [CC_BY, NOT_ALLOWED]
        if params.get("search") and "lagos" not in params["search"].lower():
            rows = []
        if params.get("ids") and params["ids"] != CC_BY["upload_id"]:
            rows = []
        if params.get("tags") and params["tags"] != "afrobeats":
            rows = []
        return r.fulfill(
            status=200, body=json.dumps({"data": rows}),
            content_type="application/json",
            headers={"access-control-allow-origin": "*"}
        )
    if "ccmixter.org/files/" in url and "/download/" in url:
        return r.fulfill(status=200, body=WAV, content_type="audio/wav",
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
    context.route("**/*", route)
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://localhost:8765/editor-pro.html")
    page.wait_for_selector(".pcard.new")
    page.click(".pcard.new")
    page.click(".mcard .btn.key:has-text('Create')")
    page.wait_for_selector("#studio:not([hidden])")
    page.evaluate("()=>{EdUI.S.tool='audio';EdUI.renderSheet()}")
    page.wait_for_selector(".music-track[data-track-id='ccmixter:70881']", timeout=15000)

    check("one ccMixter library appears inside Audio", page.locator(".genesis-music").count() == 1)
    check("Audius provider and legacy provider tabs are removed",
          page.locator("[data-music-tab], [data-src='audius'], .audius-music").count() == 0)
    check("CC BY catalogue displays title and artist",
          "Lagos Nights" in page.locator(".genesis-music").inner_text() and
          "Tunde" in page.locator(".genesis-music").inner_text())
    check("non-commercial track is excluded",
          page.locator(".music-track[data-track-id='ccmixter:70882']").count() == 0)
    row = page.locator(".music-track[data-track-id='ccmixter:70881']")
    check("track displays the CC BY export condition",
          "CC BY" in row.inner_text() and "attribution" in row.inner_text().lower())
    check("only a verified downloadable CC BY track can be added",
          not row.locator(".music-add").is_disabled() and
          row.locator(".music-add").inner_text() == "Add to timeline")

    page.click(".music-track [data-play-track]")
    page.wait_for_function("()=>!document.querySelector('.music-player').hidden", timeout=5000)
    check("preview player opens with selected track",
          "Lagos Nights" in page.locator(".music-player").inner_text())
    page.wait_for_function("()=>document.querySelector('.music-player-toggle').textContent==='Ⅱ'", timeout=5000)
    page.click(".music-player-toggle")
    page.wait_for_function("()=>document.querySelector('.music-player-toggle').textContent==='▶'", timeout=5000)
    check("ccMixter track preview plays and pauses", True)
    check("preview uses ccMixter audio download URL",
          any("/download/lagos-nights.wav" in url for url in calls))

    with page.expect_response(
        lambda response: "ccmixter.org/api/query" in response.url and
        "lic=by" in response.url and "tags=afrobeats" in response.url,
        timeout=10000
    ):
        page.select_option("select[aria-label='Filter by style']", "afrobeats")
    check("style filter requests Attribution-licensed music",
          any("lic=by" in url and "tags=afrobeats" in url for url in calls))

    page.fill("input[aria-label='Search ccMixter music']", "lagos")
    page.wait_for_function("()=>document.querySelectorAll('.music-track').length===1", timeout=5000)
    check("music search returns relevant results", page.locator(".music-track").count() == 1)

    before_add = page.evaluate(clip_count)
    page.locator(".music-track[data-track-id='ccmixter:70881'] .music-add").click()
    page.wait_for_function(
        "()=>Object.values(EdUI.S.p.assets).some(a=>a.ccmixter&&a.ccmixter.providerId==='70881')",
        timeout=15000
    )
    check("Add to timeline downloads a local ccMixter asset",
          page.evaluate(clip_count) == before_add + 1)
    local = page.evaluate("""async () => {
      const pair = Object.entries(EdUI.S.p.assets).find(([,a]) => a.ccmixter && a.ccmixter.providerId === '70881');
      if (!pair) return null;
      const [id, asset] = pair;
      const engineAsset = EdUI.S.eng.assets[id];
      const stored = await EdUI.Store.getMedia(id);
      return {
        id, name: asset.name, provider: asset.ccmixter.provider,
        localUrl: !!(engineAsset && engineAsset.url && engineAsset.url.startsWith('blob:')),
        notRemote: !!(engineAsset && engineAsset.url && !engineAsset.url.includes('ccmixter.org')),
        persistedBytes: stored && stored.blob && stored.blob.size
      };
    }""")
    check("audio exists in local project storage and uses a Blob URL",
          bool(local and local["localUrl"] and local["notRemote"] and local["persistedBytes"] > 1000), local)

    credits = page.evaluate("()=>EdMusicLogic.creditsForProject(EdUI.S.p)")
    check("project keeps track, artist, source and licence attribution",
          all(x in credits for x in ["Lagos Nights", "Tunde", "https://ccmixter.org/files/tunde/70881",
                                     "https://creativecommons.org/licenses/by/3.0/"]))

    # The same local clip must be decodable by Genesis' offline MP4 audio mixer.
    mix = page.evaluate("""async () => {
      const dur = Math.max(2.5, EdModel.duration(EdUI.S.p));
      const buffer = await EdExport.mixAudio(EdUI.S.eng, dur, null, null);
      if (!buffer) return null;
      const samples = buffer.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
      return { length: buffer.length, peak };
    }""")
    check("local ccMixter clip renders through the offline export audio mixer",
          bool(mix and mix["length"] > 0 and mix["peak"] > 0.01), mix)

    page.evaluate("()=>{EdUI.S.tool='audio';EdUI.renderSheet()}")
    page.wait_for_selector("button:has-text('Import audio file')")
    check("native local audio import and voiceover remain available",
          page.locator("button:has-text('Import audio file')").count() == 1 and
          page.locator("button:has-text('Record voiceover')").count() == 1)
    check("no Audius API or stream calls", not any("audius" in u.lower() for u in calls))
    check("no browser page errors", not errors, errors[:3])
    browser.close()

print("failed:", fails)
raise SystemExit(1 if fails else 0)
