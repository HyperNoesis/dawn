"""W6: the Editor's project opens in Mix as audio lanes at the same playhead, lane volume/mute are written back to the clips, Export lands within 1 LU
of the target, and audio.html redirects to Mix. Needs /tmp/media/a.webm and m.ogg and a server on :8765. Headless Chromium, not a phone."""
import sys, base64
from playwright.sync_api import sync_playwright
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append("ASSERT " + m)
def b64(f): return base64.b64encode(open(f, "rb").read()).decode()
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); pg = ctx.new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pid = pg.evaluate("""async ([v,m])=>{const mk=(d,t)=>{const bin=atob(d),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:t})};
      const M=EdModel, S=EdStore, p=M.newProject('Mix test','16:9'); const vb=mk(v,'video/webm'), mb=mk(m,'audio/ogg');
      await S.putMedia('av',vb,{name:'v'}); await S.putMedia('am',mb,{name:'m'});
      p.assets.av={id:'av',kind:'video',name:'v',dur:4,w:640,h:360}; p.assets.am={id:'am',kind:'audio',name:'m',dur:5};
      M.addClip(p,M.baseClip({type:'video',assetId:'av',start:0,dur:4}));
      M.addClip(p,M.baseClip({type:'audio',assetId:'am',start:0,dur:4,vol:0.6,duck:0.5}));
      await S.putProject(p); return p.id;}""", [b64("/tmp/media/a.webm"), b64("/tmp/media/m.ogg")])
    pg.goto("http://localhost:8765/editor-pro.html?project=" + pid + "&t=2.5"); pg.wait_for_selector("#studio:not([hidden])", timeout=20000)
    pg.wait_for_selector("#btnMix:not([hidden])", timeout=8000); pg.wait_for_timeout(1200)
    t = pg.evaluate("()=>EdUI.S.eng.t"); ok(abs(t - 2.5) < 0.05, "Editor opens at the playhead passed in (?t=2.5): %.2f" % t)
    pg.click("#btnMix"); pg.wait_for_url("**/mix.html?project=*", timeout=10000); pg.wait_for_function("()=>window.GenesisMix&&GenesisMix.lanes().length>=2", timeout=20000); pg.wait_for_selector(".lane >> nth=1")
    names = pg.evaluate("()=>GenesisMix.lanes().map(l=>l.name)"); ok(len(names) == 2, "Mix shows one lane per track with sound: " + str(names))
    ok("2:" not in pg.inner_text("#time") and pg.inner_text("#time").startswith("0:02"), "Mix starts at the same playhead: " + pg.inner_text("#time"))
    href = pg.get_attribute("#back", "href"); ok("project=" + pid in href and "t=2.50" in href, "Back to picture carries the project and playhead: " + href)
    # volume + mute are written to the clips
    pg.evaluate("()=>{const i=document.querySelectorAll('.lane input')[1];i.value=40;i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelectorAll('.lane [data-k=mute]')[0].click()}")
    pg.wait_for_timeout(1500)
    saved = pg.evaluate("""async()=>{const s=GenesisStore.createStore();const p=await s.loadProject(GenesisMix.project().id);return p.tracks.flatMap(t=>t.clips).map(c=>[c.type,c.vol,c.muted])}""")
    ok(any(c[0] == "audio" and abs(c[1] - 0.4) < 0.01 for c in saved) and any(c[0] == "video" and c[2] for c in saved), "lane volume and mute saved to the project clips " + str(saved))
    pg.evaluate("()=>document.querySelectorAll('.lane [data-k=mute]')[0].click()"); pg.wait_for_timeout(600)
    r = pg.evaluate("async()=>{const m=await GenesisMix.fit();return m.lufs}")
    ok(abs(r + 16) <= 1.0, "Export loudness within 1 LU of the -16 target: %.2f" % r)
    pg.click("#play"); pg.wait_for_timeout(800); pg.click("#play"); pg.wait_for_timeout(300)
    href2 = pg.get_attribute("#back", "href"); t2 = float(href2.split("&t=")[1]); ok(t2 > 3.0, "playhead moved while playing and the Back link follows it: %.2f" % t2)
    pg.click("#back"); pg.wait_for_selector("#studio:not([hidden])", timeout=20000); pg.wait_for_timeout(1500)
    t3 = pg.evaluate("()=>EdUI.S.eng.t"); ok(abs(t3 - t2) < 0.1, "back in the Editor at the Mix playhead: %.2f vs %.2f" % (t3, t2))
    pg.goto("http://localhost:8765/audio.html"); pg.wait_for_url("**/mix.html*", timeout=8000); ok(True, "audio.html redirects to Mix")
    b.close()
print("\n".join(errs) if errs else "ALL PASS"); sys.exit(1 if errs else 0)
