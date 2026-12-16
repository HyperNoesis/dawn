"""Step 2.17 F548: build an editable draft, hand it to the private studio teleprompter."""
import sys
from playwright.sync_api import sync_playwright

fails=[]
def check(name,ok,info=""):
    print(("PASS " if ok else "FAIL ")+name,info)
    if not ok:fails.append(name)

with sync_playwright() as p:
    browser=p.chromium.launch(args=["--no-sandbox"])
    page=browser.new_context(service_workers="block",viewport={"width":390,"height":844}).new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto("http://localhost:8765/editor-pro.html")
    page.wait_for_selector(".pcard.new")
    page.click(".pcard.new")
    page.click(".mcard .btn.key:has-text('Create')")
    page.wait_for_selector("#studio:not([hidden])")
    page.evaluate("() => EdUI.openTool('script')")
    page.wait_for_selector("[data-act='script-topic']")
    page.fill("[data-act='script-topic']","Why urban gardens matter")
    page.fill("[data-act='script-audience']","people living in busy cities")
    page.fill("[data-act='script-points']","Cooler neighbourhoods\nFresh food nearby\nStronger community ties")
    page.fill("[data-act='script-cta']","Try one small planter this week")
    page.click("[data-act='script-build']")
    page.wait_for_function("() => document.querySelector('[data-act=script-output]').value.includes('Cooler neighbourhoods')")
    draft=page.locator("[data-act='script-output']").input_value()
    check("draft includes the topic and supplied talking points",
          "Why urban gardens matter" in draft and "Fresh food nearby" in draft,draft[:240])
    page.click("[data-act='script-send-prompter']")
    page.wait_for_url("**/studio.html?panel=prompter")
    page.wait_for_function("() => window.VS && window.VS.prompter && window.VS.prompter.state.text.includes('Why urban gardens matter')")
    state=page.evaluate("""() => ({
      text:window.VS.prompter.state.text,
      show:window.VS.prompter.state.show,
      visible:document.getElementById('prompter').style.display,
      active:document.querySelector('.tool-tab[data-target="panel-prompter"]')?.classList.contains('active')
    })""")
    check("script is saved into the existing teleprompter",state["show"] and state["visible"]=="block" and state["text"]==draft,state)
    check("teleprompter tab opens automatically",state["active"],state)
    private_ui=page.evaluate("() => !document.querySelector('#canvas #prompter')")
    check("prompter remains separate from the video canvas",private_ui)
    check("no browser exceptions",not errors,errors)
    browser.close()
print("FAILED:",fails)
sys.exit(1 if fails else 0)
