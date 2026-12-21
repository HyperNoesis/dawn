"""Step 4.15 F573: several brands in the Brand panel. Needs the server on :8765."""
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); errs = []
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    def panel():
        pg.evaluate("()=>{EdUI.S.sel=null;EdUI.S.tool='brand';EdUI.renderSheet()}"); pg.wait_for_selector("[data-ctl=brands]")
    def setcol(v): pg.evaluate("(v)=>{const i=document.querySelector('input[type=color][aria-label=\"Brand colour\"]');i.value=v;i.dispatchEvent(new Event('change'))}", v)
    col = lambda: pg.evaluate("()=>document.querySelector('input[type=color][aria-label=\"Brand colour\"]').value")
    panel(); check("one brand to start, no delete button", pg.locator("[data-ctl=brands] .chip").count() == 2 and pg.locator("[data-act=brand-delete]").count() == 0)
    setcol("#ff0000")
    pg.click("[data-act=brand-new]"); pg.fill(".mcard input", "Acme"); pg.click(".mcard .btn.key, .mcard .btn:has-text('OK')"); pg.wait_for_timeout(300)
    check("new brand is active and starts empty", pg.locator("[data-brand].on").inner_text() == "Acme" and col() != "#ff0000", col())
    check("delete is offered for the new brand", pg.locator("[data-act=brand-delete]").count() == 1)
    setcol("#00aa00")
    pg.click("[data-brand=main]"); pg.wait_for_timeout(300)
    check("first brand kept its own colour", col() == "#ff0000", col())
    pg.locator("[data-brand]:not([data-brand=main])").first.click(); pg.wait_for_timeout(300)
    check("second brand kept its own colour", col() == "#00aa00", col())
    pg.reload(); pg.wait_for_selector(".pcard:not(.new)"); pg.locator(".pcard:not(.new)").first.click(); pg.wait_for_selector("#studio:not([hidden])"); panel()
    check("active brand is remembered after reload", pg.locator("[data-brand].on").inner_text() == "Acme" and col() == "#00aa00", col())
    # a name already used is refused with a message and nothing is added
    pg.click("[data-act=brand-new]"); pg.fill(".mcard input", "acme"); pg.click(".mcard .btn.key, .mcard .btn:has-text('OK')"); pg.wait_for_timeout(300)
    check("duplicate name refused", pg.locator("[data-brand]").count() == 2 and "already have" in pg.inner_text("#toast"))
    # delete
    pg.click("[data-act=brand-delete]"); pg.locator(".btn:has-text('Delete'), .btn:has-text('OK'), .btn:has-text('Yes')").last.click(); pg.wait_for_timeout(500)
    check("deleting goes back to the first brand and removes the kit", pg.locator("[data-brand]").count() == 1 and col() == "#ff0000" and pg.evaluate("()=>Object.keys(localStorage).filter(k=>k.startsWith('genesis.brandkit.')).length") == 0)
    pg.screenshot(path="/tmp/s60-brands.png")
    check("no page errors", not errs, errs)
    br.close()
print("FAILED:", fails) if fails else print("s60 brands e2e ok")
raise SystemExit(1 if fails else 0)
