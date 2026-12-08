"""Multi-select: select many, copy/paste several, delete several, locked tracks skipped."""
import sys
from playwright.sync_api import sync_playwright
errs = []; fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/a.webm", "/tmp/media/b.webm"]); pg.wait_for_function("document.querySelectorAll('.clip.t-video').length>=2", timeout=20000); pg.wait_for_timeout(1500)
    n = lambda: pg.evaluate("()=>EdUI.S.p.tracks.find(t=>t.kind==='main').clips.length")
    check("two clips imported", n() == 2, n())
    pg.click(".clip.t-video >> nth=0"); pg.click("#tools .tool:has-text('Select many')"); check("multi mode on", pg.evaluate("()=>Array.isArray(EdUI.S.multi)"))
    pg.click(".clip.t-video >> nth=1"); check("two selected", pg.evaluate("()=>EdUI.S.multi.length")==2)
    check("selected clips highlighted", pg.eval_on_selector_all(".clip.msel", "e=>e.length")==2)
    pg.click("#tools .tool:has-text('Copy (2)')"); check("multi mode ends after copy", pg.evaluate("()=>!EdUI.S.multi"))
    pg.evaluate("()=>{EdUI.S.sel=null;EdUI.S.eng.t=0.5;EdUI.renderTools()}"); pg.click("#tools .tool:has-text('Paste')"); pg.wait_for_timeout(600)
    check("paste adds both clips", n() == 4, n())
    pg.click(".clip.t-video >> nth=0"); pg.click("#tools .tool:has-text('Select many')"); pg.click(".clip.t-video >> nth=1"); pg.click(".clip.t-video >> nth=2")
    pg.click("#tools .tool:has-text('Delete (3)')"); pg.wait_for_timeout(500); check("delete removes the selected clips", n() == 1, n())
    pg.evaluate("()=>EdUI.undo&&EdUI.undo()"); 
    # locked track is skipped
    pg.evaluate("()=>{const t=EdUI.S.p.tracks.find(t=>t.kind==='main');t.locked=true;EdUI.S.multi=t.clips.map(c=>c.id);EdUI.renderTools()}")
    c0 = n(); pg.click("#tools .tool:has-text('Delete')"); pg.wait_for_timeout(300); check("locked track clips are not deleted", n() == c0)
    pg.keyboard.press("Escape"); check("Escape leaves multi mode", pg.evaluate("()=>!EdUI.S.multi"))
    b.close()
check("zero console errors", not errs, errs)
sys.exit(1 if fails else 0)
