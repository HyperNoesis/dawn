"""Live plan 3.1: two browsers on a LOCAL LiveKit server. The host shows a PDF, a late joiner lands on the right page.
Needs livekit-server on PATH or in LIVEKIT_SERVER. Run from genesis/: python3 tests/live_present_e2e.py"""
import os, subprocess, sys, time
exec(open("tests/live_room_e2e.py").read().split("class Quiet")[0].replace('PAGE = """', '_UNUSED = """'))
import functools, http.server, threading
PAGE = b"""<!doctype html><meta charset=utf-8><link rel=stylesheet href="css/live.css"><section id="liveRoom" class="live-room"><div class="live-grid" id="liveGrid"></div></section>
<script src="vendor/livekit/livekit-client.umd.js"></script><script src="js/live/present.js"></script><script>
window.join = async (url, token, host) => {
  const r = window.room = new LivekitClient.Room(); await r.connect(url, token);
  const mod = p => p.identity === 'host';
  GenesisLivePresent.attach(r, LivekitClient, { isMod: mod, admitted: () => Array.from(r.remoteParticipants.values()), flash: t => console.log(t) });
};</script>"""
class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path != "/__harness.html": return super().do_GET()
        self.send_response(200); self.send_header("Content-Type", "text/html"); self.end_headers(); self.wfile.write(PAGE)
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory="."))
threading.Thread(target=web.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:%d/" % web.server_address[1]
def pdf(pages):
    objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Count %d/Kids[%s]>>" % (pages, " ".join("%d 0 R" % (3 + i) for i in range(pages)))]
    objs += ["<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 300]>>"] * pages
    return "%PDF-1.4\n" + "".join("%d 0 obj%s endobj\n" % (i + 1, o) for i, o in enumerate(objs)) + "trailer<</Root 1 0 R>>\n%%EOF"
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append(m)
lk = subprocess.Popen([BIN, "--dev", "--bind", "127.0.0.1", "--node-ip", "127.0.0.1", "--config-body", "rtc:\n  enable_loopback_candidate: true\n"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(3)
    with sync_playwright() as p:
        b = p.chromium.launch()
        def person(name):
            pg = b.new_page(viewport={"width": 390, "height": 740}); pg.on("pageerror", lambda e: print(name, e)); pg.goto(BASE + "__harness.html")
            pg.evaluate("([u,t]) => join(u,t)", [LK, token(name)]); return pg
        label = lambda pg: pg.locator(".live-doc-bar span").inner_text()
        def reads(pg, want):
            try: pg.wait_for_function("w => document.querySelector('.live-doc-bar span')?.textContent === w", arg=want, timeout=8000); return True
            except Exception: return False
        host = person("host")
        host.evaluate("t => GenesisLivePresent.present(new File([t], 'a.pdf', {type: 'application/pdf'}))", pdf(3))
        ok(reads(host, "1 / 3"), "host sees the PDF")
        host.click("[aria-label='Next slide']")
        guest = person("guest")
        ok(reads(guest, "2 / 3"), "late joiner lands on the presenter's page")
        host.click("[aria-label='Next slide']"); ok(reads(guest, "3 / 3"), "viewer follows")
        guest.click("[aria-label='Previous slide']"); ok(reads(guest, "2 / 3") and label(host) == "3 / 3", "viewer can look back alone")
        guest.click("text=Back to presenter"); ok(reads(guest, "3 / 3"), "back to presenter")
        guest.evaluate("() => room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({op:'page',id:'x',page:1})), {topic:'doc', reliable:true})")
        time.sleep(1); ok(label(host) == "3 / 3", "a non-host cannot turn pages")
        host.click("text=Draw"); box = host.locator(".live-sheet svg").bounding_box()
        host.mouse.move(box["x"] + 20, box["y"] + 20); host.mouse.down(); host.mouse.move(box["x"] + 120, box["y"] + 80, steps=8); host.mouse.up()
        time.sleep(1); ok(guest.locator("polyline").count() > 0, "viewer sees the drawing")
        third = person("third"); reads(third, "3 / 3"); time.sleep(1); ok(third.locator("polyline").count() > 0, "late joiner gets the drawing")
        host.click("text=Clear"); time.sleep(1); ok(guest.locator("polyline").count() == 0, "clear removes it")
        host.click("text=Stop"); time.sleep(1); ok(guest.locator(".live-doc").count() == 0, "stop closes it for everyone")
        b.close()
finally:
    lk.terminate()
sys.exit(1 if errs else 0)
