"""GIF search (KLIPY answers are faked here: no key, no live call) and "Your songs" reading title, artist and cover from an MP3."""
import io, json, subprocess, tempfile, os
from PIL import Image
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
d = tempfile.mkdtemp(); cover = d + "/c.jpg"; song = d + "/s.mp3"
Image.new("RGB", (300, 300), (220, 40, 90)).save(cover)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "sine=duration=2", "-i", cover, "-map", "0", "-map", "1", "-c:v", "copy", "-id3v2_version", "3", "-metadata", "title=Test Song", "-metadata", "artist=Test Artist", song], check=True)
b = io.BytesIO(); frames = [Image.new("RGB", (64, 64), c) for c in ("red", "blue")]; frames[0].save(b, "GIF", save_all=True, append_images=frames[1:], duration=200, loop=0); GIF = b.getvalue()
asked = []
def klipy(route):
    u = route.request.url; asked.append(u)
    items = [{"id": i, "slug": f"s{i}", "title": f"bean {i}", "file": {s: {"gif": {"url": f"https://static.klipy.com/{i}.gif"}} for s in ("hd", "md", "sm", "xs")}} for i in range(20)]
    route.fulfill(json={"result": True, "data": {"data": items, "has_next": False}}, headers={"Access-Control-Allow-Origin": "*"})
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); errs = []
    c.route("https://api.klipy.com/**", klipy); c.route("https://static.klipy.com/**", lambda r: r.fulfill(body=GIF, content_type="image/gif", headers={"Access-Control-Allow-Origin": "*"}))
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    tool = lambda t: pg.evaluate("(t)=>{EdUI.selectClip(null);EdUI.S.tool=t;EdUI.renderSheet()}", t)
    count = "()=>EdUI.S.p.tracks.reduce((a,t)=>a+t.clips.length,0)"
    pg.evaluate("()=>{VS.config.gifKey=''}")
    tool("sticker"); check("asks for a key when none is set", pg.locator("[aria-label='KLIPY key']").count() == 1 and not asked)
    pg.fill("[aria-label='KLIPY key']", "TESTKEY"); pg.click("[data-act='gif-key']"); pg.wait_for_selector("[data-lib='gifs'] button")
    pg.fill("[aria-label='Search GIFs']", "mr bean"); pg.wait_for_timeout(1200)
    check("search sends the words", any("/TESTKEY/gifs/search" in u and "q=mr+bean" in u for u in asked), asked[-1:])
    check("20 results shown with attribution", pg.locator("[data-lib='gifs'] button").count() == 20 and "Powered by KLIPY" in pg.inner_text("[data-box='gifs']"))
    pg.click("[data-lib='gifs'] button >> nth=0"); pg.wait_for_function(f"({count})() === 1", timeout=20000); check("a GIF lands on the timeline", True)
    tool("audio"); pg.set_input_files("[data-act='song-files']", song); pg.wait_for_selector("[data-song='Test Song']")
    row = pg.locator("[data-song='Test Song']")
    check("title, artist and cover come from the file", "Test Artist" in row.inner_text() and row.locator("img[src^='data:image/jpeg']").count() == 1, row.inner_text())
    pg.click("[data-act='add-song']"); pg.wait_for_function(f"({count})() === 2", timeout=20000); check("the song lands on the timeline", True)
    tool("audio"); pg.wait_for_selector("[data-lib='music'] .sfxrow"); check("library tracks have cover art", pg.locator("[data-lib='music'] [data-art]").count() > 10)
    check("no page errors", not errs, errs[:3]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
