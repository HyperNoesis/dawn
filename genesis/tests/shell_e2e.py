"""Phase D step 3: new app shell (tab bar on phone, side rail on desktop, Me sheet, command palette, return-after-sign-in)."""
import sys
from playwright.sync_api import sync_playwright
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append("ASSERT " + m)
BASE = "http://localhost:8765/"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    def mk(vp, mobile):
        ctx = b.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile)
        ctx.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
        ctx.route(lambda u: not u.startswith("http://localhost"), lambda r: r.abort())
        return ctx
    # ---- phone, guest
    ctx = mk({"width": 390, "height": 844}, True); ctx.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1')")
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE " + m.text[:150]) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
    for page, tab in (("home", "Home"), ("projects", "Library"), ("settings", "Me"), ("environments", "Library"), ("audio", "Me")):
        pg.goto(BASE + page + ".html"); pg.wait_for_selector(".u-tabbar", timeout=10000)
        ok(pg.eval_on_selector_all(".u-tabbar .u-tab", "e=>e.length") == 5, page + ": five tabs")
        cur = pg.evaluate("()=>{const a=document.querySelector('.u-tabbar [aria-current=page], .u-tabbar .u-tab.is-on');return a?a.textContent.trim():''}")
        ok(cur == tab, page + ": active tab is " + tab + " (got " + cur + ")")
        ok(pg.is_hidden(".u-rail"), page + ": rail hidden on phone")
        h = pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"); ok(h, page + ": no horizontal overflow")
    # last content item clears the tab bar
    pg.goto(BASE + "projects.html"); pg.wait_for_selector(".u-tabbar"); pg.wait_for_selector("#mainContent .g-btn", timeout=8000); pg.wait_for_timeout(1800)
    pg.evaluate("()=>{const m=document.getElementById('mainContent');m.scrollTop=m.scrollHeight;window.scrollTo(0,document.body.scrollHeight)}"); pg.wait_for_timeout(300)
    clear = pg.evaluate("()=>{const tb=document.querySelector('.u-tabbar').getBoundingClientRect().top;const b=[...document.querySelectorAll('#mainContent .g-btn')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.getBoundingClientRect().bottom);return b.length>0&&Math.max(...b)<=tb-8}")
    ok(clear, "projects: last content clears the tab bar (empty-state button no longer hidden)")
    pg.screenshot(path="/tmp/shell_phone_projects.png")
    # Me sheet
    pg.click(".u-tabbar [data-open-me]"); pg.wait_for_selector(".u-sheet.open")
    txt = pg.inner_text("#meSheet"); ok("Settings" in txt and "Plans" in txt and "Audio studio" in txt and "Leave guest mode" in txt and "Create an account" in txt, "Me sheet lists tools, account, guest actions")
    ok("Profile" not in txt.replace("Profile settings", ""), "guest does not see Profile")
    pg.screenshot(path="/tmp/shell_phone_me.png"); pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    ok(not pg.evaluate("()=>document.getElementById('meSheet').classList.contains('open')"), "Escape closes the Me sheet")
    # command palette
    pg.click("#openCmdkMobile"); pg.wait_for_selector(".u-cmdk.open"); pg.fill("#cmdkInput", "edit"); ok("Open Editor" in pg.inner_text("#cmdkList"), "palette filters")
    pg.keyboard.press("Enter"); pg.wait_for_url("**/editor-pro.html"); ok(True, "palette Enter opens the Editor")
    # studio: bare shell, no rail/tabbar visible
    pg.goto(BASE + "studio.html"); pg.wait_for_selector("#nav-root .u-cmdk", state="attached", timeout=15000); pg.wait_for_timeout(800)
    ok(pg.is_hidden(".u-tabbar") and pg.is_hidden(".u-rail"), "studio: shell chrome hidden")
    ctx.close()
    # ---- desktop, guest
    ctx = mk({"width": 1280, "height": 800}, False); ctx.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1')")
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.goto(BASE + "home.html"); pg.wait_for_selector(".u-rail", timeout=10000)
    ok(pg.is_hidden(".u-tabbar"), "desktop: tab bar hidden")
    ok(pg.eval_on_selector_all(".u-rail .u-rail__item", "e=>e.length") == 6, "desktop: five destinations + search in the rail")
    ok(pg.evaluate("()=>document.querySelector('.u-rail__item[aria-current=page]').textContent.trim()") == "Home", "desktop: Home active")
    w = pg.evaluate("()=>document.querySelector('.u-rail').getBoundingClientRect().width"); ok(abs(w - 88) < 1, "rail is 88px wide (" + str(w) + ")")
    pg.click(".u-rail [data-open-me]"); pg.wait_for_selector(".u-sheet.open"); pg.screenshot(path="/tmp/shell_desktop_me.png"); pg.keyboard.press("Escape")
    pg.keyboard.press("Control+k"); pg.wait_for_selector(".u-cmdk.open"); ok(True, "Ctrl+K opens palette"); pg.keyboard.press("Escape")
    pg.goto(BASE + "projects.html"); pg.wait_for_selector(".u-rail"); pg.wait_for_timeout(600); pg.screenshot(path="/tmp/shell_desktop_projects.png")
    ctx.close()
    # ---- signed out: protected page remembers where you were going
    ctx = mk({"width": 390, "height": 844}, True); pg = ctx.new_page()
    pg.goto(BASE + "projects.html"); pg.wait_for_url("**/auth.html*", timeout=10000)
    ok("next=projects.html" in pg.url, "signed-out redirect keeps next: " + pg.url)
    ctx.close(); b.close()
print("ERRORS:", errs if errs else "none"); sys.exit(1 if errs else 0)
