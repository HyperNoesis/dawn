"""Chroma key + Cutout (with a stand-in matte provider) in the real compositor."""
import sys
from playwright.sync_api import sync_playwright
errs = []; fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
CL = "EdUI.S.p.tracks.find(t=>t.kind==='main').clips[0]"
def px(pg, fx, fy):
    return pg.evaluate("([fx,fy])=>{const c=document.getElementById('cv'),x=c.getContext('2d'),d=x.getImageData(Math.round(fx*c.width),Math.round(fy*c.height),1,1).data;return [d[0],d[1],d[2]]}", [fx, fy])
def dist(a, b): return sum(abs(x - y) for x, y in zip(a, b)) / 3
def load(pg, f):
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files([f]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(1500)
    pg.evaluate("()=>{const S=EdUI.S;S.sel=%s.id;EdUI.renderTools()}" % CL)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "404" not in m.text else None)
    # ---------- chroma key on a green-screen clip
    load(pg, "/tmp/media/g.webm"); pg.evaluate("()=>{EdUI.S.eng.renderAt(0.5)}"); pg.wait_for_timeout(700)
    off = px(pg, 0.15, 0.5); check("green screen visible without key", off[1] > off[0] + 40 and off[1] > off[2] + 40, off)
    box_off = px(pg, 0.5, 0.5); check("red box visible", box_off[0] > 150 and box_off[1] < 90, box_off)
    pg.evaluate("()=>EdUI.openTool('key')"); pg.wait_for_selector("text=Chroma key"); pg.click(".chip:has-text('Key off')"); pg.wait_for_selector("text=Tolerance"); pg.wait_for_timeout(800)
    on = px(pg, 0.15, 0.5); check("key removes the green", dist(on, off) > 20 and not (on[1] > on[0] + 40 and on[1] > on[2] + 40), [off, on])
    box_on = px(pg, 0.5, 0.5); check("key keeps the red box", box_on[0] > 150 and box_on[1] < 90, box_on)
    pg.screenshot(path="/tmp/s_key.png")
    check("badge/undo: key stored on clip", pg.evaluate("()=>%s.ck.on===true" % CL))
    # ---------- cutout with a stand-in provider
    load(pg, "/tmp/media/a.webm"); pg.evaluate("()=>{EdUI.S.eng.renderAt(1.0)}"); pg.wait_for_timeout(700)
    L0, R0 = px(pg, 0.15, 0.5), px(pg, 0.85, 0.5)
    n = pg.evaluate("""async()=>{
      const prov={initialize(){},async segment(v){await new Promise(r=>v.requestVideoFrameCallback?v.requestVideoFrameCallback(r):setTimeout(r,33));
        const c=document.createElement('canvas');c.width=64;c.height=36;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,32,36);return {segmentationMask:c}}};
      const c=%s,a=EdUI.S.eng.assets[c.assetId];
      const rec=await EdCutout.run({assetId:c.assetId,url:a.url,from:0,to:2,provider:prov});
      EdUI.edit(()=>{c.cutout={on:true}});return rec.frames.length}""" % CL)
    check("matte recorded in real time", n >= 12, n)
    pg.evaluate("()=>{EdUI.S.eng.renderAt(1.0)}"); pg.wait_for_timeout(900)
    L1, R1 = px(pg, 0.15, 0.5), px(pg, 0.85, 0.5)
    check("cutout keeps the opaque half", dist(L0, L1) < 12, [L0, L1]); check("cutout removes the transparent half", dist(R0, R1) > 20, [R0, R1])
    keys = pg.evaluate("""()=>new Promise((res)=>{const r=indexedDB.open('genesis-editor-pro');r.onsuccess=()=>{const q=r.result.transaction('cache').objectStore('cache').getAllKeys();q.onsuccess=()=>res(q.result)}})""")
    check("matte cached in IndexedDB", any(k.startswith("mt:") for k in keys), keys)
    pg.evaluate("()=>{const id=%s.assetId;EdCutout.drop(id)}" % CL); pg.evaluate("()=>EdUI.renderSheet()")
    pg.evaluate("()=>EdUI.openTool('key')"); pg.wait_for_selector("button:has-text('Remove background')"); check("panel offers Remove background", pg.query_selector("button:has-text('Remove background')") is not None)
    # a failing provider reports the error and changes nothing
    msg = pg.evaluate("""async()=>{try{await EdCutout.run({assetId:'x',url:EdUI.S.eng.assets[%s.assetId].url,from:0,to:1,provider:{initialize(){},async segment(){throw new Error('boom')}}});return 'no error'}catch(e){return e.message}}""" % CL)
    check("provider errors are surfaced", msg == "boom", msg)
    b.close()
check("zero console errors", not errs, errs)
sys.exit(1 if fails else 0)
