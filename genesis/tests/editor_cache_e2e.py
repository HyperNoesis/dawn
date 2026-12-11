"""Thumbnail/waveform cache in IndexedDB + snapping toggle. Needs /tmp/media and the dev server on :8765."""
import sys
from playwright.sync_api import sync_playwright
errs = []; fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
KEYS = """()=>new Promise((res)=>{const r=indexedDB.open('genesis-editor-pro');r.onsuccess=()=>{const d=r.result;if(!d.objectStoreNames.contains('cache'))return res(null);const q=d.transaction('cache').objectStore('cache').getAllKeys();q.onsuccess=()=>res(q.result)}})"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/a.webm", "/tmp/media/m.ogg"]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_selector(".clip.t-audio", timeout=20000); pg.wait_for_timeout(2500)
    keys = pg.evaluate(KEYS); print(keys)
    check("thumbnails cached", keys and any(k.startswith("th:") for k in keys))
    check("waveform peaks cached", keys and any(k.startswith("pk:") for k in keys))
    n_before = len(keys)
    # reopen the project: the cache must be hit (no new keys, strip images still render)
    pg.reload(); pg.wait_for_selector(".pcard:not(.new)"); pg.click(".pcard:not(.new)"); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(2000)
    check("strip renders from cache after reopen", pg.eval_on_selector_all(".clip.t-video .strip img", "e=>e.length") > 0)
    check("no duplicate cache entries", len(pg.evaluate(KEYS)) == n_before)
    # snapping toggle
    check("snap on by default", pg.evaluate("()=>!EdUI.S.snapOff"))
    pg.evaluate("document.querySelector('.trans').classList.add('more')"); pg.click("#btnSnap"); pg.evaluate("document.querySelector('.trans').classList.remove('more')"); check("snap toggled off", pg.evaluate("()=>EdUI.S.snapOff===true") and pg.get_attribute("#btnSnap", "aria-pressed") == "false")
    pg.evaluate("document.querySelector('.trans').classList.add('more')"); pg.click("#btnSnap"); pg.evaluate("document.querySelector('.trans').classList.remove('more')"); check("snap toggled on", pg.evaluate("()=>!EdUI.S.snapOff"))
    pg.screenshot(path="/tmp/s_snap.png")
    # deleting a clip's media drops its cache rows
    b.close()
check("zero console errors", not errs, errs)
sys.exit(1 if fails else 0)
