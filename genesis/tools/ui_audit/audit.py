import json, glob, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = '/tmp/ui_audit'; os.makedirs(OUT, exist_ok=True)
# usage: serve the genesis folder on :8765 (python3 -m http.server 8765), then python3 tools/ui_audit/audit.py
from playwright.sync_api import sync_playwright
pages = sorted(os.path.basename(f) for f in glob.glob(ROOT + "/*.html"))
skip = {"landing-new.html"}
JS = """()=>{
 const vw=innerWidth, over=document.documentElement.scrollWidth>vw+1;
 const els=[...document.querySelectorAll('a,button,input,select,textarea,[role=button],[role=tab]')].filter(e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&e.type!=='hidden'&&!e.closest('[hidden]')});
 const small=els.filter(e=>{const r=e.getBoundingClientRect();return Math.min(r.width,r.height)<40}).length;
 const visible=els.length;
 const h1=(document.querySelector('h1')||{}).textContent||'';
 const emptyBtns=els.filter(e=>!(e.textContent||'').trim()&&!e.getAttribute('aria-label')&&!e.title&&e.tagName!=='INPUT').length;
 const tabbar=!!document.querySelector('.bottom-tabbar'), side=!!document.querySelector('.sidebar');
 return {over,small,visible,h1:h1.trim().slice(0,50),emptyBtns,tabbar,side,title:document.title}}"""
out = {}
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"])
    for name, vp, mob in (("phone",{"width":390,"height":844},True),("desktop",{"width":1280,"height":800},False)):
        ctx = b.new_context(viewport=vp, has_touch=mob, is_mobile=mob, device_scale_factor=1)
        ctx.add_init_script("try{localStorage.setItem('vs_guest','1')}catch(e){}")
        ctx.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
        # block external network so offline-ish loads don't hang
        ctx.route(lambda u: not u.startswith("http://localhost"), lambda r: r.abort())
        for pgname in pages:
            if pgname in skip: continue
            pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)[:120]))
            pg.on("console", lambda m: errs.append("CONSOLE " + m.text[:120]) if m.type == "error" and "ERR_FAILED" not in m.text and "404" not in m.text and "Failed to load resource" not in m.text else None)
            t=0
            try:
                pg.goto("http://localhost:8765/" + pgname, wait_until="load", timeout=20000)
                pg.wait_for_timeout(1500)
                m = pg.evaluate(JS); m["final"] = pg.url.split("/")[-1].split("?")[0]
                pg.screenshot(path=f"{OUT}/g_{name}_{pgname[:-5]}.png")
            except Exception as e:
                m = {"error": str(e)[:100]}
            m["errs"] = errs[:3]; out.setdefault(pgname, {})[name] = m
            pg.close()
        ctx.close()
    b.close()
json.dump(out, open(OUT + "/audit_guest.json", "w"), indent=1)
for k, v in out.items():
    for n, m in v.items():
        print(k, n, "->", m.get("final"), "| over:", m.get("over"), "small:", m.get("small"), "/", m.get("visible"), "| tab/side:", m.get("tabbar"), m.get("side"), "| noname:", m.get("emptyBtns"), "| errs:", len(m.get("errs", [])), m.get("error", ""))
