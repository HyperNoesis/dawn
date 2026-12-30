"""Genesis Music library inside Genesis Editor Audio.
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
wav = tmp + "/licensed-track.wav"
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
def open_row(n, title, licence, **more):
    row = {"id": "0000000%d-aaaa-bbbb-cccc-000000000000" % n, "title": title, "creator": "Ada", "license": licence,
           "license_version": "2.0" if licence == "by" else "1.0", "duration": 180000, "filetype": "mp32", "genres": ["pop"],
           "url": "https://prod-1.storage.jamendo.com/?trackid=%d&format=mp32" % n,
           "foreign_landing_url": "http://www.jamendo.com/track/%d" % n}
    row.update(more)
    return row
OPEN = [open_row(1, "Harmattan Road", "by"), open_row(2, "Free Morning", "cc0"),
        open_row(3, "Not For Video", "by-nd"), open_row(4, "Not For Sale", "by-nc"),
        open_row(5, "Unknown Host", "by", url="https://example.com/a.mp3")]
OPEN_ID = "open:00000001-aaaa-bbbb-cccc-000000000000"
FREE_ID = "open:00000002-aaaa-bbbb-cccc-000000000000"
calls = []
def route(r):
    url = r.request.url
    calls.append(url)
    parsed = urlparse(url)
    if parsed.netloc == "api.openverse.org":
        q = dict(parse_qsl(parsed.query)).get("q", "")
        rows = OPEN if ("afrobeat" in q or "harmattan" in q or "morning" in q) else []
        return r.fulfill(status=200, body=json.dumps({"results": rows, "page_count": 1}),
                         content_type="application/json", headers={"access-control-allow-origin": "*"})
    if parsed.netloc == "prod-1.storage.jamendo.com":
        return r.fulfill(status=200, body=WAV, content_type="audio/wav",
                         headers={"access-control-allow-origin": "*"})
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
            status=200, body=json.dumps({"data": rows}),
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
ROW = ".mx-row[data-track-id='ccmixter:70881']"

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
    page.evaluate("()=>EdUI.openTool('audio')")
    # the built-in library is first; the online catalogue joins it for a style or a search
    page.wait_for_selector(".mx-row[data-track-id^='genesis:']", timeout=15000)
    check("built-in tracks show first, with no outside request",
          not any("/api/tracks" in url for url in calls))
    with page.expect_response(
        lambda response: "genesis-signaling.onrender.com/api/tracks" in response.url and
        "lic=by" in response.url and "tags=afrobeats" in response.url,
        timeout=10000
    ):
        page.click(".mx-mood[data-mood='afrobeats']")
    page.wait_for_selector(ROW, timeout=15000)
    check("style chip requests Attribution-licensed music",
          any("lic=by" in url and "tags=afrobeats" in url and "/api/tracks" in url for url in calls))

    panel_text = page.locator(".mx").inner_text()
    check("one music library appears inside Audio", page.locator(".mx").count() == 1)
    check("no old provider tabs remain",
          page.locator("[data-music-tab], [data-src='audius'], .audius-music, .genesis-music").count() == 0)
    check("the interface never names the catalogue provider",
          "ccmixter" not in panel_text.lower() and "audius" not in panel_text.lower(), panel_text[:200])
    check("library shows title and artist", "Lagos Nights" in panel_text and "Tunde" in panel_text)
    check("style chips are shown", page.locator(".mx-mood").count() >= 8)
    row = page.locator(ROW)
    check("credit guidance is available on the track",
          "credit added on export" in (row.text_content() or "").lower())
    check("only a verified downloadable track can be added",
          not row.locator(".mx-add").is_disabled() and row.locator(".mx-add").inner_text().strip() == "Add")

    row.locator("[data-play-track]").click()
    page.wait_for_function("()=>!document.querySelector('.mx-player').hidden", timeout=5000)
    check("preview player opens with selected track", "Lagos Nights" in page.locator(".mx-player").inner_text())
    page.wait_for_function("()=>document.querySelector('.mx-p-toggle').classList.contains('is-playing')", timeout=5000)
    page.click(".mx-p-toggle")
    page.wait_for_function("()=>!document.querySelector('.mx-p-toggle').classList.contains('is-playing')", timeout=5000)
    check("track preview plays and pauses", True)
    check("preview uses the dedicated Genesis audio gateway",
          any(urlparse(url).netloc == "genesis-signaling.onrender.com" and
              urlparse(url).path == "/api/audio/70881" for url in calls))

    page.fill("input[aria-label='Search music']", "lagos")
    page.wait_for_function("()=>[...document.querySelectorAll('.mx-row[data-track-id]')].every(r=>/lagos/i.test(r.textContent))&&document.querySelector(\".mx-row[data-track-id='ccmixter:70881']\")", timeout=5000)
    check("one search covers the built-in and online music", page.locator(ROW).count() == 1)

    page.locator(ROW + " .mx-save").click()
    page.click("[data-audio-tab='mine']")
    page.wait_for_selector("[data-mine='saved'] " + ROW, timeout=5000)
    check("saved tracks are kept under My audio", page.locator("[data-mine='saved'] " + ROW).count() == 1)
    page.click("[data-audio-tab='music']")
    page.wait_for_selector(ROW, timeout=5000)

    before_add = page.evaluate(clip_count)
    page.locator(ROW + " .mx-add").click()
    page.wait_for_function(
        "()=>Object.values(EdUI.S.p.assets).some(a=>a.ccmixter&&a.ccmixter.providerId==='70881')",
        timeout=15000
    )
    check("Add downloads a local audio asset", page.evaluate(clip_count) == before_add + 1)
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
    check("project keeps track, artist, source and exact licence credit",
          all(x in credits for x in ["Lagos Nights", "Tunde", "https://ccmixter.org/files/tunde/70881",
                                     "https://creativecommons.org/licenses/by/3.0/"]))

    card = page.evaluate("""(credits) => {
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 360;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#456'; ctx.fillRect(0, 0, 640, 360);
      return { rendered: EdExport.drawMusicCreditsCard(canvas, credits, 1) };
    }""", credits)
    check("MP4 music credit end card renders", card["rendered"])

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
    check("library clip renders through the offline export audio mixer",
          bool(mix and mix["length"] > 0 and mix["peak"] > 0.01), mix)

    page.evaluate("()=>{EdUI.S.tool='audio';EdUI.renderSheet()}")
    page.wait_for_selector("[data-act='audio-import']")
    check("native local audio import and voiceover remain available",
          page.locator("[data-act='audio-import']").count() == 1 and
          page.locator("[data-act='audio-record']").count() == 1)
    # a second online catalogue: only licences that allow a video to be sold are listed
    page.click("[data-audio-tab='music']")
    page.fill("input[aria-label='Search music']", "")
    page.click(".mx-mood[data-mood='afrobeats']")
    page.wait_for_selector(".mx-row[data-track-id='%s']" % OPEN_ID, timeout=15000)
    titles = page.locator(".mx-list").inner_text()
    check("open-licence results join the same list", "Harmattan Road" in titles and "Free Morning" in titles and "Lagos Nights" in titles)
    check("no-derivative, non-commercial and unknown-host tracks are left out",
          not any(t in titles for t in ["Not For Video", "Not For Sale", "Unknown Host"]), titles[:300])
    check("only video-safe licences are asked for",
          any("api.openverse.org" in u and "license=by%2Ccc0%2Cpdm" in u and "category=music" in u for u in calls))
    check("an Openverse track says where it came from", "via Openverse" in page.locator(".mx-row[data-track-id='%s']" % OPEN_ID).text_content()
          and "not endorsed" in open("docs/TERMS.md").read())

    # music added under a video is trimmed to it, and Undo gives the whole track back
    page.evaluate("""()=>{const M=EdModel,S=EdUI.S;
      S.p.tracks=[]; M.mainTrack(S.p); M.addClip(S.p, M.textClip(0,'Hello','title'));
      const t=S.p.tracks.find(t=>t.clips.length).clips[0]; t.dur=2.2; S.eng.t=0;}""")
    page.locator(".mx-row[data-track-id='%s'] .mx-add" % OPEN_ID).click()
    page.wait_for_function("()=>Object.values(EdUI.S.p.assets).some(a=>a.ccmixter&&a.ccmixter.provider==='Openverse')", timeout=15000)
    clip = "()=>{const c=EdUI.S.p.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).pop();return {dur:c.dur,fade:c.fadeOut}}"
    fitted = page.evaluate(clip)
    check("added music ends with the video and fades out", abs(fitted["dur"] - 2.2) < 0.05 and fitted["fade"] > 0.3, fitted)
    credits = page.evaluate("()=>EdMusicLogic.creditsForProject(EdUI.S.p)")
    check("CC BY credit carries the right version", "Harmattan Road by Ada" in credits and "licenses/by/2.0/" in credits and "Attribution 2.0" in credits, credits)
    page.evaluate("()=>document.querySelector('#btnUndo') ? document.querySelector('#btnUndo').click() : null")
    undone = page.evaluate(clip)
    check("one Undo gives the full track back", undone["dur"] > 2.9, undone)

    page.evaluate("()=>{EdUI.S.tool='audio';EdUI.renderSheet()}")
    page.fill("input[aria-label='Search music']", "morning")
    page.wait_for_selector(".mx-row[data-track-id='%s']" % FREE_ID, timeout=15000)
    page.locator(".mx-row[data-track-id='%s'] .mx-add" % FREE_ID).click()
    page.wait_for_function("()=>Object.values(EdUI.S.p.assets).some(a=>a.music&&a.music.provider==='Openverse')", timeout=15000)
    check("public-domain music adds no credit", "Free Morning" not in page.evaluate("()=>EdMusicLogic.creditsForProject(EdUI.S.p)"))
    check("no Audius API or stream calls", not any("audius" in url.lower() for url in calls))
    check("no browser page errors", not errors, errors[:3])
    browser.close()

print("failed:", fails)
raise SystemExit(1 if fails else 0)
