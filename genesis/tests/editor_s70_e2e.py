"""Studio+ panel: music, sound, advert, extend, effect pack, approval, history. Needs python3 -m http.server 8765 in genesis/, ffmpeg."""
import subprocess, tempfile, json
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, "" if c else x)
    if not c: fails.append(n)
d = tempfile.mkdtemp(); pic = d + "/shoe.png"; pack = d + "/p.json"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=600x600", "-frames:v", "1", pic], check=True)
open(pack, "w").write(json.dumps({"effects": [{"id": "invert", "name": "Invert It", "code": "vec4 fx(vec2 uv){vec4 o=S(uv);return MX(o,vec4(1.-o.rgb,o.a));}"}]}))
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]); errs = []
    c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); c.add_init_script(INIT)
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files([pic]); pg.wait_for_selector(".clip.t-image", timeout=30000); pg.wait_for_timeout(500)
    count = lambda t: pg.evaluate("t=>EdUI.S.p.tracks.reduce((n,k)=>n+k.clips.filter(c=>c.type===t).length,0)", t)
    img = pg.evaluate("()=>EdUI.S.p.tracks[0].clips[0].id")
    openp = lambda: pg.evaluate("i=>{EdUI.selectClip(i);EdUI.openTool('studioplus')}", img)
    pg.evaluate("()=>EdUI.selectClip(null)"); check("Studio+ button in the tool row", pg.locator("[data-tool='studioplus']").count() == 1)
    openp(); pg.click("[data-act='compose']"); pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.type==='audio'))", timeout=30000); check("music added", count("audio") == 1)
    openp(); pg.fill("[aria-label='Describe a sound']", "deep boom echo"); pg.click("[data-act='make-sound']"); pg.wait_for_timeout(1500); check("sound added", count("audio") == 2, count("audio"))
    openp(); pg.fill("[aria-label='Product name']", "Red running shoe"); pg.fill("[aria-label='Price']", "N15,000"); pg.click("[data-act='make-ad']"); pg.wait_for_timeout(2500); check("advert added", count("image") == 2, count("image"))
    openp(); pg.click("[data-extend='9:16']"); pg.wait_for_timeout(2000); check("extended copy added", count("image") == 3, count("image"))
    openp(); pg.set_input_files("[data-pack='1']", pack); pg.wait_for_timeout(800); check("effect pack registered", pg.evaluate("()=>EdModel.FX.some(f=>f.id==='gx.packinvert')"))
    check("new effects registered", pg.evaluate("()=>['restore','tinted','shape'].every(i=>EdGLFx.has('gx.'+i))"))
    openp(); pg.click("[data-status='approved']"); pg.wait_for_timeout(600); check("approval saved", pg.evaluate("()=>EdUI.S.p.approval.status") == "approved")
    check("history recorded", pg.evaluate("()=>(EdUI.S.p.log||[]).length") >= 2)
    check("no page errors", not errs, errs)
    print("failed:", fails)
