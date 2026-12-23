"""Browser test: first-run tour, help, dialog accessibility, timeline clip names, and a project bundle round trip
(export in one browser profile, import in a fresh one: the media must come with it). Zero console errors required.
Needs /tmp/media/a.webm (see README) and the genesis folder served on :8765. Set CHROME_PATH to use a system Chrome."""
import os, sys
from playwright.sync_api import sync_playwright
errs = []; fails = []
def check(name, ok, extra=""):
    print(("ok   " if ok else "FAIL ") + name + (" " + str(extra) if extra != "" else ""))
    if not ok: fails.append(name)
def watch(pg):
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.on("console", lambda m: (errs.append("CONSOLE " + m.text) if m.type == "error" and "404" not in m.text else None))
URL = "http://localhost:8765/editor-pro.html"
with sync_playwright() as p:
    kw = {"args": ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]}
    if os.environ.get("CHROME_PATH"): kw["executable_path"] = os.environ["CHROME_PATH"]
    b = p.chromium.launch(**kw)

    # ---- profile 1: tour, help, a11y, export ----
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True, accept_downloads=True)
    pg = ctx.new_page(); watch(pg); pg.goto(URL); pg.wait_for_selector(".pcard.new")
    pg.wait_for_selector(".mcard[role=dialog] h3", timeout=5000)
    check("tour opens on first visit", pg.inner_text(".mcard h3") == "Add your media")
    check("dialog is labelled and modal", pg.get_attribute(".mcard", "aria-modal") == "true" and bool(pg.get_attribute(".mcard", "aria-labelledby")))
    for _ in range(3): pg.click("[data-act=tour-next]"); pg.wait_for_timeout(150)
    check("tour reaches the last step", pg.inner_text("[data-act=tour-next]") == "Start editing")
    pg.click("[data-act=tour-next]"); pg.wait_for_timeout(200)
    check("tour closes and is remembered", pg.query_selector(".modal") is None and pg.evaluate("()=>localStorage.getItem('ged_tour_v1')") == "1")
    pg.reload(); pg.wait_for_selector(".pcard.new"); pg.wait_for_timeout(1600)
    check("tour does not return", pg.query_selector(".modal") is None)
    pg.click("#btnHelp"); pg.wait_for_selector(".mcard h3")
    check("help opens with shortcuts", pg.inner_text(".mcard h3") == "Help" and "Split the selected clip" in pg.inner_text(".mcard"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200); check("Esc closes help", pg.query_selector(".modal") is None)
    pg.keyboard.press("?"); pg.wait_for_selector(".mcard h3"); check("? opens help", pg.inner_text(".mcard h3") == "Help")
    pg.keyboard.press("Tab"); focused_in = pg.evaluate("()=>!!document.activeElement.closest('.modal')"); check("focus stays inside the dialog", focused_in)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200)

    pg.click(".pcard.new"); pg.wait_for_selector(".mcard .btn.key"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.wait_for_timeout(300)
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/a.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(800)
    lab = pg.get_attribute(".clip.t-video", "aria-label") or ""
    check("timeline clip has a name for screen readers", lab.startswith("Video") and "starts at" in lab, lab)
    check("clip is keyboard reachable", pg.get_attribute(".clip.t-video", "tabindex") == "0" and pg.get_attribute("#tools", "role") == "toolbar")
    with pg.expect_download() as dl: pg.click('#btnTopMore'); pg.click(".top-menu button:has-text('Project file')")
    d = dl.value; d.save_as("/tmp/b.genp"); size = os.path.getsize("/tmp/b.genp"); src = os.path.getsize("/tmp/media/a.webm")
    check("bundle download carries the media", d.suggested_filename.endswith(".genp") and size > src, "%d bytes (clip is %d)" % (size, src))
    open("/tmp/bad.genp", "wb").write(b"this is not a bundle at all")
    ctx.close()

    # ---- profile 2: a fresh browser profile imports it ----
    ctx2 = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    ctx2.add_init_script("localStorage.setItem('ged_tour_v1','1')")
    p2 = ctx2.new_page(); watch(p2); p2.goto(URL); p2.wait_for_selector(".pcard.new")
    with p2.expect_file_chooser() as fc2: p2.click("#btnImport")
    fc2.value.set_files("/tmp/bad.genp"); p2.wait_for_function("()=>document.getElementById('toast').classList.contains('on')")
    check("a non-bundle file is refused with a clear message", "not a Genesis project file" in p2.inner_text("#toast"), p2.inner_text("#toast"))
    p2.wait_for_timeout(2800)
    with p2.expect_file_chooser() as fc3: p2.click("#btnImport")
    fc3.value.set_files("/tmp/b.genp"); p2.wait_for_selector("#studio:not([hidden])", timeout=20000); p2.wait_for_selector(".clip.t-video", timeout=20000); p2.wait_for_timeout(1200)
    info = p2.evaluate("()=>{const S=EdUI.S;const id=Object.keys(S.p.assets)[0];return {name:S.p.name,blob:!!S.blobs[id],size:S.blobs[id]&&S.blobs[id].size,dur:S.eng.dur}}")
    check("imported project opens with its media", info["blob"] and info["size"] == src and info["dur"] > 1, info)
    check("imported copy is labelled", info["name"].endswith("(imported)"), info["name"])
    px = p2.evaluate("()=>{const c=document.getElementById('cv');const d=c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data;return d[0]+d[1]+d[2]}")
    check("preview draws the imported clip", px > 0, px)
    p2.click("#btnClose"); p2.wait_for_selector(".pcard:not(.new)"); check("project is listed after closing", len(p2.query_selector_all(".pcard:not(.new)")) == 1)
    ctx2.close(); b.close()
real = [e for e in errs if "Failed to load resource" not in e]
print("console errors:", len(real)); [print("  ", e) for e in real[:8]]
sys.exit(1 if (fails or real) else 0)
