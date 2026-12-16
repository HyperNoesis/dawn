"""Step 2.15 F501: import a local Lottie JSON, render by project time and reopen."""
import json, sys
from playwright.sync_api import sync_playwright

ANIM = {
    "v": "5.13.0", "fr": 30, "ip": 0, "op": 60, "w": 100, "h": 100,
    "nm": "Genesis Lottie Test", "ddd": 0, "assets": [],
    "layers": [{
        "ddd": 0, "ind": 1, "ty": 4, "nm": "Green square", "sr": 1,
        "ks": {
            "o": {"a": 0, "k": 100}, "r": {"a": 0, "k": 0},
            "p": {"a": 0, "k": [50, 50, 0]}, "a": {"a": 0, "k": [0, 0, 0]},
            "s": {"a": 0, "k": [100, 100, 100]}
        },
        "ao": 0,
        "shapes": [{
            "ty": "gr", "nm": "Green square", "it": [
                {"ty": "rc", "d": 1, "s": {"a": 0, "k": [60, 60]}, "p": {"a": 0, "k": [0, 0]}, "r": {"a": 0, "k": 0}, "nm": "Rectangle"},
                {"ty": "fl", "c": {"a": 0, "k": [0, 1, 0, 1]}, "o": {"a": 0, "k": 100}, "r": 1, "nm": "Fill"},
                {"ty": "tr", "p": {"a": 0, "k": [0, 0, 0]}, "a": {"a": 0, "k": [0, 0, 0]}, "s": {"a": 0, "k": [100, 100, 100]}, "r": {"a": 0, "k": 0}, "o": {"a": 0, "k": 100}, "sk": {"a": 0, "k": 0}, "sa": {"a": 0, "k": 0}, "nm": "Transform"}
            ]
        }],
        "ip": 0, "op": 60, "st": 0, "bm": 0
    }]
}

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
    page.wait_for_selector("[data-act='lottie-import']")
    page.locator("[data-act='lottie-file']").set_input_files({
        "name": "green-square.json", "mimeType": "application/json",
        "buffer": json.dumps(ANIM).encode("utf-8")
    })
    page.wait_for_function("() => EdUI.S.p.tracks.some(t => t.clips.some(c => c.lottie))")
    row = page.evaluate("""() => {
      const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.lottie);
      const a=c&&EdUI.S.p.assets[c.assetId];
      return c&&{kind:a.kind,dur:c.dur,w:a.w,h:a.h,id:c.assetId};
    }""")
    check("Lottie is stored as a local project asset", bool(row and row["kind"] == "lottie" and row["dur"] == 2 and row["w"] == 100), row)
    page.evaluate("async () => { await EdUI.S.eng.renderAt(1); }")
    green = page.evaluate("""() => {
      const e=EdUI.S.eng, d=e.cv.getContext('2d').getImageData(0,0,e.cv.width,e.cv.height).data;
      let n=0; for(let i=0;i<d.length;i+=4) if(d[i+1]>140&&d[i+1]>d[i]*1.3&&d[i+1]>d[i+2]*1.3)n++;
      return n;
    }""")
    check("Lottie frame renders into the editor preview", green > 50, green)
    pid = page.evaluate("() => EdUI.S.p.id")
    page.evaluate("""async (id) => {
      const p = await EdUI.Store.getProject(id);
      await EdUI.openProject(p);
    }""", pid)
    restored = page.evaluate("""() => {
      const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(x=>x.lottie);
      return !!(c && EdUI.S.eng.assets[c.assetId] && EdUI.S.eng.assets[c.assetId].lottie);
    }""")
    check("Lottie asset and clip restore after reopening project", restored)
    page.evaluate("async () => { await EdUI.S.eng.renderAt(1); }")
    green2 = page.evaluate("""() => {
      const e=EdUI.S.eng, d=e.cv.getContext('2d').getImageData(0,0,e.cv.width,e.cv.height).data;
      let n=0; for(let i=0;i<d.length;i+=4) if(d[i+1]>140&&d[i+1]>d[i]*1.3&&d[i+1]>d[i+2]*1.3)n++;
      return n;
    }""")
    check("restored Lottie still renders at the same project time", green2 > 50, green2)
    check("no browser exceptions", not errors, errors)
    browser.close()

print("FAILED:", fails)
sys.exit(1 if fails else 0)
