"""Step 2.15 F497: search the existing animated-sticker library in the live editor.
Serve genesis/ on :8765 and run with Playwright. Browser execution may require the full editor fixtures."""
import sys
from playwright.sync_api import sync_playwright

fails = []
def check(name, ok, info=""):
    print(("PASS " if ok else "FAIL ") + name, info)
    if not ok: fails.append(name)

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox"])
    page = browser.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://localhost:8765/editor-pro.html")
    page.wait_for_selector(".pcard.new")
    page.click(".pcard.new")
    page.click(".mcard .btn.key:has-text('Create')")
    page.wait_for_selector("#studio:not([hidden])")
    page.evaluate("() => EdUI.openTool('sticker')")
    page.wait_for_selector("[data-act='sticker-search']")
    page.wait_for_function("document.querySelectorAll('[data-lib=animated] button[aria-label]').length >= 20")
    search = page.locator("[data-act='sticker-search']")
    search.fill("heart")
    page.wait_for_timeout(150)
    rows = page.locator("[data-lib=animated] button[aria-label]")
    visible = page.locator("[data-lib=animated] button[aria-label]:visible")
    names = visible.evaluate_all("(xs) => xs.map(x => x.getAttribute('aria-label'))")
    check("heart query filters to heart-named animated stickers",
          set(names) == {"heart-eyes", "red-heart", "gift-heart"}, names)
    search.fill("party popper")
    page.wait_for_timeout(100)
    names = page.locator("[data-lib=animated] button[aria-label]:visible").evaluate_all(
        "(xs) => xs.map(x => x.getAttribute('aria-label'))")
    check("multiword query matches hyphenated sticker names", names == ["party-popper"], names)
    search.fill("not-a-real-sticker")
    page.wait_for_timeout(100)
    check("no-match query hides every sticker",
          page.locator("[data-lib=animated] button[aria-label]:visible").count() == 0)
    search.fill("")
    page.wait_for_timeout(100)
    check("clearing search restores the full library",
          page.locator("[data-lib=animated] button[aria-label]:visible").count() >= 20)
    check("no browser exceptions", not errors, errors)
    browser.close()

print("FAILED:", fails)
sys.exit(1 if fails else 0)
