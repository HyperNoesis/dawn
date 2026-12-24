"""AI video panel with a stand-in for the diffusion library (no model download). Needs python3 -m http.server 8765 in genesis/, ffmpeg."""
import subprocess, tempfile
from playwright.sync_api import sync_playwright
fails = []
def check(n, c, x=""):
    print(("PASS " if c else "FAIL ") + n, "" if c else x)
    if not c: fails.append(n)
d = tempfile.mkdtemp(); clip = d + "/c.webm"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=320x240:duration=1", "-c:v", "libvpx", clip], check=True)
STUB = """export const WanPipeline={checkAvailability:async()=>({ok:true}),from_pretrained:async(m,o)=>{o.progress_callback({phase:'download',component:'vae',loaded:1e9});
const p=async(a)=>{a.progress_callback('denoise',1,20);return {frames:[[]]}};p.enable_model_cpu_offload=()=>{};p.dispose=async()=>{};return p}};
export const export_to_video=async()=>(await fetch('/__clip')).blob();"""
INIT = "localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox"]); errs = []
    for gpu in (False, True):
        c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); c.add_init_script(INIT)
        c.add_init_script("Object.defineProperty(navigator,'gpu',{value:%s,configurable:true})" % ("{}" if gpu else "undefined"))
        c.route("**/vendor/diffusers/diffusers.min.js", lambda r: r.fulfill(body=STUB, content_type="text/javascript") if gpu else r.continue_())
        c.route("**/__clip", lambda r: r.fulfill(path=clip, content_type="video/webm"))
        pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_timeout(600)
        pg.evaluate("()=>EdUI.openTool('aivideo')"); pg.fill("[aria-label='Describe the video']", "a fox in snow"); pg.click("[data-act='aiv-go']")
        if not gpu:
            pg.wait_for_selector("text=no WebGPU", timeout=20000); check("real library loads; no-WebGPU message", True)
        else:
            pg.click(".mcard .btn:has-text('Download')"); pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.type==='video'))", timeout=30000); check("clip added after confirm", True)
        c.close()
    c = br.new_context(service_workers="block", viewport={"width": 390, "height": 844}); c.add_init_script(INIT + ";window.__aivPoll=100")
    n = []
    def srv(r):
        u = r.request.url
        if u.endswith("/start"): r.fulfill(json={"id": "abc"})
        else:
            n.append(1)
            r.fulfill(status=202) if len(n) < 2 else r.fulfill(path=clip, content_type="video/webm")
    c.route("https://video.test/**", srv)
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_timeout(600)
    pg.evaluate("()=>{VS.config.videoEndpoint='https://video.test';window.supabase={};window.__gsSb={auth:{getSession:async()=>({data:{session:{access_token:'t'}}})}};EdUI.openTool('aivideo')}")
    pg.fill("[aria-label='Describe the video']", "a fox"); pg.click("[data-act='aiv-go']")
    pg.wait_for_function("()=>EdUI.S.p.tracks.some(t=>t.clips.some(c=>c.type==='video'))", timeout=30000); check("server clip added", True)
    check("no page errors", not errs, errs); print("failed:", fails)
