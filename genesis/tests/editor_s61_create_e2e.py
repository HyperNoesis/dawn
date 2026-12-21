"""PDF slides, 3D words, spot fix, collage, template link. Needs the server on :8765."""
from playwright.sync_api import sync_playwright
import io, struct, zlib
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
def png(w, h, rgb):
    raw = b"".join(b"\0" + bytes(rgb) * w for _ in range(h))
    ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b"")
def pdf(n):
    objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[%s]/Count %d>>" % (" ".join("%d 0 R" % (3 + i) for i in range(n)), n)] + ["<</Type/Page/Parent 2 0 R/MediaBox[0 0 320 180]>>"] * n
    out = b"%PDF-1.4\n"; off = []
    for i, o in enumerate(objs): off.append(len(out)); out += ("%d 0 obj%sendobj\n" % (i + 1, o)).encode()
    x = len(out); out += ("xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)).encode() + b"".join(b"%010d 00000 n \n" % o for o in off)
    return out + ("trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % (len(objs) + 1, x)).encode()
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); errs = []
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    tool = lambda t: pg.evaluate("t=>{EdUI.S.tool=t;EdUI.renderSheet()}", t)
    clips = lambda: pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips.map(c=>({id:c.id,type:c.type,asset:c.assetId,art:!!c.art3d,kind:t.kind})))")
    pick = lambda sel, files: (lambda fc: fc.value.set_files(files))
    def choose(sel, files):
        with pg.expect_file_chooser() as fc: pg.click(sel)
        fc.value.set_files(files)
    tool("slides"); choose("[data-act=pdf-pick]", {"name": "deck.pdf", "mimeType": "application/pdf", "buffer": pdf(3)})
    pg.wait_for_function("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).length===3", timeout=30000); check("3 PDF pages become 3 clips", True)
    tool("art3d"); pg.fill("[data-ctl=art-text]", "HELLO"); pg.click("[data-act=art-add]"); pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.art3d))", timeout=20000)
    check("3D words on an overlay track", [x["kind"] for x in clips() if x["art"]] == ["overlay"])
    first = [x for x in clips() if x["kind"] == "main"][0]
    pg.evaluate("id=>{EdUI.S.sel=id}", first["id"]); tool("spotfix"); pg.wait_for_function("()=>{const c=document.querySelector('[data-ctl=spot-cv]');return c&&c.width>300}")
    pg.click("[data-ctl=spot-cv]"); check("a fix enables Save", pg.is_enabled("[data-act=spot-save]"))
    n = len(clips()); pg.click("[data-act=spot-save]"); pg.wait_for_function("a=>{const f=EdModel.findClip(EdUI.S.p,a[0]);return f&&f.c.assetId!==a[1]}", arg=[first["id"], first["asset"]], timeout=20000)
    check("fix swaps the picture in the same clip", len(clips()) == n, (n, len(clips())))
    tool("photo"); choose("[data-act=photo-pick]", [{"name": "a.png", "mimeType": "image/png", "buffer": png(64, 64, (200, 0, 0))}, {"name": "b.png", "mimeType": "image/png", "buffer": png(64, 64, (0, 0, 200))}])
    pg.wait_for_selector("[data-act=photo-add]:not([disabled])"); n = len(clips()); pg.click("[data-act=photo-add]"); pg.wait_for_function("n=>EdUI.S.p.tracks.flatMap(t=>t.clips).length===n+1", arg=n, timeout=20000); check("collage added", True)
    code = pg.evaluate("()=>EdS61.encodeTemplate({name:'From a friend',ratio:'1:1',slots:[{type:'image',dur:3}],layers:[]})")
    pg.evaluate("c=>{location.hash='tpl='+c}", code); pg.wait_for_selector(".mcard .btn.danger:has-text('Add')"); pg.click(".mcard .btn.danger:has-text('Add')"); pg.wait_for_timeout(600)
    check("shared template saved", "From a friend" in pg.evaluate("async()=>(await EdStore.listTemplates()).map(t=>t.name)"))
    check("no page errors", not errs, errs)
    br.close()
print("FAILED:", fails) if fails else print("s61 e2e ok")
raise SystemExit(1 if fails else 0)
