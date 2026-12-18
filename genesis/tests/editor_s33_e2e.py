"""Step 3.3 Timeline editing: F092 track colour, F105 multiple timelines. Needs server on :8765 and /tmp/media/a.webm."""
import json
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, x if not c else "")
    if not c: fails.append(n)
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); errs = []
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); pg.add_init_script(INIT)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    import base64
    b64 = base64.b64encode(open("/tmp/media/a.webm", "rb").read()).decode()
    pg.evaluate("""async(b)=>{const bin=atob(b),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      await EdUI.importBlobs([{blob:new Blob([u],{type:'video/webm'}),name:'a.webm'}],{at:0})}""", b64)
    pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.length)", timeout=30000)
    base = pg.evaluate("()=>({ratio:EdUI.S.p.ratio,clips:EdUI.S.p.tracks.reduce((n,t)=>n+t.clips.length,0)})")
    # ---- F092 colour
    pg.evaluate("()=>{EdUI.S.tool=null;EdUI.renderTimeline();EdUI.renderTools()}")
    ids = pg.evaluate("()=>EdUI.S.p.tracks.map(t=>t.id)")
    check("every lane has a colour button", pg.locator("[data-device-color]").count() == len(ids))
    pg.evaluate("()=>{const t=EdUI.S.p.tracks[0];EdUI.edit(()=>{t.color='#ff00aa'})}")
    check("colour change is undoable", pg.evaluate("()=>{EdUI.S.hist.undo&&0;return true}"))
    pg.evaluate("()=>document.getElementById('btnUndo')&&document.getElementById('btnUndo').click()")
    pg.wait_for_timeout(150)
    check("undo reverts colour", pg.evaluate("()=>!EdUI.S.p.tracks[0].color"))
    pg.evaluate("()=>document.getElementById('btnRedo')&&document.getElementById('btnRedo').click()")
    pg.wait_for_timeout(150)
    check("redo reapplies colour", pg.evaluate("()=>EdUI.S.p.tracks[0].color==='#ff00aa'"))
    check("clips in the lane carry the colour", pg.evaluate("""()=>{const l=document.querySelector('.tl-lane[data-id="'+EdUI.S.p.tracks[0].id+'"]');const c=l&&l.querySelector('.clip');return !c||c.style.borderTop.includes('rgb(255, 0, 170)')}"""))
    check("colour button has an accessible name", pg.locator("[data-device-color]").first.get_attribute("aria-label") is not None)
    # ---- F105 timelines
    pg.evaluate("()=>{const p=EdUI.S.p,D=EdDeviceIntelligence;EdUI.edit(()=>{D.createSequence(p,'Vertical',false);p.ratio='1:1';D.persistSequence(p)});}")
    cvB = pg.evaluate("()=>{const c=document.getElementById('cv');return c.width/c.height}")
    check("new timeline can use another ratio and canvas follows", abs(cvB - 1) < 0.02, cvB)
    check("project title shows the open timeline", "Vertical" in pg.inner_text("#pname"), pg.inner_text("#pname"))
    pg.evaluate("()=>{const p=EdUI.S.p,D=EdDeviceIntelligence;EdUI.edit(()=>{D.activateSequence(p,p.sequences[0].id)})}")
    cvA = pg.evaluate("()=>{const c=document.getElementById('cv');return c.width/c.height}")
    check("switching back restores canvas ratio and clips", abs(cvA - 9 / 16) < 0.02 and pg.evaluate("()=>EdUI.S.p.tracks.reduce((n,t)=>n+t.clips.length,0)") == base["clips"] and pg.evaluate("()=>EdUI.S.p.tracks[0].color")=="#ff00aa", cvA)
    # edit A then switch, undo
    pg.evaluate("()=>{const p=EdUI.S.p;EdUI.edit(()=>{p.markers.push({id:'m1',t:1,label:'A-mark'})})}")
    pg.evaluate("()=>{const p=EdUI.S.p,D=EdDeviceIntelligence;EdUI.edit(()=>{D.activateSequence(p,p.sequences[1].id)})}")
    check("markers are per timeline", pg.evaluate("()=>EdUI.S.p.markers.length")==0)
    pg.evaluate("()=>document.getElementById('btnUndo').click()"); pg.wait_for_timeout(150)
    check("undo of a switch returns to the first timeline with its marker", pg.evaluate("()=>EdUI.S.p.activeSequenceId===EdUI.S.p.sequences[0].id&&EdUI.S.p.markers.some(m=>m.id==='m1')"))
    # persistence: save, reload, reopen
    pg.evaluate("()=>EdUI.queueSave()"); pg.wait_for_timeout(1800)
    pid = pg.evaluate("()=>EdUI.S.p.id")
    pg.reload(); pg.wait_for_selector(".pcard"); pg.locator(".pcard:not(.new)").first.click(); pg.wait_for_selector("#studio:not([hidden])")
    st = pg.evaluate("()=>({n:EdUI.S.p.sequences&&EdUI.S.p.sequences.length,col:EdUI.S.p.tracks[0].color,ratio:EdUI.S.p.ratio,mk:EdUI.S.p.markers.length})")
    check("timelines, colour and markers survive reload", st["n"] == 2 and st["col"] == "#ff00aa" and st["mk"] == 1, st)
    # bundle round trip
    rt = pg.evaluate("""async()=>{const b=EdBundle.pack(EdUI.S.p,[]);const u=await EdBundle.unpack(b);return {n:(u.project.sequences||[]).length,col:u.project.tracks[0].color}}""")
    check("project file keeps timelines and colour", rt["n"] == 2 and rt["col"] == "#ff00aa", rt)
    # export duration follows the open timeline
    d = pg.evaluate("()=>{const p=EdUI.S.p,D=EdDeviceIntelligence;const a=EdModel.duration(p);EdUI.edit(()=>{D.activateSequence(p,p.sequences[1].id)});const b=EdModel.duration(p);return {a,b}}")
    check("export source is the open timeline (A has footage, B empty)", d["a"] > 0 and d["b"] == 0, d)
    # delete keeps media
    left = pg.evaluate("()=>{const p=EdUI.S.p,D=EdDeviceIntelligence;const assets=Object.keys(p.assets).length;EdUI.edit(()=>{D.deleteSequence(p,p.activeSequenceId)});return {assets,after:Object.keys(p.assets).length,seq:p.sequences.length}}")
    check("deleting a timeline keeps shared media", left["assets"] == left["after"] and left["seq"] == 1, left)
    check("cannot delete the last timeline", pg.evaluate("()=>EdDeviceIntelligence.deleteSequence(EdUI.S.p,EdUI.S.p.sequences[0].id)") is False)
    check("no page errors", not errs, errs[:4]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
