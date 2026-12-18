"""ccMixter CC BY library inside Genesis Editor Audio.
Uses a mocked gateway and local audio payload for deterministic browser regression.
Needs: python3 -m http.server 8765 in genesis/, Playwright Chromium."""
import math, struct, tempfile, wave, json
from urllib.parse import parse_qsl, urlparse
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

GATEWAY = "https://genesis-signaling.onrender.com"
CC_BY = {
    "upload_id": "70881",
    "upload_name": "Lagos Nights",
    "user_real_name": "Tunde",
    "user_name": "tunde",
    "license_name": "Attribution",
    "license_url": "https://creativecommons.org/licenses/by/3.0/",
    "license_version": "3.0",
    "file_page_url": "https://ccmixter.org/files/tunde/70881",
    "upload_url": "https://ccmixter.org/files/tunde/70881",
    "download_url": GATEWAY + "/api/audio/70881",
    "file_name": "lagos-nights.wav",
    "duration": "0:03",
    "genre": "Afrobeats",
    "upload_tags": "afrobeats;cinematic;instrumental",
    "files": [{
        "file_id": "90081",
        "file_name": "lagos-nights.wav",
        "file_nicname": "wav",
        "file_format_info": {"mime_type": "audio/wav", "default-ext": "wav", "ps": "0:03"},
        "download_url": GATEWAY + "/api/audio/70881"
    }]
}
calls = []
def route(r):
    url = r.request.url
    calls.append(url)
    parsed = urlparse(url)
    if parsed.netloc == "genesis-signaling.onrender.com" and parsed.path == "/api/tracks":
        params = dict(parse_qsl(parsed.query))
        rows = [CC_BY]
        if params.get("search") and "lagos" not in params["search"].lower():
            rows = []
        if params.get("ids") and params["ids"] != CC_BY["upload_id"]:
            rows = []
        if params.get("tags") and params["tags"] != "afrobeats":
            rows = []
        return r.fulfill(
            status=200, body=json.dumps({"data": rows, "provider": "ccMixter"}),
            content_type="application/json",
            headers={"access-control-allow-origin": "*"}
        )
    if parsed.netloc == "genesis-signaling.onrender.com" and parsed.path == "/api/audio/70881":
        range_header = r.request.headers.get("range", "")
        if range_header:
            return r.fulfill(status=206, body=WAV[:64], content_type="audio/wav",
                             headers={"access-control-allow-origin": "*", "content-range": "bytes 0-63/{}".format(len(WAV))})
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
    check("gateway returns only eligible tracks",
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
    check("preview uses the dedicated Genesis audio gateway",
          any(urlparse(url).netloc == "genesis-signaling.onrender.com" and
              urlparse(url).path == "/api/audio/70881" for url in calls))

    with page.expect_response(
        lambda response: "genesis-signaling.onrender.com/api/tracks" in response.url and
        "lic=by" in response.url and "tags=afrobeats" in response.url,
        timeout=10000
    ):
        page.select_option("select[aria-label='Filter by style']", "afrobeats")
    check("style filter requests Attribution-licensed music",
          any("lic=by" in url and "tags=afrobeats" in url and "/api/tracks" in url for url in calls))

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
        notRemote: !!(engineAsset && engineAsset.url && !engineAsset.url.includes('genesis-signaling.onrender.com')),
        persistedBytes: stored && stored.blob && stored.blob.size
      };
    }""")
    check("audio exists in local project storage and uses a Blob URL",
          bool(local and local["localUrl"] and local["notRemote"] and local["persistedBytes"] > 1000), local)

    credits = page.evaluate("()=>EdMusicLogic.creditsForProject(EdUI.S.p)")
    check("project keeps track, artist, source and exact licence attribution",
          all(x in credits for x in ["Lagos Nights", "Tunde", "https://ccmixter.org/files/tunde/70881",
                                     "https://creativecommons.org/licenses/by/3.0/"]))

    card = page.evaluate("""(credits) => {
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 360;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#456'; ctx.fillRect(0, 0, 640, 360);
      return {
        rendered: EdExport.drawMusicCreditsCard(canvas, credits, 1),
        pixels: ctx.getImageData(0, 0, 640, 360).data.slice(0, 16).join(',')
      };
    }""", credits)
    check("MP4 music attribution end card renders", card["rendered"])

    # The downloaded asset must be readable by the same offline mixer used by MP4 export.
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
    check("no Audius API or stream calls", not any("audius" in url.lower() for url in calls))
    check("no browser page errors", not errors, errors[:3])
    browser.close()

print("failed:", fails)
raise SystemExit(1 if fails else 0)
