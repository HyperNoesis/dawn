"""Step 2.15 F505/F506: progress/timer and social/subscribe graphics in the real editor."""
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
    page.wait_for_selector("[data-act='graphic-progress']")
    page.locator("[data-act='graphic-color']").evaluate("(el) => { el.value = '#00ff00'; el.dispatchEvent(new Event('input', { bubbles: true })); }")
    page.locator("[data-act='graphic-duration']").fill("10")
    page.click("[data-act='graphic-progress']")
    page.wait_for_function("() => EdUI.S.p.tracks.some(t => t.clips.some(c => c.graphic && c.graphic.kind === 'progress'))")
    progress = page.evaluate("""() => {
      const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.graphic&&x.graphic.kind==='progress');
      return c && {duration:c.dur, kind:c.graphic.kind, color:c.graphic.color};
    }""")
    check("progress bar is a timeline-backed graphic", bool(progress and progress["duration"] == 10 and progress["color"]), progress)
    page.evaluate("async () => { await EdUI.S.eng.renderAt(5); }")
    green = page.evaluate("""() => {
      const e=EdUI.S.eng, d=e.cv.getContext('2d').getImageData(0,0,e.cv.width,e.cv.height).data;
      let n=0; for(let i=0;i<d.length;i+=4) if(d[i+1]>120&&d[i+1]>d[i]*1.4&&d[i+1]>d[i+2]*1.2)n++;
      return n;
    }""")
    check("progress is drawn by the editor compositor", green > 30, green)
    page.click("#btnUndo")
    page.wait_for_timeout(150)

    page.locator("[data-act='graphic-duration']").fill("70")
    page.click("[data-act='graphic-timer']")
    page.wait_for_function("() => EdUI.S.p.tracks.some(t => t.clips.some(c => c.graphic && c.graphic.kind === 'timer'))")
    timer = page.evaluate("""() => EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.graphic&&c.graphic.kind==='timer').graphic""")
    check("countdown timer stores its configured duration", timer["duration"] == 70, timer)

    page.locator("[data-act='graphic-handle-text']").fill("@creator")
    page.click("[data-act='graphic-handle']")
    page.wait_for_function("() => EdUI.S.p.tracks.some(t => t.clips.some(c => c.graphic && c.graphic.kind === 'handle'))")
    handle = page.evaluate("""() => EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.graphic&&c.graphic.kind==='handle').graphic.text""")
    check("social handle text is saved in the project", handle == "@creator", handle)

    page.locator("[data-act='graphic-subscribe-text']").fill("Genesis Studio")
    page.click("[data-act='graphic-subscribe']")
    page.wait_for_function("() => EdUI.S.p.tracks.some(t => t.clips.some(c => c.graphic && c.graphic.kind === 'subscribe'))")
    subscribe = page.evaluate("""() => EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.graphic&&c.graphic.kind==='subscribe').graphic.text""")
    check("subscribe card text is saved in the project", subscribe == "Genesis Studio", subscribe)
    page.evaluate("async () => { await EdUI.S.eng.renderAt(1); }")
    labels = page.evaluate("""() => {
      const c=EdUI.S.eng.cv, x=c.getContext('2d'), d=x.getImageData(0,0,c.width,c.height).data;
      let bright=0; for(let i=0;i<d.length;i+=4) if(d[i]>180&&d[i+1]>180&&d[i+2]>180)bright++;
      return bright;
    }""")
    check("social/subscribe graphics render through the editor engine", labels > 50, labels)
    check("no browser exceptions", not errors, errors)
    browser.close()

print("FAILED:", fails)
sys.exit(1 if fails else 0)
