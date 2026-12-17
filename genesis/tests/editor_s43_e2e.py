"""Sticker packs: motion and 3D stickers list, add to the timeline and draw; the new sounds are listed."""
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    open_panel = "()=>{EdUI.selectClip(null);EdUI.S.tool='sticker';EdUI.renderSheet()}"
    for lib in ("motion", "three"):
        pg.evaluate(open_panel); pg.wait_for_selector(f"[data-lib='{lib}'] button")
        n = "()=>EdUI.S.p.tracks.reduce((a,t)=>a+t.clips.length,0)"; before = pg.evaluate(n)
        pg.click(f"[data-lib='{lib}'] button >> nth=0"); pg.wait_for_function(f"({n})() > {before}", timeout=20000)
        check(f"{lib} sticker lands on the timeline", True)
    pg.evaluate("async()=>{await EdUI.S.eng.renderAt(1)}")
    check("a motion sticker draws on the preview", pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.shape&&c.shape.kind==='lottie');const v=document.createElement('canvas');v.width=v.height=200;const x=v.getContext('2d');x.translate(100,100);EdLottie.draw(x,c.shape.data,1,180);return x.getImageData(0,0,200,200).data.some((p,i)=>i%4===3&&p>0)}"))
    lib = pg.evaluate("async()=>(await (await fetch('assets/library/sfx.json')).json()).sounds.filter(s=>s.g).map(s=>s.id)")
    check("35 Genesis sounds listed", len(lib) == 35, len(lib))
    check("every new sound file is there", pg.evaluate("async(ids)=>(await Promise.all(ids.map(i=>fetch('assets/library/sfx/'+i+'.mp3').then(r=>r.ok)))).every(Boolean)", lib))
    check("no page errors", not errs, errs[:3]); b.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
