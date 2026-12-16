"""Step 2.15 F504: create a QR sticker using the editor's local QR encoder.
Serve genesis/ on :8765 and run with Playwright."""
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
    page.wait_for_selector("[data-act='qr-payload']")
    page.fill("[data-act='qr-payload']", "https://example.com/genesis-test")
    page.click("[data-act='qr-add']")
    page.wait_for_function("""() => EdUI.S.p.tracks.some(t => t.clips.some(c =>
      c.qr && c.qr.payload === 'https://example.com/genesis-test'))""")
    info = page.evaluate("""() => {
      const rows = EdUI.S.p.tracks.flatMap(t => t.clips.map(c => ({c, track:t.kind})));
      const f = rows.find(x => x.c.qr && x.c.qr.payload === 'https://example.com/genesis-test');
      if (!f) return null;
      const a = EdUI.S.p.assets[f.c.assetId];
      const d = EdUI.S.eng.cv.getContext('2d').getImageData(0,0,EdUI.S.eng.w,EdUI.S.eng.h).data;
      let dark=0, light=0;
      for(let i=0;i<d.length;i+=28){const y=(d[i]+d[i+1]+d[i+2])/3;if(y<40)dark++;if(y>235)light++;}
      return {type:f.c.type,track:f.track,meta:f.c.qr,asset:a&&[a.w,a.h],dark,light};
    }""")
    check("QR is a project-backed image clip on an overlay lane",
          bool(info and info["type"] == "image" and info["track"] == "overlay" and
               info["meta"]["ecc"] == "M" and info["asset"] and info["asset"][0] > 0 and info["asset"][1] > 0),
          info)
    check("preview contains both QR dark and light modules",
          bool(info and info["dark"] > 100 and info["light"] > 100), info)
    page.evaluate("""() => {
      const U=EdUI, snap=U.S.hist.undo(U.M.snap(U.S.p));
      if(snap){U.M.restore(U.S.p,snap);U.changed();}
    }""")
    remains = page.evaluate("""() => EdUI.S.p.tracks.some(t =>
      t.clips.some(c => c.qr && c.qr.payload === 'https://example.com/genesis-test'))""")
    check("one undo removes the imported QR sticker", not remains)
    check("no browser exceptions", not errors, errors)
    browser.close()

print("FAILED:", fails)
sys.exit(1 if fails else 0)
