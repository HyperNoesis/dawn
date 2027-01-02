"""Genesis Live group room: 12 people in one call on the real live.html and the real token logic, against a LOCAL LiveKit server.
No cloud minutes. Needs node and livekit-server (on PATH or LIVEKIT_SERVER). Run from genesis/: python3 tests/live_group_e2e.py"""
import functools, http.server, json, urllib.request, os, shutil, socket, subprocess, sys, threading, time
from playwright.sync_api import sync_playwright

BIN = os.environ.get("LIVEKIT_SERVER") or shutil.which("livekit-server")
if not BIN: sys.exit("livekit-server not found: put it on PATH or set LIVEKIT_SERVER")
PEOPLE = int(os.environ.get("LIVE_PEOPLE", "12"))
SHOTS = os.environ.get("LIVE_SHOTS")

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

start_lk = lambda: subprocess.Popen([BIN, "--dev", "--bind", "127.0.0.1", "--node-ip", "127.0.0.1", "--config-body", "rtc:\n  enable_loopback_candidate: true\n"], stdout=subprocess.DEVNULL, stderr=open("/tmp/livekit-group.log", "w"))
lk = start_lk()
api = subprocess.Popen(["node", "tests/live_token_dev.mjs"], stdout=subprocess.PIPE, text=True)
try:
    API = "http://127.0.0.1:%s" % api.stdout.readline().strip()
    for _ in range(100):
        try: socket.create_connection(("127.0.0.1", 7880), 0.2).close(); break
        except OSError: time.sleep(0.2)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required",
                                    "--disable-features=WebRtcHideLocalIpsWithMdns", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"])
        def person(name, width=390, height=780, room="group-test", wait=False):
            c = b.new_context(service_workers="block", viewport={"width": width, "height": height})
            c.route(lambda u: not u.startswith((BASE, API, "http://127.0.0.1:7880/")), lambda r: r.abort())   # nothing leaves this machine
            c.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS={config:{supabaseUrl:'%s',supabaseAnonKey:'test'}};" % API))
            c.route("**/js/auth.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS.auth={requireAuth:async()=>({name:'%s'}),getAccessToken:async()=>'test:%s'};" % (name, name)))
            c.route("**/js/supabase-loader.js", lambda r: r.fulfill(content_type="text/javascript", body="window.supabase={createClient:()=>({})};"))
            for f in ("js/providers/auth-provider.js",):
                c.route("**/" + f, lambda r: r.fulfill(content_type="text/javascript", body=""))
            pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(name + " " + str(e)))
            pg.goto(BASE + "live.html?room=" + room)
            if not wait: pg.uncheck("#liveWaitOn")
            pg.click("#liveJoin")
            pg.wait_for_selector("#liveRoom:not([hidden]), #liveWaiting:not([hidden])", timeout=40000)
            return pg
        people = [person("p%02d" % i) for i in range(PEOPLE)]
        first, last = people[0], people[-1]
        for pg in people: pg.wait_for_function("document.querySelector('#liveCount').textContent === '%d'" % PEOPLE, timeout=60000)
        ok(True, "%d people are in one call and every screen counts %d" % (PEOPLE, PEOPLE))
        pages = -(-PEOPLE // 9)
        ok(first.locator(".live-tile").count() == 9 and first.inner_text("#livePageLabel") == "1 / %d" % pages, "a phone shows 9 on page 1 of %d" % pages)

        PLAYING = "() => [...document.querySelectorAll('.live-tile video')].filter(v => !v.hidden && v.videoWidth > 0 && v.currentTime > 0).length"
        first.wait_for_function("(%s)() === 9" % PLAYING, timeout=60000)
        ok(True, "all 9 pictures on page 1 are playing")
        want_audio = "document.querySelectorAll('#liveAudio audio').length"
        # People who joined after six others start muted: their sound exists only once they unmute.
        speaking = sum(1 for pg in people if pg.get_attribute("#liveMic", "aria-pressed") == "false")
        ok(speaking == 6 and last.get_attribute("#liveMic", "aria-pressed") == "true", "the first 6 join with mic on, later people join muted (%d on)" % speaking)
        last.click("#liveMic")
        first.wait_for_function("%s === %d" % (want_audio, speaking), timeout=20000)
        ok(True, "someone on page 2 unmutes and is heard on page 1")
        if SHOTS: first.screenshot(path=SHOTS + "/page1.png")

        shown = lambda pg: pg.evaluate("[...document.querySelectorAll('.live-tile')].map(t => t.querySelector('.live-name').textContent)")
        page1 = shown(first)
        first.click("#liveNext")
        first.wait_for_function("(%s)() === %d" % (PLAYING, PEOPLE - 9), timeout=30000)
        page2 = shown(first)
        ok(len(page2) == PEOPLE - 9 and not set(page1) & set(page2) and len(set(page1 + page2)) == PEOPLE, "page 2 shows the other %d, everyone appears once" % (PEOPLE - 9))
        ok(first.locator("#liveAudio audio").count() == speaking, "everyone who is unmuted is still heard: sound from page 1 keeps playing on page 2")
        if SHOTS: first.screenshot(path=SHOTS + "/page2.png")
        first.click("#livePrev")
        first.wait_for_function("(%s)() === 9" % PLAYING, timeout=30000)
        ok(True, "going back brings page 1's pictures back")

        people[1].click("#liveCam")
        first.wait_for_function("[...document.querySelectorAll('.live-tile')].some(t => t.querySelector('.live-name').textContent === 'p01' && t.querySelector('video').hidden)", timeout=15000)
        ok(True, "camera off shows the initial for others")
        people[2].click("#liveLeave")
        first.wait_for_function("document.querySelector('#liveCount').textContent === '%d'" % (PEOPLE - 1), timeout=20000)
        ok(people[2].inner_text("#liveEndedText") == "You left", "leaving removes the person for everyone")

        wide = person("desk", 1280, 800)
        wide.wait_for_function("document.querySelectorAll('.live-tile').length === %d" % PEOPLE, timeout=30000)
        ok(wide.locator("#livePager").is_hidden(), "a laptop shows all %d at once" % PEOPLE)
        wide.wait_for_function("(%s)() === %d" % (PLAYING, PEOPLE - 1), timeout=90000)   # one person turned their camera off
        ok(True, "the laptop plays all %d pictures that are on" % (PEOPLE - 1))
        if SHOTS: wide.screenshot(path=SHOTS + "/wide.png")
        again = person("p00")
        first.wait_for_selector("#liveEnded:not([hidden])", timeout=20000)
        ok(first.inner_text("#liveEndedText") == "You joined on another device", "one account on two devices: the older one is told why")
        host = person("host", room="lecture1", wait=True)
        guest = person("guest", room="lecture1", wait=True)
        ok(guest.locator("#liveWaiting").is_visible() and host.locator("#liveRoom").is_visible(), "the second person waits, the host does not")
        host.wait_for_function("document.querySelector('#liveCount').textContent.includes('1 waiting')", timeout=20000)
        ok(host.locator(".live-tile").count() == 1 and guest.locator("#liveAudio audio").count() == 0, "someone waiting has no tile and hears nothing")
        host.click("#liveCount")
        if SHOTS: host.screenshot(path=SHOTS + "/people.png")
        host.click("#livePanelList button:has-text('Admit')")
        guest.wait_for_selector("#liveRoom:not([hidden])", timeout=20000)
        host.wait_for_function("document.querySelector('#liveCount').textContent === '2'", timeout=20000)
        guest.wait_for_function("document.querySelectorAll('#liveAudio audio').length === 1", timeout=30000)
        ok(True, "admit lets them in, with sound")
        host.click("#livePanelClose"); host.click("#liveChat")
        guest.click("#liveChat"); guest.fill("#liveChatText", "<img src=x> hello"); guest.click("#liveChatForm button")
        host.wait_for_function("document.querySelector('#livePanelList').textContent.includes('<img src=x> hello')", timeout=15000)
        ok(host.locator("#livePanelList img").count() == 0, "chat arrives, as plain text")
        host.click("#livePanelClose"); host.click("#liveCount")
        host.click("#livePanelList button:has-text('Mute'):not([disabled])")
        guest.wait_for_function("document.querySelector('#liveMic').getAttribute('aria-pressed') === 'true'", timeout=15000)
        ok(True, "host mutes, and the muted person's button shows it")
        guest.click("#livePanelClose"); guest.click("#liveCount")
        ok(guest.locator("#livePanelList button").count() == 0, "a guest gets no host buttons")
        guest.click("#livePanelClose"); guest.click("#liveHand")
        host.wait_for_function("document.querySelector('#livePanelList').textContent.includes('\u270b guest')", timeout=15000)
        ok(True, "a raised hand shows in the host's list")
        guest.click("#liveMore"); guest.click("#livePanelList button:has-text('\U0001F44F')")
        host.wait_for_selector(".live-react", state="attached", timeout=10000)
        ok(True, "a reaction shows on the other screen")
        guest.click("#liveMore"); guest.click("#livePanelList button:has-text('Speaker view')")
        guest.wait_for_selector("#liveGrid.speaker", timeout=10000)
        guest.wait_for_function("(%s)() >= 1" % PLAYING, timeout=30000)
        ok(True, "speaker view shows one big picture and a strip")
        host.click("#livePanelList button:has-text('Remove')")
        guest.wait_for_selector("#liveEnded:not([hidden])", timeout=20000)
        ok(guest.inner_text("#liveEndedText") == "You were removed", "remove ends their call")
        guest.click("#liveRejoin")
        guest.wait_for_function("document.querySelector('#liveError').textContent.includes('removed')", timeout=20000)
        ok(True, "and they cannot rejoin")
        h, g = person("boss", room="lecture2", wait=True), person("stu", room="lecture2", wait=True)
        late = person("stu2", room="lecture2", wait=True)
        h.wait_for_function("document.querySelector('#liveCount').textContent.includes('2 waiting')", timeout=20000)
        h.click("#liveCount"); h.click("#livePanelList button:has-text('Admit all')")
        for pg in (g, late): pg.wait_for_selector("#liveRoom:not([hidden])", timeout=20000)
        ok(True, "admit all lets everyone waiting in")
        h.click("#livePanelList .live-person:has-text('stu2') button:has-text('Co-host')")
        late.wait_for_function("document.querySelector('#liveCount').textContent === '3'", timeout=20000)
        late.click("#liveCount")
        late.wait_for_selector("#livePanelList button:has-text('Lock call')", timeout=20000)
        ok(True, "a co-host gets the host tools")
        h.click("#livePanelList button:has-text('Turn chat off')")
        g.click("#liveChat")
        g.wait_for_function("document.querySelector('#liveChatText').disabled", timeout=15000)
        ok(True, "chat off disables the guest's box")
        h.click("#livePanelList button:has-text('Turn chat on')")
        g.wait_for_function("!document.querySelector('#liveChatText').disabled", timeout=15000)
        g.fill("#liveChatText", "saved line"); g.click("#liveChatForm button")
        g.wait_for_function("document.querySelector('#liveChatText').value === ''", timeout=10000)
        h.click("#livePanelList button:has-text('Lock call')")
        h.wait_for_selector("#livePanelList button:has-text('Unlock call')", timeout=15000)
        def token(who, body):
            try: return urllib.request.urlopen(urllib.request.Request(API + "/functions/v1/live-token", data=json.dumps(body).encode(), headers={"Authorization": "Bearer test:" + who})).status
            except urllib.error.HTTPError as e: return e.code
        ok(token("outsider", {"code": "lecture2"}) == 423, "a locked call refuses a newcomer")
        h.click("#livePanelList button:has-text('Unlock call')")
        h.wait_for_selector("#livePanelList button:has-text('Lock call')", timeout=15000)
        newer = person("stu3", room="lecture2", wait=True)
        h.wait_for_function("document.querySelector('#liveCount').textContent.includes('1 waiting')", timeout=20000)
        h.click("#livePanelList button:has-text('Admit')")
        newer.wait_for_selector("#liveRoom:not([hidden])", timeout=20000); newer.click("#liveChat")
        newer.wait_for_function("document.querySelector('#livePanelList').textContent.includes('saved line')", timeout=15000)
        ok(True, "a late joiner sees the saved chat")
        h.click("#livePanelClose"); h.click("#liveLeave"); h.click("#livePanelList button:has-text('End for everyone')")
        for pg in (g, late, newer): pg.wait_for_selector("#liveEnded:not([hidden])", timeout=20000)
        ok(g.inner_text("#liveEndedText") == "The call ended" and token("stu", {"code": "lecture2"}) == 410, "end for all closes the call")
        a, c2 = person("ra", room="recover1"), person("rb", room="recover1")
        lk.kill(); lk.wait(); time.sleep(6)
        lk = start_lk()
        for pg in (a, c2): pg.wait_for_function("!document.querySelector('#liveRoom').hidden && document.querySelector('#liveStatus').hidden && document.querySelector('#liveCount').textContent === '2'", timeout=90000)
        ok(True, "after the call server dies and returns, both come back by themselves")
        b.close()
finally:
    api.kill(); lk.kill(); lk.wait(); web.shutdown()
print("%d failure(s)" % len(errs)); [print("  " + e) for e in errs]
sys.exit(1 if errs else 0)
