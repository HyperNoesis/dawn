"""Filter library in the real editor (429 looks): browse, search, favourite, apply, and the look reaches the exported pixels. Serve genesis/ on :8765 and /_m -> /tmp/media."""
import sys
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("async()=>{const b=await (await fetch('/_m/a.webm')).blob();await EdUI.importBlobs([{blob:b,name:'a.webm'}])}")
    pg.evaluate("()=>{EdUI.selectClip(EdUI.M.mainTrack(EdUI.S.p).clips[0].id);EdUI.S.tool='filters';EdUI.renderSheet()}")
    pg.wait_for_selector("[data-filter]")
    import re; m = re.search(r"(\d+) filters", pg.inner_text("body"))
    print("COUNT", m and m.group(1))
    check("library lists hundreds of filters", bool(m) and int(m.group(1)) >= 100)
    cats = pg.evaluate("()=>Array.from(document.querySelectorAll('.libbar .chip')).map(x=>x.textContent)")
    check("categories are shown", len(cats) >= 14 and "Film" in cats and "Cinema" in cats, cats)
    pg.fill("[aria-label='Search filters']", "teal"); pg.wait_for_timeout(300)
    check("search narrows the list", 0 < len(pg.query_selector_all("[data-filter]")) < 40 and pg.query_selector("[data-filter='f.teal-orange']") is not None)
    pg.click("[aria-label='Favourite Teal Orange']")
    pg.fill("[aria-label='Search filters']", ""); pg.click(".libbar .chip:has-text('Favourites')"); pg.wait_for_timeout(200)
    check("favourite is kept in its own list", pg.query_selector_all("[data-filter]") and pg.query_selector("[data-filter='f.teal-orange']") is not None)
    pg.click("[data-filter='f.teal-orange']")  # still in the Favourites list
    r = pg.evaluate("""async()=>{const S=EdUI.S,c=EdUI.M.mainTrack(S.p).clips[0];const grab=()=>S.eng.cv.getContext('2d').getImageData(0,0,S.eng.w,S.eng.h).data;
      await S.eng.renderAt(0.5);const a=grab();const f=c.filter;c.filter={id:'none',k:100};await S.eng.renderAt(0.5);const o=grab();c.filter=f;let d=0;for(let i=0;i<a.length;i+=4)d+=Math.abs(a[i]-o[i])+Math.abs(a[i+2]-o[i+2]);
      const blob=await EdExport.exportMp4(S.eng,{long:480,fps:30,bitrate:2e6,persist:false});return {id:c.filter.id,k:c.filter.k,diff:d/(a.length/4),size:blob.size}}""")
    check("the look changes the picture and exports", r["id"] == "f.teal-orange" and r["diff"] > 4 and r["size"] > 10000, r)
    pg.mouse.move(0, 0); pg.screenshot(path="/tmp/shots/lib_filters.png")
    check("no page errors", not errs, errs)
    b.close()
print(len(fails), "failed"); sys.exit(1 if fails else 0)
