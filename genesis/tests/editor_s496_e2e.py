"""Step 2.15 F496: animated sticker library is visible, searchable and inserts an animated overlay."""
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
    page.wait_for_selector("[data-lib='animated'] button[aria-label]")
    page.wait_for_function("document.querySelectorAll('[data-lib=animated] button[aria-label]').length === 36")
    names = page.locator("[data-lib='animated'] button[aria-label]").evaluate_all(
        "(xs) => xs.map(x => x.getAttribute('aria-label'))")
    check("all 36 locally indexed animated stickers appear", len(names) == 36 and "joy" in names and "heart-eyes" in names, names[:8])
    page.click("[data-lib='animated'] button[aria-label='joy']")
    page.wait_for_function("""() => EdUI.S.p.tracks.some(t => t.kind === 'overlay' &&
      t.clips.some(c => EdUI.S.p.assets[c.assetId] && EdUI.S.p.assets[c.assetId].name === 'joy.webp'))""")
    info = page.evaluate("""() => {
      const tr=EdUI.S.p.tracks.find(t=>t.kind==='overlay'&&t.clips.some(c=>EdUI.S.p.assets[c.assetId]&&EdUI.S.p.assets[c.assetId].name==='joy.webp'));
      const c=tr.clips.find(x=>EdUI.S.p.assets[x.assetId]&&EdUI.S.p.assets[x.assetId].name==='joy.webp');
      const a=EdUI.S.eng.assets[c.assetId];
      return {track:tr.kind,clipType:c.type,duration:c.dur,animated:!!(a&&a.anim),
        frames:a&&a.anim?a.anim.frames.length:0,decoded:a&&a.anim?EdAnim.supported():false};
    }""")
    check("choosing a sticker imports a project-backed overlay image", info["track"] == "overlay" and info["clipType"] == "image", info)
    check("WebP was decoded into multiple frames", info["animated"] and info["frames"] >= 2, info)
    check("clip duration follows the decoded animation", 1 <= info["duration"] <= 10, info)
    check("no browser exceptions", not errors, errors)
    browser.close()

print("FAILED:", fails)
sys.exit(1 if fails else 0)
