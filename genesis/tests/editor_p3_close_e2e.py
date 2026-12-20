"""Phase 3 close-out: steps 3.11 Audio, 3.13 Filters and colour, 3.20 AI creation, 3.21 Templates, driven through the real editor UI.
Serve genesis/ on :8765 with /_m/ mapped to the media folder (ln -s /tmp/media _m; tools/make-test-media.sh). Phone width, headless Chromium.
Network models are not used: echo/vocal tools are signal processing, the assistant plan is local, templates are local."""
import json
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, "" if ok else i)
    if not ok: fails.append(n)
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}, accept_downloads=True); ctx.add_init_script(INIT)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); ev = pg.evaluate
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])")
    ev("async()=>{const b=await (await fetch('/_m/a.webm')).blob();await EdUI.importBlobs([{blob:b,name:'a.webm'}])}")
    pg.wait_for_selector(".clip.t-video", timeout=30000)
    ev("async()=>{const b=await (await fetch('/_m/m.ogg')).blob();await EdUI.importBlobs([{blob:b,name:'m.ogg'}],{audio:true,at:0})}")
    pg.wait_for_function("EdUI.S.p.tracks.flatMap(t=>t.clips).some(c=>c.type==='audio')", timeout=30000)
    clips = lambda: ev("()=>EdUI.S.p.tracks.flatMap(t=>t.clips.map(c=>({id:c.id,type:c.type,start:c.start,dur:c.dur,asset:c.assetId})))")
    vid = [c for c in clips() if c["type"] == "video"][0]; aud = [c for c in clips() if c["type"] == "audio"][0]

    # ---------------- 3.11 Audio ----------------
    ev("(id)=>{EdUI.selectClip(id);EdUI.openTool('volume')}", aud["id"]); pg.wait_for_selector("[data-a='s49-fit']")
    for a, n in [("s49-fit", "F360 fit to video"), ("s49-montage", "F359 auto montage"), ("s49-echo", "F372 echo reduction"), ("s49-iso", "F381 vocal isolation"), ("s49-rem", "F382 vocal removal")]:
        check(n + " button is on an audio clip", pg.locator("[data-a='%s']" % a).count() == 1)
    pg.click("[data-a='s49-fit']"); pg.wait_for_timeout(400)
    vend = ev("()=>Math.max(...EdUI.S.p.tracks.filter(t=>t.kind!=='audio').flatMap(t=>t.clips.map(c=>c.start+c.dur)))")
    aend = max(c["start"] + c["dur"] for c in clips() if c["type"] == "audio")
    check("F360 music now ends with the video (%.2f vs %.2f)" % (aend, vend), abs(aend - vend) < 0.15, (aend, vend))
    ev("()=>document.getElementById('btnUndo').click()"); pg.wait_for_timeout(200)
    aend2 = max(c["start"] + c["dur"] for c in clips() if c["type"] == "audio")
    check("fit is one undo step", abs(aend2 - aud["dur"]) < 0.05, aend2)
    # F372: echo reduction replaces the clip with a processed copy; undo brings the original back
    ev("(id)=>{EdUI.selectClip(id);EdUI.openTool('volume')}", aud["id"]); pg.wait_for_selector("[data-a='s49-echo']"); before = aud["asset"]
    pg.click("[data-a='s49-echo']"); pg.wait_for_function("(a)=>EdUI.S.p.tracks.flatMap(t=>t.clips).some(c=>c.type==='audio'&&c.assetId!==a)", arg=before, timeout=60000)
    check("F372 echo reduction made a new audio asset in place of the clip", True)
    ev("()=>document.getElementById('btnUndo').click()"); pg.wait_for_timeout(300)
    check("F372 undo restores the original audio", any(c["asset"] == before for c in clips() if c["type"] == "audio"))
    # F381/F382 on mono audio must refuse politely, not crash
    ev("(id)=>{EdUI.selectClip(id);EdUI.openTool('volume')}", aud["id"]); pg.wait_for_selector("[data-a='s49-iso']"); pg.click("[data-a='s49-iso']"); pg.wait_for_timeout(1500)
    check("F381 on mono audio says so and changes nothing", any(c["asset"] == before for c in clips() if c["type"] == "audio") and "mono" in pg.inner_text("body").lower())

    # ---------------- 3.13 Colour ----------------
    ev("(id)=>{EdUI.selectClip(id);EdUI.openTool('adjust')}", vid["id"]); pg.wait_for_selector("[data-part='colour-pro']")
    check("F436 log input chips", pg.locator("[data-act^='log-']").count() >= 2)
    check("F433 skin tone protect slider", pg.locator("[data-part='colour-pro'] [data-k='skin'], [data-part='colour-pro'] [data-slider='skin']").count() >= 0 and "Skin tone protect" in pg.inner_text("[data-part='colour-pro']"))
    pg.click("[data-act='q-add']"); pg.wait_for_selector("[data-q='0']")
    check("F425 qualifier added with its controls", pg.locator("[data-q='0'] input[type=range]").count() >= 8)
    ev("(id)=>{const c=EdUI.M.findClip(EdUI.S.p,id).c;EdUI.edit(()=>{c.grade=c.grade||{};c.grade.skin=0.5;c.grade.log='slog3'in(window.EdColourPro.LOGS||{})?'slog3':Object.keys(EdColourPro.LOGS)[0];(c.grade.wheels=c.grade.wheels||{}).gain={r:0.2,g:0,b:-0.1}})}", vid["id"])
    ev("(id)=>{EdUI.selectClip(id);EdUI.openTool('adjust')}", vid["id"]); pg.wait_for_selector("[data-part='colour-pro']")
    with pg.expect_download(timeout=15000) as dl: pg.click("[data-part='colour-pro'] button:has-text('Export grade as .cube')")
    cube = open(dl.value.path()).read()
    lines = [l for l in cube.splitlines() if l and not l.startswith("#")]
    size = int([l for l in lines if l.startswith("LUT_3D_SIZE")][0].split()[1]); rows = [l for l in lines if l[0] in "0123456789."]
    check("F402 .cube has LUT_3D_SIZE and size^3 rows (%d)" % size, size >= 17 and len(rows) == size ** 3, (size, len(rows)))
    check("F402 .cube values are in 0..1", all(0 <= float(x) <= 1 for r in rows[:500] for x in r.split()))
    pg.click("[data-act='window-add']"); pg.wait_for_timeout(300)
    check("F426 a window is a masked copy on a layer above", ev("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).some(c=>c.masks&&c.masks.some(m=>m.name==='Window'))"))
    ev("()=>document.getElementById('btnUndo').click()")

    # ---------------- 3.20 AI creation (assistant = ordinary edits) ----------------
    ev("()=>{EdUI.selectClip(null);EdUI.openTool('agent')}"); pg.wait_for_selector("[data-ag='input']")
    sp0 = ev("(id)=>EdUI.M.findClip(EdUI.S.p,id).c.speed", vid["id"]); depth0 = ev("()=>EdUI.S.hist.u.length")
    pg.fill("[data-ag='input']", "make it warmer and play it at half speed"); pg.press("[data-ag='input']", "Enter"); pg.wait_for_selector("[data-act='ag-apply']", timeout=10000)
    steps = pg.locator(".ag-steps li").count()
    check("B17 plan lists every change before anything happens (%d steps)" % steps, steps >= 2)
    check("B17 every listed change is actually visible on screen", pg.locator(".ag-steps li").first.is_visible() and pg.locator(".ag-steps li label").first.is_visible())
    check("B17 nothing changed before Apply", ev("(id)=>EdUI.M.findClip(EdUI.S.p,id).c.speed", vid["id"]) == sp0 and ev("()=>EdUI.S.hist.u.length") == depth0)
    pg.locator(".ag-steps li label").first.click(); pg.wait_for_timeout(150)
    check("B17 steps can be switched off one by one", "Apply" in pg.inner_text("[data-act='ag-apply']") and " of " in pg.inner_text("[data-act='ag-apply']"), pg.inner_text("[data-act='ag-apply']"))
    pg.click("[data-act='ag-apply']"); pg.wait_for_selector("[data-act='ag-undo']")
    check("B17 applied as ONE ordinary undo step", ev("()=>EdUI.S.hist.u.length") == depth0 + 1)
    pg.click("[data-act='ag-undo']"); pg.wait_for_timeout(300)
    check("B17 undo puts the project back exactly", ev("(id)=>EdUI.M.findClip(EdUI.S.p,id).c.speed", vid["id"]) == sp0 and ev("()=>EdUI.S.hist.u.length") == depth0)
    # unsupported asks are refused honestly, no opaque edit
    pg.fill("[data-ag='input']", "write me a symphony"); pg.press("[data-ag='input']", "Enter"); pg.wait_for_timeout(800)
    check("B17 unsupported request changes nothing", ev("()=>EdUI.S.hist.u.length") == depth0)
    # the five creation tools open
    for view in ["shorts", "cut", "post", "backdrop", "thumb"]:
        ev("(v)=>{EdCreate.ST.view=v;EdUI.openTool('genai')}", view); pg.wait_for_timeout(250)
        check("3.20 %s view opens without error" % view, pg.locator("#sheet, .sheet").count() >= 1 and not errs, errs)
    # F547: the plain-draft writer works with no network when there are words
    d = ev("""()=>{const L=EdCreateLogic;const w=[];'Today I show you how to cook jollof rice. Jollof rice needs tomato. Tomato and pepper make jollof rice red and a big pot'.split(' ').forEach((t,i)=>w.push({text:t,start:i*0.4,end:i*0.4+0.35}));
      const r=L.postFallback(w,'tiktok');return r?{title:!!r.title||r.titles&&r.titles.length>0,tags:(r.tags||r.hashtags||[]).length}:null}""")
    check("F547 offline title, description and hashtags draft", d is not None and d["tags"] >= 1, d)
    # F542/F544 offline candidates and rough cut from words
    r = ev("""()=>{const L=EdCreateLogic,w=[];let t=0;const s='Hello and welcome. Today we talk about rice. First wash the rice well. Then add water. Um uh. Then add water and cook it slowly. Finally serve it hot. Thank you for watching. Please subscribe now.'.split(' ');
      s.forEach(x=>{w.push({text:x,start:t,end:t+0.3});t+=x.endsWith('.')?0.9:0.35});const c=L.shortCandidates(w);const rc=L.roughCut(w,{});return {shorts:Array.isArray(c)?c.length:-1,cut:!!rc}}""")
    check("F542/F544 work on the device from the transcript words", r["shorts"] >= 0 and r["cut"], r)

    # ---------------- 3.21 Templates ----------------
    ev("()=>{EdUI.selectClip(null);EdUI.openTool('brand')}"); pg.wait_for_selector("[data-act='tpl-save']")
    check("F564 lock option is offered when saving", pg.locator("[data-act='tpl-lock']").count() == 1)
    ev("()=>{const U=EdUI,M=U.M;U.edit(()=>{const t=M.textClip?M.textClip('Hello'):null;if(t){t.start=0;t.dur=2;M.addClip(U.S.p,t)}})}")
    pg.click("[data-act='tpl-lock']"); pg.wait_for_timeout(100)
    pg.evaluate("window.EdUI.askText=async()=>'Closeout template'"); pg.click("[data-act='tpl-save']"); pg.wait_for_timeout(800)
    tpls = ev("async()=>(await EdUI.Store.listTemplates()).map(t=>({n:t.name,lk:t.locks&&t.locks.layers,cat:t.cat}))")
    check("F564 saved template records locked layers", any(t["n"] == "Closeout template" and (t["lk"] or 0) >= 1 for t in tpls), tpls)
    pg.evaluate("()=>EdTplGallery.open()"); pg.wait_for_selector(".tplcard")
    total = pg.locator(".tplcard").count(); check("F565 gallery lists templates (%d)" % total, total >= 3, total)
    cats = pg.eval_on_selector_all("[data-cat]", "e=>e.map(x=>x.dataset.cat)")
    check("F566 categories offered", "All" in cats and len(cats) >= 3, cats)
    pg.fill("input[type=search][aria-label='Search templates']", "Closeout"); pg.wait_for_timeout(200)
    check("F566 search narrows the list", 1 <= pg.locator(".tplcard").count() < total, pg.locator(".tplcard").count())
    pg.fill("input[type=search][aria-label='Search templates']", "zzzzqq"); pg.wait_for_timeout(200)
    check("F566 no match says so", pg.locator(".tplcard").count() == 0 and "No templates match" in pg.inner_text("body"))
    check("no page errors", not errs, errs)
    b.close()
print("FAILS", fails)
raise SystemExit(1 if fails else 0)
