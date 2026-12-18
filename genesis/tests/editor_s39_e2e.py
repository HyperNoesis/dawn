"""Step 3.9: fill inside text, vertical text, text tracking, 540 templates. Needs server on :8765 and /tmp/media/a.webm."""
import base64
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
    b64 = base64.b64encode(open("/tmp/media/a.webm", "rb").read()).decode()
    imp = """async(b)=>{const bin=atob(b),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      await EdUI.importBlobs([{blob:new Blob([u],{type:'video/webm'}),name:'a.webm'}],{at:0});}"""
    pg.evaluate(imp, b64); pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.length)", timeout=30000)
    pg.evaluate("()=>EdUI.edit(()=>{EdUI.S.p.bg={type:'color',color:'#000000'}})")
    # a second copy of the video on its own overlay track, to use as the fill source
    pg.evaluate("""()=>{const M=EdModel,S=EdUI.S;const src=S.p.tracks[0].clips[0];EdUI.edit(()=>{const k=M.clone(src);k.id=M.uid('c');k.start=0;S.p.tracks.push({id:M.uid('t'),kind:'video',clips:[k],locked:false,hidden:false,muted:false});});}""")
    pg.evaluate("""()=>{const M=EdModel,S=EdUI.S;EdUI.edit(()=>{const c=M.textClip(0.2,'HHHH',{size:90,color:'#ffffff',bold:true});c.dur=3;c.aIn='none';M.addClip(S.p,c);S.sel=c.id;});}""")
    pg.wait_for_timeout(500)
    T = "EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='text')"
    def render(t=1.0):
        pg.evaluate("(t)=>EdUI.S.eng.renderAt(t)", t); pg.wait_for_timeout(700)
    box = lambda: pg.evaluate("()=>{const b=EdUI.S.eng.boxes[%s.id];return b&&{cx:b.cx,cy:b.cy,w:b.w,h:b.h}}" % T)
    render(); flat = box(); check("text draws and has a box", flat and flat["w"] > flat["h"], flat)
    check("clip action 'Fill, vertical & track' is offered for text", "Fill, vertical & track" in pg.inner_text("#tools"))
    # vertical
    pg.evaluate("()=>EdUI.edit(()=>{%s.text.vert='stack'})" % T); render(); v = box()
    check("stacked vertical text is taller than wide", v and v["h"] > v["w"], v)
    pg.evaluate("()=>EdUI.edit(()=>{%s.text.str='AB\\nCD'})" % T); render(); v2 = box(); check("two lines become two columns (wider than one)", v2["w"] > v["w"] * 1.5, [v, v2])
    pg.evaluate("()=>EdUI.edit(()=>{%s.text.vert='turn'})" % T); render(); tn = box(); check("turned text keeps a box", tn is not None)
    pg.evaluate("()=>EdUI.edit(()=>{delete %s.text.vert;%s.text.str='HHHH'})" % (T, T)); render()
    # fill
    pg.evaluate("()=>{EdUI.S.tool='text39';EdUI.renderSheet()}"); pg.wait_for_timeout(300)
    txt = pg.evaluate("()=>document.getElementById('sheetBody').textContent")
    check("panel shows fill, vertical, follow", all(s in txt for s in ["inside the letters", "Vertical text", "Follow a subject"]), txt[:150])
    n = pg.evaluate("()=>document.querySelectorAll('[data-fill]').length"); check("fill panel lists the overlapping video clips", n >= 1, n)
    pg.evaluate("()=>EdUI.edit(()=>{%s.text.size=140})" % T)
    fid = pg.evaluate("()=>EdUI.S.p.tracks[1].clips[0].id"); pg.click("[data-fill='%s']" % fid); pg.wait_for_timeout(300); render()
    stats = pg.evaluate("""()=>{const e=EdUI.S.eng,d=e.x.getImageData(0,0,e.w,e.h).data;let ink=0,white=0,coloured=0;for(let i=0;i<d.length;i+=4){const s=d[i]+d[i+1]+d[i+2];if(s>45)ink++;if(d[i]>248&&d[i+1]>248&&d[i+2]>248)white++;if(Math.abs(d[i]-d[i+1])>12||Math.abs(d[i+1]-d[i+2])>12)coloured++}return {ink,white,coloured,total:d.length/4}}""")
    check("fill: only the letters show the video (a small share of the picture)", 50 < stats["ink"] < stats["total"] * 0.5, stats)
    check("fill: letters carry video colour, not plain white", stats["white"] < stats["ink"] * 0.2, stats)
    check("fill source clip is hidden and muted", pg.evaluate("()=>{const k=EdUI.S.p.tracks[1].clips[0];return !!k.fillHidden&&k.muted}"))
    pg.evaluate("()=>EdUI.kit.undo()"); render()
    check("undo of the fill brings the plain text back", pg.evaluate("()=>!%s.text.fill" % T))
    pg.evaluate("()=>EdUI.kit.redo()"); render()
    # tracking: stored track moves the text; real tracker runs
    b0 = box(); pg.evaluate("()=>EdUI.edit(()=>{%s.ttrack={target:null,pts:[{t:0,dx:0.2,dy:0.1,s:1}]}})" % T); render(); b1 = box()
    check("tracking offset moves the text box", abs((b1["cx"] - b0["cx"]) - 0.2 * pg.evaluate("()=>EdUI.S.eng.w")) < 3 and b1["cy"] > b0["cy"], [b0, b1])
    pg.evaluate("()=>EdUI.edit(()=>{delete %s.ttrack})" % T)
    r = pg.evaluate("async()=>{const c=%s;const r=await EdText39Engine.trackText(c,EdUI.S.p.tracks[0].clips[0].id);return {n:r.pts.length,t0:r.pts[0].t}}" % T)
    check("text tracker returns a track over the overlap", r["n"] > 3, r)
    # template pack
    pg.evaluate("()=>{EdUI.S.sel=null;EdUI.S.tool='text';EdUI.renderSheet()}"); pg.wait_for_timeout(300)
    pg.click("[data-act=tpl500]"); pg.wait_for_selector("[data-box=tpl500] .tile"); 
    check("template browser opens with its first page", pg.evaluate("()=>document.querySelectorAll('[data-box=tpl500] .tile').length") == 48)
    check("title shows 500+", pg.evaluate("()=>parseInt(document.getElementById('sheetTitle').textContent.replace(/\\D/g,''))") >= 500)
    pg.click("[data-cat=Neon]"); pg.wait_for_timeout(200); neon = pg.evaluate("()=>document.querySelectorAll('[data-box=tpl500] .tile').length"); check("category filter works", 0 < neon <= 48, neon)
    pg.fill("input.srch", "Orbitron"); pg.wait_for_timeout(300); so = pg.evaluate("()=>document.querySelectorAll('[data-box=tpl500] .tile').length"); check("search narrows the list", 0 < so < 48, so)
    before = pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='text').length")
    pg.click("[data-box=tpl500] .tile"); pg.wait_for_timeout(300)
    after = pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='text').length"); check("tapping a template adds a styled text clip", after == before + 1)
    check("added clip uses a bundled font", pg.evaluate("()=>/GF /.test(EdUI.selClip().c.text.font)"))
    pg.evaluate("()=>EdUI.kit.undo()"); check("undo removes it", pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='text').length") == before)
    # round trip
    pg.evaluate("()=>EdUI.edit(()=>{const c=%s;c.text.vert='stack';c.ttrack={target:'x',pts:[{t:0,dx:0.1,dy:0,s:1}]}})" % T)
    rt = pg.evaluate("async()=>{const u=await EdBundle.unpack(EdBundle.pack(EdUI.S.p,[]));const c=u.project.tracks.flatMap(t=>t.clips).find(c=>c.type==='text');const k=u.project.tracks.flatMap(t=>t.clips).find(c=>c.fillHidden);return [c.text.vert,!!c.text.fill,c.ttrack.pts.length,!!k]}")
    check("project file keeps vertical, fill, tracking", rt == ["stack", True, 1, True], rt)
    check("no page errors", not errs, errs[:4]); br.close()
print("failed:", fails); raise SystemExit(1 if fails else 0)
