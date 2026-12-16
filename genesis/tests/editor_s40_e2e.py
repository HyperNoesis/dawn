"""Step 2.15 F500: draw vector strokes over the preview, save as a project overlay and undo."""
import sys
from playwright.sync_api import sync_playwright

fails = []
def check(name, ok, info=""):
    print(("PASS " if ok else "FAIL ") + name, info)
    if not ok: fails.append(name)

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox"])
    page = browser.new_context(service_workers="block", viewport={"width": 390, "height": 844}, has_touch=True).new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://localhost:8765/editor-pro.html")
    page.wait_for_selector(".pcard.new")
    page.click(".pcard.new")
    page.click(".mcard .btn.key:has-text('Create')")
    page.wait_for_selector("#studio:not([hidden])")
    page.evaluate("() => EdUI.openTool('sticker')")
    page.wait_for_selector("[data-act='doodle-start']")
    page.locator("[data-act='doodle-color']").evaluate("(el) => { el.value = '#ff2244'; el.dispatchEvent(new Event('input', { bubbles: true })); }")
    page.click("[data-act='doodle-start']")
    overlay = page.locator(".s40-doodle-overlay")
    overlay.wait_for(state="visible")
    box = overlay.bounding_box()
    assert box
    page.mouse.move(box["x"] + box["width"] * 0.25, box["y"] + box["height"] * 0.5)
    page.mouse.down()
    page.mouse.move(box["x"] + box["width"] * 0.75, box["y"] + box["height"] * 0.5, steps=8)
    page.mouse.up()
    draft = overlay.get_attribute("data-strokes")
    check("live drawing overlay records a stroke", draft == "1", draft)
    page.click("[data-act='doodle-save']")
    page.wait_for_function("() => EdUI.S.p.tracks.some(t => t.clips.some(c => c.doodle))")
    found = page.evaluate("""() => {
      const rows = EdUI.S.p.tracks.flatMap(t => t.clips.map(c => ({c, kind:t.kind})));
      const f = rows.find(x => x.c.doodle);
      return f && {kind:f.kind, clipType:f.c.type, strokes:f.c.doodle.strokes.length,
        points:f.c.doodle.strokes[0].points.length, color:f.c.doodle.strokes[0].color};
    }""")
    check("drawing is saved as vector data on an overlay sticker clip",
          bool(found and found["kind"] == "text" and found["clipType"] == "sticker" and
               found["strokes"] == 1 and found["points"] >= 2 and found["color"] == "#ff2244"),
          found)
    page.evaluate("async () => { await EdUI.S.eng.renderAt(1); }")
    pixels = page.evaluate("""() => {
      const e=EdUI.S.eng, d=e.cv.getContext('2d').getImageData(0,0,e.cv.width,e.cv.height).data;
      let red=0; for(let i=0;i<d.length;i+=4) if(d[i]>180&&d[i+1]<100&&d[i+2]<130) red++;
      return red;
    }""")
    check("saved vector stroke is visible in the preview", pixels > 40, pixels)
    page.click("#btnUndo")
    page.wait_for_timeout(200)
    remains = page.evaluate("() => EdUI.S.p.tracks.some(t => t.clips.some(c => c.doodle))")
    check("one undo removes the whole drawing", not remains)
    check("drawing surface is removed after save", page.locator(".s40-doodle-overlay").count() == 0)
    check("no browser exceptions", not errors, errors)
    browser.close()

print("FAILED:", fails)
sys.exit(1 if fails else 0)
