"""Step 1.6 timeline tools in the real editor. Serve genesis/ on :8765 and run tools/make-test-media.sh first."""
import sys
from playwright.sync_api import sync_playwright
errs, fails = [], []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
def run(p, vp, mobile):
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, service_workers="block")
    ctx.add_init_script("try{localStorage.setItem('ged_tour_v1','1')}catch(e){}")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "404" not in m.text and "Failed to load" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/a.webm", "/tmp/media/b.webm"]); pg.wait_for_function("document.querySelectorAll('.clip.t-video').length>=2", timeout=20000); pg.wait_for_timeout(1500)
    return b, pg
J = lambda pg, x: pg.evaluate("()=>{const S=EdUI.S,M=EdUI.M,p=S.p,main=()=>p.tracks.find(t=>t.kind==='main').clips;" + x + "}")
key = lambda pg, k: (pg.keyboard.press(k), pg.wait_for_timeout(250))
with sync_playwright() as p:
    b, pg = run(p, {"width": 1280, "height": 800}, False)
    J(pg, "S.sel=null;EdUI.seekTo(1)")
    # magnet
    pg.click("#btnMagnet"); check("magnet off", J(pg, "return p.magnet===false"))
    J(pg, "main()[1].start+=2;EdUI.changed()"); check("gap stays with magnet off", J(pg, "return main()[1].start-(main()[0].start+main()[0].dur)>1.9"))
    pg.click("#btnMagnet"); check("magnet on closes gap", J(pg, "return Math.abs(main()[1].start-main()[0].dur)<0.01"))
    # split all + prev/next cut
    J(pg, "EdUI.seekTo(1)"); key(pg, "Shift+S"); check("split all", J(pg, "return main().length===3"))
    J(pg, "EdUI.seekTo(0)"); key(pg, "ArrowDown"); check("next cut", J(pg, "return Math.abs(S.eng.t-1)<0.05"), J(pg, "return S.eng.t"))
    key(pg, "ArrowUp"); check("previous cut", J(pg, "return S.eng.t<0.05"))
    # range
    J(pg, "EdUI.seekTo(0.5)"); key(pg, "i"); J(pg, "EdUI.seekTo(2.5)"); key(pg, "o")
    check("range set", J(pg, "return !!p.range&&Math.abs(p.range.in-0.5)<0.01&&Math.abs(p.range.out-2.5)<0.01"), J(pg, "return JSON.stringify(p.range)"))
    check("range drawn", pg.locator(".tl-range").count() == 1)
    pg.click("#btnExport"); pg.wait_for_selector(".exsheet"); check("export uses the range", pg.locator(".exsheet input[aria-label='In in seconds']").input_value().startswith("0.5"))
    pg.click(".exsheet button[aria-label='Close']"); key(pg, "Alt+x"); check("range cleared", J(pg, "return !p.range"))
    # disable
    pg.click(".clip.t-video >> nth=0"); key(pg, "Shift+D"); check("clip off", J(pg, "return main()[0].disabled===true&&M.plan(p,0.3).length===0"))
    check("off clip dimmed", pg.locator(".clip.off").count() == 1); key(pg, "Shift+D"); check("clip on again", J(pg, "return !main()[0].disabled"))
    # mute / solo
    pg.click(".tl-lane.k-main .lnb[data-k=muted]"); check("track muted", J(pg, "return S.eng._gain(main()[0],0.3)===0"))
    pg.click(".tl-lane.k-main .lnb[data-k=muted]"); check("track sound back", J(pg, "return S.eng._gain(main()[0],0.3)>0"))
    # group + ripple
    J(pg, "S.multi=[main()[0].id,main()[1].id];S.sel=null;EdUI.renderTools()"); pg.click("#tools .tool:has-text('Group')"); check("grouped", J(pg, "return main()[0].groupId&&main()[0].groupId===main()[1].groupId"))
    pg.click(".clip.t-video >> nth=0"); key(pg, "Delete"); check("grouped clips delete together", J(pg, "return main().length===1"))
    pg.click("#btnUndo"); pg.wait_for_timeout(300); check("undo brings both back", J(pg, "return main().length===3"))
    pg.click(".clip.t-video >> nth=0"); pg.click("#tools .tool:has-text('Ungroup')")
    pg.click(".clip.t-video >> nth=2"); d = J(pg, "return M.duration(p)"); key(pg, "Shift+Delete"); check("ripple delete", J(pg, "return main().length===2&&M.duration(p)<" + str(d)))
    # cut / paste
    pg.click(".clip.t-video >> nth=0"); key(pg, "Control+x"); check("cut removes", J(pg, "return main().length===1&&!!S.clip")); key(pg, "Control+v"); check("paste restores", J(pg, "return main().length===2"))
    # replace
    pg.click(".clip.t-video >> nth=0"); J(pg, "const c=M.findClip(p,S.sel).c;window.__r={id:c.id,a:c.assetId};c.tf.s=0.7")
    with pg.expect_file_chooser() as fc: pg.click("#tools .tool:has-text('Replace')")
    fc.value.set_files("/tmp/media/b.webm"); pg.wait_for_function("()=>{const f=EdUI.M.findClip(EdUI.S.p,window.__r.id);return f&&f.c.assetId!==window.__r.a}", timeout=20000)
    check("replace keeps the edits", J(pg, "return M.findClip(p,window.__r.id).c.tf.s===0.7"))
    # J K L
    J(pg, "S.sel=null;EdUI.seekTo(0)"); key(pg, "l"); check("L plays", J(pg, "return S.eng.playing")); key(pg, "l"); pg.wait_for_timeout(400)
    check("L again is faster", pg.locator(".tl-rate").inner_text() == "2×"); key(pg, "k"); check("K stops", J(pg, "return !S.eng.playing") and pg.locator(".tl-rate").count() == 0)
    t0 = J(pg, "EdUI.seekTo(2);return 2"); key(pg, "j"); pg.wait_for_timeout(500); check("J goes backwards", J(pg, "return S.eng.t<1.8"), J(pg, "return S.eng.t")); key(pg, "k")
    # free playhead
    J(pg, "EdUI.seekTo(0)"); box = pg.locator(".tl-ruler").bounding_box(); pps = J(pg, "return S.pps"); sc = pg.locator("#tlScroll").bounding_box(); vw = J(pg, "return S.vw")
    pg.mouse.click(sc["x"] + vw / 2 + 2 * pps, box["y"] + 8); pg.wait_for_timeout(400)
    check("ruler click moves the playhead", J(pg, "return Math.abs(S.eng.t-2)<0.1&&S.headOff>50"), J(pg, "return [S.eng.t,S.headOff].join()"))
    # marquee
    J(pg, "S.headOff=0;S.sel=null;EdUI.seekTo(0);EdUI.renderTimeline()"); lane = pg.locator(".tl-lane.k-main").bounding_box()
    pg.mouse.move(sc["x"] + vw / 2 - 20, lane["y"] - 4); pg.mouse.down(); pg.mouse.move(sc["x"] + min(sc["width"] - 10, vw / 2 + 6 * pps), lane["y"] + 40, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    check("drag selects several", J(pg, "return !!S.multi&&S.multi.length===2"), J(pg, "return JSON.stringify(S.multi)"))
    pg.screenshot(path=(sys.argv[1] if len(sys.argv) > 1 else "/tmp") + "/tl_desk.png"); b.close()
    b, pg = run(p, {"width": 390, "height": 844}, True)
    pg.click("#btnMore"); pg.click("#btnTl"); pg.click(".mitem:has-text('Split all tracks here')"); pg.wait_for_timeout(300)
    check("phone: timeline menu works", pg.locator(".modal").count() == 0)
    pg.click(".clip.t-video >> nth=0"); check("phone: tools shown", pg.locator("#tools .tool:has-text('Ripple delete')").count() == 1)
    pg.screenshot(path=(sys.argv[1] if len(sys.argv) > 1 else "/tmp") + "/tl_phone.png"); b.close()
print("ERRORS:", errs[:8]); print("FAILED:", fails); sys.exit(1 if fails or errs else 0)
