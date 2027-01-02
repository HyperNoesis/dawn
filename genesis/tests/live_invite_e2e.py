"""Live plan step 0.2: an invite survives every way of signing in. Supabase is a stand-in, so no account or email is used.
Run from genesis/: python3 tests/live_invite_e2e.py (starts its own web server)."""
import functools, http.server, json, sys, threading
from urllib.parse import quote
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.handle_error = lambda *a: None   # pages closed mid-download are not errors
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory="."))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:%d/" % srv.server_address[1]
ROOM = "call.html?room=abcd-efgh"
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append(m)

CONFIG = "window.VS=window.VS||{};window.VS.config={supabaseUrl:'https://stub.supabase.co',supabaseAnonKey:'stub',signalingUrl:''};"
# The stand-in records what the app asked for. A session is a localStorage entry shaped like Supabase's, which is what guard.js reads.
FAKE = """
(function(){
  var KEY='sb-stub-auth-token';
  var user={id:'u1',email:'l@example.com',user_metadata:{name:'Lecturer'}};
  var session=function(){return JSON.parse(localStorage.getItem(KEY)||'null')};
  var start=function(){localStorage.setItem(KEY,JSON.stringify({access_token:'a',refresh_token:'r',user:user}))};
  var note=function(k,v){var a=JSON.parse(localStorage.getItem('stub_calls')||'[]');a.push([k,v]);localStorage.setItem('stub_calls',JSON.stringify(a))};
  if(/access_token=/.test(location.hash)) start();
  var q={select:function(){return q},update:function(){return q},eq:function(){return q},maybeSingle:async function(){return {data:null}},upsert:function(){return q}};
  window.supabase={createClient:function(){return {from:function(){return q},rpc:async function(){return {data:true}},auth:{
    getSession:async function(){return {data:{session:session()}}},
    getUser:async function(){return {data:{user:user},error:null}},
    signInWithPassword:async function(){if(localStorage.getItem('stub_unconfirmed'))return {error:{message:'Email not confirmed'},data:{}};start();return {data:{user:user},error:null}},
    signUp:async function(a){note('signUp',a.options.emailRedirectTo||'');localStorage.setItem('stub_unconfirmed','1');return {data:{session:null,user:user},error:null}},
    signInWithOAuth:async function(a){note('google',a.options.redirectTo);return {error:null}},
    signInWithOtp:async function(a){note('magic',a.options.emailRedirectTo);return {error:null}},
    signOut:async function(){localStorage.removeItem(KEY)}
  }}}};
})();
"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    def context():
        c = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
        c.add_init_script("window.__gsStrict=true")
        c.route(lambda u: not u.startswith(BASE), lambda r: r.abort())
        c.route("**/auth/v1/settings", lambda r: r.fulfill(json={"external": {"google": True, "email": True}}))
        c.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body=CONFIG))
        c.route("**/vendor/supabase/supabase.js", lambda r: r.fulfill(content_type="text/javascript", body=FAKE))
        return c
    def invited():
        c = context(); pg = c.new_page()
        pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        pg.goto(BASE + ROOM)
        pg.wait_for_url("**/auth.html?next=*"); pg.wait_for_selector("#googleBtn", state="attached")
        return c, pg
    def calls(pg, kind): return [v for k, v in json.loads(pg.evaluate("localStorage.getItem('stub_calls')||'[]'")) if k == kind]
    def landed(pg, how):
        try:
            pg.wait_for_url("**/" + ROOM, timeout=15000); ok(True, how + " lands on the invite")
        except Exception:
            ok(False, how + " lands on the invite (got " + pg.url + ")")
    def show(pg, tab):
        pg.click("#tabSignUp" if tab == "up" else "#tabSignIn")

    # 1. password
    c, pg = invited(); show(pg, "in")
    pg.fill("#siEmail", "l@example.com"); pg.fill("#siPassword", "secret123"); pg.click("#signInForm button[type=submit]")
    landed(pg, "password"); c.close()

    # 2. new account with email confirmation, link opened in a different browser
    c, pg = invited(); show(pg, "up")
    pg.fill("#suName", "Lecturer One"); pg.fill("#suUser", "lecturer1"); pg.fill("#suEmail", "l@example.com"); pg.fill("#suPassword", "secret123")
    pg.click("#signUpForm button[type=submit]"); pg.wait_for_selector("#suNotice:not([hidden])")
    sent = calls(pg, "signUp"); link = sent[-1] if sent else ""
    ok(link == BASE + "auth.html?next=" + quote(ROOM, safe=""), "confirmation email carries the invite: " + link)
    c.close()
    c = context(); pg = c.new_page(); pg.goto(link + "#access_token=x&type=signup"); landed(pg, "email confirmation (other browser)"); c.close()

    # 3. Google: comes back to auth.html with no query
    c, pg = invited(); pg.click("#googleBtn"); pg.wait_for_function("(localStorage.getItem('stub_calls')||'').includes('google')")
    back = calls(pg, "google")[-1]
    ok(back == BASE + "auth.html", "Google return address is unchanged: " + back)
    pg.goto(back + "#access_token=x"); landed(pg, "Google"); c.close()

    # 4. magic link
    c, pg = invited(); show(pg, "in"); pg.fill("#siEmail", "l@example.com"); pg.click("#magicLink")
    pg.wait_for_selector("#siNotice:not([hidden])"); link = calls(pg, "magic")[-1]
    ok("next=call.html" in link, "sign-in email carries the invite")
    pg.goto("about:blank"); pg.goto(link + "#access_token=x"); landed(pg, "magic link"); c.close()   # a real email link opens fresh

    # an outside address is never followed
    c = context(); pg = c.new_page()
    pg.goto(BASE + "auth.html?next=https%3A%2F%2Fevil.example%2F#access_token=x")
    pg.wait_for_url("**/home.html", timeout=15000); ok(True, "outside address ignored, Home instead"); c.close()

    # signing out on purpose notes no page for the next person
    c, pg = invited(); show(pg, "in")
    pg.fill("#siEmail", "l@example.com"); pg.fill("#siPassword", "secret123"); pg.click("#signInForm button[type=submit]"); pg.wait_for_url("**/" + ROOM)
    ok(pg.evaluate("localStorage.getItem('g_next')") is None, "the note is used once")
    c.close()
    b.close()
srv.shutdown()
print("%d failure(s)" % len(errs)); [print("  " + e) for e in errs]
sys.exit(1 if errs else 0)
