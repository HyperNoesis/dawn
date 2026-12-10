"""W4 Studio side: the clean camera copy + scene recipe are kept with a take. A REAL recording is not made here (no camera): the take is seeded
and the same event Studio fires after saving ('vs:recording-saved') is dispatched with a card that went through VS.EnhanceUI.attach, which is
exactly how Studio hands over the untouched camera footage. Run with a server on :8765 and /tmp/media/a.webm."""
import json, sys, base64
from playwright.sync_api import sync_playwright
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append("ASSERT " + m)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.on("console", lambda m: (errs.append("CONSOLE " + m.text) if m.type == "error" and "404" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None))
    ctx.add_init_script("try{localStorage.setItem('vs_guest','1')}catch(e){}")
    pg.goto("http://localhost:8765/studio.html?guest=1"); pg.wait_for_function("()=>window.GenesisCleanTake && VS.EnhanceUI && VS.EnhanceUI.__cleanHook", timeout=15000)
    ok(True, "Studio loaded the clean-take hook")
    tog = pg.evaluate("()=>({on:document.getElementById('keepRawToggle').checked, label:document.querySelector('label[for=keepRawToggle]').innerText.trim()})")
    ok("clean camera" in tog["label"].lower(), "toggle label says clean camera copy: " + tog["label"])
    pg.evaluate("()=>{localStorage.setItem('genesis.keepClean','0');}")
    data = base64.b64encode(open("/tmp/media/a.webm", "rb").read()).decode()
    out = pg.evaluate("""async (d)=>{const bin=atob(d),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const blob=new Blob([u],{type:'video/webm'});
      const id=await VS.storage.saveRecording(blob,{title:'Take 1',createdAt:'now',environment:'newsroom',aspect:'9:16'});
      const card=document.createElement('div'); VS.EnhanceUI.attach(card, async()=>({blob, envId:'newsroom', fps:30}), async()=>{});
      window.dispatchEvent(new CustomEvent('vs:recording-saved',{detail:{id,blob,item:card}}));
      await new Promise(r=>setTimeout(r,1500));
      const all=await VS.storage.listRecordings(), take=await VS.storage.getRecording(id);
      const cleanId=take.meta.cleanId, clean=cleanId?await VS.storage.getRecording(cleanId):null;
      return {id, meta:take.meta, clean:clean&&clean.meta, n:all.length};}""", data)
    m = out["meta"]
    ok(bool(m.get("cleanId")) and m.get("scene", {}).get("environmentId") == "newsroom" and m["scene"]["aspect"] == "9:16", "take gets cleanId + scene recipe " + json.dumps(m)[:200])
    ok(out["clean"] and out["clean"].get("cleanOf") == out["id"] and out["clean"].get("role") == "clean", "clean copy is linked back to the take (cleanOf)")
    # a take saved with NO clean footage (toggle off => no Enhance card) is left alone
    out2 = pg.evaluate("""async ()=>{const blob=new Blob([new Uint8Array(1000)],{type:'video/webm'});
      const id=await VS.storage.saveRecording(blob,{title:'Take 2',createdAt:'now',environment:'newsroom',aspect:'9:16'});
      window.dispatchEvent(new CustomEvent('vs:recording-saved',{detail:{id,blob,item:document.createElement('div')}}));
      await new Promise(r=>setTimeout(r,600)); const t=await VS.storage.getRecording(id); return t.meta;}""")
    ok("cleanId" not in out2 and "scene" not in out2, "no clean footage kept => take unchanged")
    b.close()
print("\n".join(errs) if errs else "ALL PASS")
sys.exit(1 if errs else 0)
