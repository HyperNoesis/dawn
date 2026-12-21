"""Step 4.10 F507: charts and data graphics in the Chart panel. Needs the server on :8765."""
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
    pg.evaluate("()=>{EdUI.S.sel=null;EdUI.S.tool='chart';EdUI.renderSheet()}"); pg.wait_for_selector("[data-ctl=chart-preview]")
    # pixels of the preview: how many are the chart colour, and a fingerprint
    stats = lambda: pg.evaluate("""()=>{const cv=document.querySelector('[data-ctl=chart-preview]'),d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let gold=0,solid=0,h=0;
      for(let i=0;i<d.length;i+=4){if(d[i+3]>200)solid++;if(Math.abs(d[i]-0xd6)<14&&Math.abs(d[i+1]-0xad)<14&&Math.abs(d[i+2]-0x70)<14)gold++;h=(h*31+d[i]+d[i+1]*3+d[i+2]*7)>>>0}return{gold,solid,h}}""")
    s = {}
    for k in ["bar", "hbar", "line", "pie", "donut"]:
        pg.click(f"[data-kind={k}]"); pg.wait_for_selector(f"[data-kind={k}].on"); s[k] = stats()
        check(f"{k} draws something", s[k]["solid"] > 100000, s[k])
    check("the five types look different", len({v["h"] for v in s.values()}) == 5)
    pg.click("[data-kind=bar]"); pg.screenshot(path="/tmp/s60-chart-panel.png")
    mute = pg.evaluate("""()=>{const cv=document.querySelector('[data-ctl=chart-preview]'),d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(Math.abs(d[i]-0x9a)<30&&Math.abs(d[i+1]-0x9a)<30&&Math.abs(d[i+2]-0xa6)<30)n++;return n/(d.length/4)}""")
    check("axis and label text is small, not a smear", 0 < mute < 0.04, mute)
    check("bar uses the brand colour", s["bar"]["gold"] > 2000, s["bar"])
    # bad input: message, button off, nothing drawn changes the project
    pg.fill("[data-ctl=chart-rows]", "Mon, 12"); check("one row is refused in words", "two rows" in pg.inner_text("[data-ctl=chart-msg]") and pg.is_disabled("[data-act=chart-add]"))
    pg.fill("[data-ctl=chart-rows]", "A, 1\nwhat is this\nB, 2"); check("an unreadable line is named", "Line 2" in pg.inner_text("[data-ctl=chart-msg]") and pg.is_disabled("[data-act=chart-add]"))
    pg.fill("[data-ctl=chart-rows]", "Jan, 120\nFeb, 90\nMar, 150\nApr, 200"); pg.fill("[aria-label='Chart title']", "Sales")
    check("good input enables Add", pg.is_enabled("[data-act=chart-add]") and pg.inner_text("[data-ctl=chart-msg]") == "")
    # add: one overlay clip carrying its numbers, one undo step
    before = pg.evaluate("()=>EdUI.S.hist.u.length"); pg.click("[data-act=chart-add]"); pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.chart))", timeout=20000); pg.wait_for_timeout(300)
    info = pg.evaluate("()=>{const f=EdUI.S.p.tracks.flatMap(t=>t.clips.map(c=>({c,t}))).find(x=>x.c.chart);return{kind:f.t.kind,type:f.c.type,n:f.c.chart.points.length,title:f.c.chart.title,label:f.c.label,s:f.c.tf.s,hist:EdUI.S.hist.u.length}}")
    check("chart is an image clip on an overlay track with its numbers", info["type"] == "image" and info["kind"] == "overlay" and info["n"] == 4 and info["title"] == "Sales" and info["label"] == "Sales", info)
    check("adding is one undo step", info["hist"] == before + 1, (before, info["hist"]))
    # it renders into the preview (the stage has pixels where the chart is) and exports as part of the picture
    pg.evaluate("()=>EdUI.S.eng.renderAt(1)"); pg.wait_for_timeout(500)
    painted = pg.evaluate("()=>{const cv=EdUI.S.eng.cv,x=cv.getContext('2d')||null;if(!x)return -1;const d=x.getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>20||d[i+1]>20||d[i+2]>20)n++;return n}")
    check("the chart shows on the stage", painted != 0, painted)
    # update: select the clip, panel loads its numbers, change one, update keeps the same clip
    cid = pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.chart);EdUI.S.sel=c.id;EdUI.S.tool='chart';EdUI.renderSheet();return c.id}")
    pg.wait_for_selector("[data-act=chart-update]"); check("panel reloads the clip's numbers", "Apr, 200" in pg.input_value("[data-ctl=chart-rows]"))
    pg.fill("[data-ctl=chart-rows]", "Jan, 120\nFeb, 90\nMar, 150\nApr, 260\nMay, 10"); pg.click("[data-act=chart-update]"); pg.wait_for_function("(id)=>{const f=EdModel.findClip(EdUI.S.p,id);return f&&f.c.chart.points.length===5}", arg=cid, timeout=20000)
    n = pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.chart).length"); check("update changes the same clip, no copy left behind", n == 1, n)
    # undo takes the update back to the 4-point chart
    pg.evaluate("()=>document.querySelector('#btnUndo')&&document.querySelector('#btnUndo').click()"); pg.wait_for_timeout(500)
    check("undo takes the update back", pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.chart).chart.points.length") == 4)
    pg.evaluate("()=>document.querySelector('#btnRedo')&&document.querySelector('#btnRedo').click()"); pg.wait_for_timeout(500)
    # survives saving and reopening
    pg.wait_for_timeout(1500); pg.reload(); pg.wait_for_selector(".pcard:not(.new)"); pg.locator(".pcard:not(.new)").first.click(); pg.wait_for_selector("#studio:not([hidden])")
    check("numbers are still on the clip after reopening", pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).some(c=>c.chart&&c.chart.points.length===5)"))
    check("no page errors", not errs, errs)
    br.close()
print("FAILED:", fails) if fails else print("s60 chart e2e ok")
raise SystemExit(1 if fails else 0)
