"""Live plan 3.4: a Studio page presents into a call; a second browser must receive Studio's picture.
Studio itself is stood in for by a canvas with the same programState/programTrack interface. Run from genesis/."""
import functools, http.server, os, shutil, socket, subprocess, sys, threading, time
from playwright.sync_api import sync_playwright

BIN = os.environ.get("LIVEKIT_SERVER") or shutil.which("livekit-server")
if not BIN: sys.exit("livekit-server not found: put it on PATH or set LIVEKIT_SERVER")
SHOTS = os.environ.get("LIVE_SHOTS")
STUDIO = """<!doctype html><meta charset=utf-8><button id=startBtn onclick="on=true">start</button><canvas id=c width=640 height=480 style="width:240px;height:180px;display:block"></canvas>
<script>var on = true, cv = document.getElementById('c'), x = cv.getContext('2d'), n = 0;
setInterval(function () { x.fillStyle = '#ff00ff'; x.fillRect(0, 0, 640, 480); x.fillStyle = '#fff'; x.fillRect((n += 8) % 640, 400, 40, 40); }, 33);
var ac = new AudioContext(), osc = ac.createOscillator(), dest = ac.createMediaStreamDestination(); osc.connect(dest); osc.start();
var mic = dest.stream.getAudioTracks()[0];
window.VS = { programState: function () { return { running: on, camera: on ? 'cam1' : '', mic: on ? mic.id : '', fps: 30 }; },
  programTrack: function (kind) { return !on ? null : kind === 'audio' ? mic.clone() : cv.captureStream(24).getVideoTracks()[0]; } };
</script><iframe id=f src="live.html?embed=studio&room=studio-test" style="width:390px;height:520px" allow="camera; microphone"></iframe>"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.handle_error = lambda *a: None
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory="."))
threading.Thread(target=web.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:%d/" % web.server_address[1]
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m, flush=True)
    if not c: errs.append(m)
lk = subprocess.Popen([BIN, "--dev", "--bind", "127.0.0.1", "--node-ip", "127.0.0.1", "--config-body", "rtc:\n  enable_loopback_candidate: true\n"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
api = subprocess.Popen(["node", "tests/live_token_dev.mjs"], stdout=subprocess.PIPE, text=True)
# the colour of the middle of the other person's picture, or null
MIDDLE = """() => { const v = [...document.querySelectorAll('.live-tile video')].find(v => !v.hidden && v.videoWidth && !v.closest('.live-tile').querySelector('.live-name').textContent.includes('(you)'));
  if (!v) return null; const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(v, 0, 0, 16, 16); return Array.from(x.getImageData(8, 6, 1, 1).data).slice(0, 3); }"""
try:
    API = "http://127.0.0.1:%s" % api.stdout.readline().strip()
    for _ in range(100):
        try: socket.create_connection(("127.0.0.1", 7880), 0.2).close(); break
        except OSError: time.sleep(0.2)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required",
                                    "--disable-features=WebRtcHideLocalIpsWithMdns", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"])
        def context(name, width, height):
            c = b.new_context(service_workers="block", viewport={"width": width, "height": height})
            c.route(lambda u: not u.startswith((BASE, API, "http://127.0.0.1:7880/")), lambda r: r.abort())
            c.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS={config:{supabaseUrl:'%s',supabaseAnonKey:'test'}};" % API))
            c.route("**/js/auth.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS.auth={requireAuth:async()=>({name:'%s'}),getAccessToken:async()=>'test:%s'};" % (name, name)))
            c.route("**/js/supabase-loader.js", lambda r: r.fulfill(content_type="text/javascript", body="window.supabase={createClient:()=>({})};"))
            for f in ("js/providers/auth-provider.js", "js/guard.js", "js/genesis-nav.js"):
                c.route("**/" + f, lambda r: r.fulfill(content_type="text/javascript", body=""))
            c.route("**/__studio.html", lambda r: r.fulfill(content_type="text/html", body=STUDIO))
            pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(name + " " + str(e)))
            return pg
        teacher = context("teacher", 420, 900)
        teacher.goto(BASE + "__studio.html")
        room = teacher.frame_locator("#f")
        if SHOTS: time.sleep(2); teacher.screenshot(path=SHOTS + "/studio-prejoin.png")
        room.locator("#liveWaitOn").uncheck()
        room.locator("#liveJoin").click()
        room.locator("#liveRoom:not([hidden])").wait_for(timeout=30000)
        student = context("student", 390, 780)
        student.goto(BASE + "live.html?room=studio-test")
        student.click("#liveJoin")
        student.wait_for_selector("#liveRoom:not([hidden])", timeout=30000)
        magenta = "(() => { const c = (%s)(); return !!c && c[0] > 180 && c[1] < 90 && c[2] > 180; })()" % MIDDLE
        try: student.wait_for_function(magenta, timeout=20000); got = True
        except Exception: got = False
        ok(got, "the student receives Studio's picture (%s)" % student.evaluate(MIDDLE))
        student.wait_for_function("document.querySelectorAll('#liveAudio audio').length === 1", timeout=15000)
        ok(True, "the student receives Studio's sound")
        if SHOTS: student.screenshot(path=SHOTS + "/studio-student.png")
        teacher.evaluate("() => { on = false }")
        try: student.wait_for_function("(%s)() === null" % MIDDLE, timeout=15000); gone = True
        except Exception: gone = False
        ok(gone, "stopping Studio's camera takes the picture off air")
        teacher.evaluate("() => { on = true }")
        try: student.wait_for_function(magenta, timeout=20000); back = True
        except Exception: back = False
        ok(back, "starting it again brings the picture back")
        room.locator("#liveLeave").click()
        if room.locator("text=Leave, call goes on").count(): room.locator("text=Leave, call goes on").click()
        ok(teacher.evaluate("() => mic.readyState === 'live'"), "leaving the call does not stop Studio's own mic")
        b.close()
finally:
    api.terminate(); lk.terminate()
print(errs) if errs else None
sys.exit(1 if errs else 0)
