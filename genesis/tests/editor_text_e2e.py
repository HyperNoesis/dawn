"""Text templates + per-letter animation: template adds a styled animated clip; letters appear staggered; rainbow loop changes colours."""
import sys, struct, zlib
from playwright.sync_api import sync_playwright

def blue_png():
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    header = struct.pack('>IIBBBBB', 2, 2, 8, 6, 0, 0, 0)
    row = b'\x00' + bytes([20, 45, 240, 255, 20, 45, 240, 255])
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(row + row)) + chunk(b'IEND', b'')
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox"]); pg=b.new_context(service_workers="block", viewport={"width":390,"height":844}).new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE "+m.text) if m.type=="error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload(); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("()=>EdUI.openTool('text')"); pg.wait_for_selector("[data-tpl='Rainbow']")
    pg.click("[data-tpl='Rainbow']"); pg.wait_for_timeout(300)
    c=pg.evaluate("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='text');return c&&{aIn:c.aIn,aLoop:c.aLoop,str:c.text.str}}")
    ok(c and c["aIn"]=="rise" and c["aLoop"]=="rainbow","template applied: "+str(c))
    # frame content at start (few letters visible) vs after the intro (all visible): count lit pixels in the stage canvas
    def lit(t):
        return pg.evaluate("""async(t)=>{const e=EdUI.S.eng;e.pause();e.t=t;await e.renderAt(t);const cv=e.cv,d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<d.length;i+=16)if(d[i+3]>0&&(d[i]>60||d[i+1]>60||d[i+2]>60))n++;return n}""",t)
    a=lit(0.12); bb=lit(1.5); ok(bb>a*1.3,"letters stagger in (%d -> %d lit)"%(a,bb))
    h1=pg.evaluate("async()=>{const e=EdUI.S.eng,cv=e.cv;e.t=1.5;await e.renderAt(1.5);const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;const s=new Set();for(let i=0;i<d.length;i+=4)if(d[i+3]>200&&Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])>80)s.add(((d[i]>>5)<<6)|((d[i+1]>>5)<<3)|(d[i+2]>>5));return s.size}")
    ok(h1>=4,"rainbow shows several hues (%d)"%h1)
    # 3.9 F292: vertical text is visible in the Text tab and can be toggled.
    pg.wait_for_selector("[data-act='vertical-text']")
    pg.click("[data-act='vertical-text']")
    vert=pg.get_attribute("[data-act='vertical-text']","aria-pressed")
    ok(vert=="true","vertical text control appears and toggles on")
    # 3.9 F278: import a project-owned image and verify its pixels fill the text glyphs.
    pg.click("[data-act='text-fill-media']")
    pg.locator("input[type=file]").last.set_input_files({"name":"blue-fill.png","mimeType":"image/png","buffer":blue_png()})
    pg.wait_for_function("()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='text');return !!(c&&c.text.fillAssetId&&EdUI.S.p.assets[c.text.fillAssetId])}")
    blue=pg.evaluate("""async()=>{const c=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='text'),e=EdUI.S.eng;e.pause();await e.renderAt(c.start+1.5);const d=e.cv.getContext('2d').getImageData(0,0,e.cv.width,e.cv.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>180&&d[i+2]>170&&d[i]<90&&d[i+1]<130)n++;return n}""")
    ok(blue>0,"image pixels render inside text glyphs (%d blue pixels)"%blue)
    # 3.9 F309: text clips expose the Follow subject panel.
    clip_id=pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.type==='text').id")
    pg.evaluate("(id)=>EdUI.selectClip(id)",clip_id)
    pg.wait_for_function("()=>Array.from(document.querySelectorAll('#tools .tool')).some(x=>x.textContent.includes('Follow subject'))")
    pg.locator("#tools .tool").filter(has_text="Follow subject").click()
    pg.wait_for_selector("[data-act='track-open']")
    tracking_note=pg.locator("#sheetBody p").first.inner_text()
    ok("text" in tracking_note.lower(),"text clip opens the follow-subject workflow")
    b.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
