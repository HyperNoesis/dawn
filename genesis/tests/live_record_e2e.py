"""Live plan 3.6: recording needs a yes from everyone. Run from genesis/: python3 tests/live_record_e2e.py"""
import os, subprocess, sys, time
exec(open("tests/live_room_e2e.py").read().split("class Quiet")[0].replace('PAGE = """', '_UNUSED = """'))
import functools, http.server, threading
PAGE = b"""<!doctype html><meta charset=utf-8><link rel=stylesheet href="css/live.css"><section id="liveRoom" class="live-room"><div class="live-grid" id="liveGrid"></div></section>
<script src="vendor/livekit/livekit-client.umd.js"></script><script src="js/live/record.js"></script><script>
window.saved = []; window.VS = { storage: { saveRecording: async (b) => saved.push(b.size) } };
window.join = async (url, token, host) => {
  const r = window.room = new LivekitClient.Room(); await r.connect(url, token);
  const mod = p => p.identity === 'host';
  GenesisLiveRecord.attach(r, LivekitClient, { isHost: mod, code: 'x', admitted: () => Array.from(r.remoteParticipants.values()), flash: t => console.log(t) });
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
            pg = b.new_page(); pg.on("pageerror", lambda e: print(name, e)); pg.goto(BASE + "__harness.html"); pg.evaluate("([u,t]) => join(u,t)", [LK, token(name)]); return pg
        host, guest = person("host"), person("guest"); host.wait_for_function("() => room.remoteParticipants.size === 1"); time.sleep(1)
        start = lambda: host.evaluate("() => GenesisLiveRecord.start()")
        start(); guest.click("text=No"); time.sleep(1)
        ok(not host.evaluate("() => GenesisLiveRecord.active()") and host.locator(".live-rec").count() == 0, "a no means no recording")
        start(); guest.click("text=Allow"); time.sleep(2)
        ok("being recorded" in guest.locator(".live-rec").inner_text(), "everyone sees the banner")
        late = person("late"); late.wait_for_selector("text=Allow")
        ok("paused" in host.locator(".live-rec").inner_text(), "a newcomer pauses it")
        late.click("text=Allow"); time.sleep(2)
        ok("paused" not in host.locator(".live-rec").inner_text(), "their yes resumes it")
        host.evaluate("() => GenesisLiveRecord.stop()"); time.sleep(2)
        ok(host.evaluate("() => saved.length === 1 && saved[0] > 0"), "a file is saved")
        ok(guest.locator(".live-rec").count() == 0, "banner goes when it stops")
        b.close()
finally:
    lk.terminate()
sys.exit(1 if errs else 0)
