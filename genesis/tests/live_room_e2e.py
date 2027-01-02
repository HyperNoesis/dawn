"""Live plan step 0.5: two browsers join one room on a LOCAL LiveKit server, with fake camera and mic. No cloud minutes are used.
Needs livekit-server (pinned 1.14.1) on PATH or in LIVEKIT_SERVER. Run from genesis/: python3 tests/live_room_e2e.py"""
import base64, functools, hashlib, hmac, http.server, json, os, shutil, socket, subprocess, sys, threading, time
from playwright.sync_api import sync_playwright

KEY, SECRET = "devkey", "secret"          # the fixed keys of `livekit-server --dev`; they open nothing outside this machine
LK = "ws://127.0.0.1:7880"
BIN = os.environ.get("LIVEKIT_SERVER") or shutil.which("livekit-server")
if not BIN: sys.exit("livekit-server not found: put it on PATH or set LIVEKIT_SERVER")

def token(identity, room="e2e-room", publish=True):
    b64 = lambda d: base64.urlsafe_b64encode(d).rstrip(b"=")
    grant = {"room": room, "roomJoin": True, "canSubscribe": True, "canPublish": publish, "canPublishData": publish,
             "canPublishSources": ["camera", "microphone"] if publish else [], "canUpdateOwnMetadata": False}   # every grant stated: a missing one is allowed
    now = int(time.time())
    body = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()) + b"." + b64(json.dumps(
        {"iss": KEY, "sub": identity, "name": identity, "nbf": now - 10, "exp": now + 600, "video": grant}).encode())
    return (body + b"." + b64(hmac.new(SECRET.encode(), body, hashlib.sha256).digest())).decode()

PAGE = """<!doctype html><meta charset=utf-8><body><script src="vendor/livekit/livekit-client.umd.js"></script><script>
const L = LivekitClient; window.got = { video: null, audio: false, data: [] };
window.join = async (url, token, publish) => {
  const room = window.room = new L.Room({ adaptiveStream: false, dynacast: true });
  room.on(L.RoomEvent.TrackSubscribed, (track) => {
    if (track.kind === 'audio') { got.audio = true; return; }
    const v = got.video = track.attach(); v.muted = true; document.body.append(v);   // attach() already starts playback
  });
  room.on(L.RoomEvent.DataReceived, (bytes, from) => got.data.push([from && from.identity, new TextDecoder().decode(bytes)]));
  await room.connect(url, token);
  if (publish) await room.localParticipant.enableCameraAndMicrophone();
};
</script>"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):    # the harness is served from here, not injected: Chrome blocks an injected page from reaching 127.0.0.1
        if self.path != "/__harness.html": return super().do_GET()
        self.send_response(200); self.send_header("Content-Type", "text/html"); self.end_headers(); self.wfile.write(PAGE.encode())
http.server.ThreadingHTTPServer.handle_error = lambda *a: None
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory="."))
threading.Thread(target=web.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:%d/" % web.server_address[1]

errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append(m)

lk = subprocess.Popen([BIN, "--dev", "--bind", "127.0.0.1", "--node-ip", "127.0.0.1", "--config-body", "rtc:\n  enable_loopback_candidate: true\n"], stdout=subprocess.DEVNULL, stderr=open("/tmp/livekit-e2e.log", "w"))
try:
    for _ in range(100):
        try: socket.create_connection(("127.0.0.1", 7880), 0.2).close(); break
        except OSError: time.sleep(0.2)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required", "--disable-features=WebRtcHideLocalIpsWithMdns"])
        def person(name, publish=True):
            c = b.new_context(service_workers="block")
            c.route(lambda u: not u.startswith((BASE, "http://127.0.0.1:7880/")), lambda r: r.abort())   # nothing leaves this machine
            pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(name + " " + str(e)))
            pg.goto(BASE + "__harness.html"); pg.evaluate("([u,t,p]) => join(u,t,p)", [LK, token(name, publish=publish), publish])
            return pg
        a, c = person("ada"), person("chidi")
        for pg, name in ((a, "ada"), (c, "chidi")):
            pg.wait_for_function("got.audio && got.video && got.video.videoWidth > 0", timeout=30000)
            t0 = pg.evaluate("got.video.currentTime"); pg.wait_for_timeout(1500); t1 = pg.evaluate("got.video.currentTime")
            ok(t1 > t0, "%s sees moving video and has audio from the other (%.1f s -> %.1f s)" % (name, t0, t1))
        a.evaluate("room.localParticipant.publishData(new TextEncoder().encode('hello'), { reliable: true })")
        c.wait_for_function("got.data.length > 0", timeout=10000)
        ok(c.evaluate("got.data[0]") == ["ada", "hello"], "data message arrives with the sender's identity from the server")
        v = person("viewer", publish=False)
        refused = v.evaluate("async () => { try { await room.localParticipant.setCameraEnabled(true); return false } catch (e) { return true } }")
        ok(refused, "a token without publish rights cannot publish")
        b.close()
finally:
    lk.kill(); lk.wait(); web.shutdown()   # a dev server holds nothing worth a graceful stop
print("%d failure(s)" % len(errs)); [print("  " + e) for e in errs]
sys.exit(1 if errs else 0)
