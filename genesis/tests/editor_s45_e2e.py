"""Music browser (Apple and Openverse answers are faked here): chart with covers, search, add a free track."""
import io, wave
from PIL import Image
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
w = io.BytesIO()
with wave.open(w, "wb") as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(8000); f.writeframes(b"\0\0" * 16000)
WAV = w.getvalue(); im = io.BytesIO(); Image.new("RGB", (200, 200), (30, 160, 90)).save(im, "PNG"); PNG = im.getvalue()
CORS = {"Access-Control-Allow-Origin": "*"}; asked = []
def apple(route):
    u = route.request.url; asked.append(u)
    if "/rss/" in u:
        e = lambda i: {"im:name": {"label": f"Chart {i}"}, "im:artist": {"label": "Ayra"}, "im:image": [{"label": "https://x.mzstatic.com/a/170x170bb.png"}],
                       "link": [{"attributes": {"rel": "alternate", "href": "https://music.apple.com/x"}}, {"attributes": {"type": "audio/x-m4a", "href": "https://audio.test/p.wav"}}]}
        return route.fulfill(json={"feed": {"entry": [e(i) for i in range(10)]}}, headers=CORS)
    route.fulfill(json={"results": [{"trackName": "Ethereal", "artistName": "Txmy", "artworkUrl100": "https://x.mzstatic.com/a/100x100bb.png", "previewUrl": "https://audio.test/p.wav", "trackViewUrl": "https://music.apple.com/y"}]}, headers=CORS)
def verse(route):
    asked.append(route.request.url)
    route.fulfill(json={"results": [{"title": "Free One", "creator": "Someone", "license": "by", "url": "https://audio.test/f.wav", "filetype": "wav", "attribution": "Free One by Someone, CC BY"}]}, headers=CORS)
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); errs = []
    c.route("https://itunes.apple.com/**", apple); c.route("https://api.openverse.org/**", verse)
    c.route("https://x.mzstatic.com/**", lambda r: r.fulfill(body=PNG, content_type="image/png", headers=CORS))
    c.route("https://audio.test/**", lambda r: r.fulfill(body=WAV, content_type="audio/wav", headers=CORS))
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.S.tool='audio';EdUI.renderSheet()}")
    box = "[data-lib='browse']"; pg.wait_for_selector(box + " .sfxrow")
    check("chart shows ten songs with covers", pg.locator(box + " .sfxrow").count() == 10 and pg.locator(box + " img").count() == 10)
    check("chart rows link to the store and cannot be added", pg.locator(box + " [data-act='store']").count() == 10 and pg.locator(box + " [data-act='add-free']").count() == 0)
    check("attribution shown", "courtesy of iTunes" in pg.inner_text("[data-box='browse']"))
    pg.fill("[aria-label='Search music']", "ethereal"); pg.wait_for_selector("[data-track='Ethereal']")
    check("search finds by name", "Txmy" in pg.inner_text(box) and any("term=ethereal" in u for u in asked))
    pg.click("[data-tab='free']"); pg.wait_for_selector("[data-track='Free One']")
    check("free search asks only for commercial+editable", any("license_type=commercial%2Cmodification" in u for u in asked))
    pg.click("[data-act='add-free']"); pg.wait_for_function("()=>EdUI.S.p.tracks.reduce((a,t)=>a+t.clips.length,0)===1", timeout=20000); check("a free track lands on the timeline", True)
    check("no page errors", not errs, errs[:3]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
