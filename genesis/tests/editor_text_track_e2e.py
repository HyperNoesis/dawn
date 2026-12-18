"""Step 3.9 F309: follow a subject with a text title, saving normal editable keyframes.
Serve genesis/ on :8765 with /_m/ mapped to the media folder (tools/make-test-media.sh makes subj.webm)."""
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, detail)
    if not passed:
        fails.append(name)

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
    page = browser.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/js/config.js", lambda route: route.fulfill(
        content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"
    ))
    page.goto("http://localhost:8765/editor-pro.html")
    page.wait_for_selector(".pcard.new")
    page.click(".pcard.new")
    page.click(".mcard .btn.key:has-text('Create')")
    page.wait_for_selector("#studio:not([hidden])")
    page.evaluate("""async()=>{
      const blob=await (await fetch('/_m/subj.webm')).blob();
      await EdUI.importBlobs([{blob,name:'subj.webm'}]);
    }""")
    page.evaluate("""()=>{
      const U=EdUI,M=U.M;
      U.edit(()=>{
        const c=M.textClip(0,'FOLLOW');
        c.dur=3; c.tf.x=-0.35; c.tf.y=-0.3; c.tf.s=1.4;
        M.addClip(U.S.p,c); U.S.sel=c.id; window.__textTrackId=c.id;
      });
    }""")
    check("text clips expose Follow subject", page.locator("#tools .tool:has-text('Follow subject')").count() == 1)
    page.locator("#tools .tool:has-text('Follow subject')").click()
    page.wait_for_selector("[data-act='track-open']")
    check("text tracking panel is available", "text" in page.inner_text("#sheetBody").lower())
    page.click("[data-act='track-open']")
    page.wait_for_selector("[data-track-mark]")
    page.wait_for_function("""()=>{
      const marker=document.querySelector('[data-track-mark]');
      return marker && marker.style.display==='block';
    }""")
    box=page.locator(".mcard canvas").bounding_box()
    page.mouse.click(box["x"] + box["width"] * 140 / 640, box["y"] + box["height"] * 0.5)
    page.click("[data-size='m']")
    page.click("[data-act='track-go']")
    page.wait_for_selector("[data-track-mark]", state="detached", timeout=120000)
    result=page.evaluate("""()=>{
      const c=EdUI.M.findClip(EdUI.S.p,window.__textTrackId).c;
      return {
        tracked:c.tracked,
        x:c.kf && c.kf.x || [],
        y:c.kf && c.kf.y || [],
        hidden:EdUI.S.p.tracks.map(t=>!!t.hidden)
      };
    }""")
    check("text receives editable x/y position keyframes",
          result["tracked"] and len(result["x"]) >= 2 and len(result["y"]) == len(result["x"]),
          {"keys":len(result["x"]), "tracked":result["tracked"]})
    check("tracking leaves every track visible", not any(result["hidden"]), result["hidden"])
    check("no browser page errors", not errors, errors)
    browser.close()

print("FAILS", fails)
raise SystemExit(1 if fails else 0)
