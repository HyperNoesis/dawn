"""Step 2.18 F563: edit replaceable text slots before inserting a template."""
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
    page.evaluate("() => EdUI.openTool('text')")
    tile=page.locator("#sheetBody [data-tplid]").first
    template_id=tile.get_attribute("data-tplid")
    tile.click()
    page.wait_for_selector(".tpl-slots-modal")
    slots=page.locator(".tpl-slots-modal [data-tpl-slot]")
    count=slots.count()
    check("template shows editable fields for its text layers",count>=2,count)
    slots.nth(0).fill("GENESIS REPLACEABLE HEADLINE")
    slots.nth(1).fill("Custom supporting line")
    page.click("[data-act='tpl-insert']")
    page.wait_for_function("""() => EdUI.S.p.tracks.some(t => t.clips.some(c => c.tpl))""")
    got=page.evaluate("""(id) => EdUI.S.p.tracks.flatMap(t=>t.clips)
      .filter(c=>c.tpl===id&&c.type==='text').map(c=>c.text.str)""",template_id)
    check("inserted text clips contain the user's slot values",
          got[0]=="GENESIS REPLACEABLE HEADLINE" and got[1]=="Custom supporting line",got)
    check("all template layers retain the same template id and grouping",
          page.evaluate("(id) => { const c=EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.tpl===id); return c.length>=2 && new Set(c.map(x=>x.group)).size===1; }",template_id))
    page.click("#btnUndo")
    page.wait_for_timeout(150)
    remaining=page.evaluate("(id)=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.tpl===id))",template_id)
    check("one undo removes all inserted template layers",not remaining)
    check("no browser exceptions",not errors,errors)
    browser.close()

print("FAILED:",fails)
sys.exit(1 if fails else 0)
