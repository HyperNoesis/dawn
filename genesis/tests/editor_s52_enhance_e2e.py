"""Step 3.17: Enhance and repair. Serve genesis/ on :8765. Needs /tmp/media/e/{shaky,noisy,flick,dark}.webm, clean.mkv and /tmp/media/s.webm (30 fps).
Usage: python3 editor_s52_enhance_e2e.py <stab|noise|flicker|low|boost>"""
import sys, base64, subprocess
import numpy as np, cv2
from playwright.sync_api import sync_playwright
CASE = {"stab": ("shaky.webm", "stab"), "noise": ("pnoisy.webm", "noise"), "flicker": ("pflick.webm", "flicker"), "low": ("pdark.webm", "low"), "boost": ("../s.webm", "boost")}[sys.argv[1]]
errs, fails = [], []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
def frames(path, gray=False):
    """Every frame as an array, each file read the way a player reads it: by its own colour tags (matrix and range), untagged = BT.601 limited."""
    kv = dict(l.split("=", 1) for l in subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height,r_frame_rate,color_space,color_range", "-of", "default=nw=1", path], capture_output=True, text=True).stdout.split())
    w, h = int(kv["width"]), int(kv["height"]); num, den = kv["r_frame_rate"].split("/"); fps = float(num) / float(den)
    mat = "bt709" if kv.get("color_space") == "bt709" else "bt601"; rng = "pc" if kv.get("color_range") == "pc" else "tv"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", "scale=in_color_matrix=%s:in_range=%s:out_range=pc" % (mat, rng), "-pix_fmt", "gray" if gray else "bgr24", "-f", "rawvideo", "-"], capture_output=True).stdout
    k = 1 if gray else 3; a = np.frombuffer(raw, np.uint8).reshape(-1, h, w, k) if not gray else np.frombuffer(raw, np.uint8).reshape(-1, h, w)
    return list(a), fps
def shakes(path):
    """Camera path from frame-to-frame movement, then how much of it is fast wobble (path minus its own slow trend), in pixels at 480 wide."""
    g, _ = frames(path, True); win = cv2.createHanningWindow((240, 427), cv2.CV_32F); r = lambda x: cv2.resize(x, (240, 427)).astype(np.float32)
    st = [cv2.phaseCorrelate(r(g[i - 1]), r(g[i]), win)[0] for i in range(1, len(g))]
    px, py = np.cumsum([s[0] for s in st]), np.cumsum([s[1] for s in st]); k = np.exp(-np.arange(-30, 31) ** 2 / (2 * 10.0 ** 2)); k /= k.sum()
    hp = lambda p: (p - np.convolve(np.pad(p, 30, mode="edge"), k, mode="valid"))[5:-5]
    return float(np.sqrt(np.mean(hp(px) ** 2 + hp(py) ** 2)) * 2)
def psnr(a, b): return float(np.mean([cv2.PSNR(x, y) for x, y in zip(a, b)]))
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, service_workers="block")
    ctx.add_init_script("try{localStorage.setItem('ged_tour_v1','1')}catch(e){}")
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    src = "/tmp/media/e/" + CASE[0]; fc.value.set_files([src]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(1500)
    J = pg.evaluate
    J("()=>{EdUI.selectClip(EdUI.S.p.tracks[0].clips[0].id);EdUI.openTool('adjust')}"); pg.wait_for_selector("[data-lib='enhance']")
    orig = J("()=>EdUI.S.p.tracks[0].clips[0].assetId")
    pg.click("[data-lib='enhance'] [data-k='%s']" % CASE[1]); pg.wait_for_function("(a)=>EdUI.S.p.tracks[0].clips[0].assetId!==a", arg=orig, timeout=280000)
    clips = J("()=>EdUI.S.p.tracks.flatMap(t=>t.clips.map(c=>({k:t.kind,t:c.type,m:!!c.muted,d:c.dur})))")
    check("picture replaced, sound kept", clips[0]["m"] and any(c["t"] == "audio" for c in clips) or not any(c["t"] == "audio" for c in clips), clips)
    b64 = J("async()=>{const S=EdUI.S,a=S.p.tracks[0].clips[0].assetId,r=new FileReader();return await new Promise(ok=>{r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(S.blobs[a])})}")
    open("/tmp/enh.mp4", "wb").write(base64.b64decode(b64))
    J("()=>EdUI.kit.undo()"); check("undo brings back the original", J("(a)=>EdUI.S.p.tracks[0].clips[0].assetId===a", orig))
    new, fps = frames("/tmp/enh.mp4"); old, _ = frames(src); clean, _ = frames("/tmp/media/e/pclean.mkv")
    n = min(len(new), len(clean)); print("frames", len(new), "fps", fps, "source", len(old))
    if CASE[1] == "stab":
        a, o = shakes("/tmp/enh.mp4"), shakes(src); check("shake much lower", a < o * 0.5, (round(o, 3), round(a, 3)))
    if CASE[1] == "noise":
        a, o = psnr(new[5:n - 5], clean[5:n - 5]), psnr(old[5:n - 5], clean[5:n - 5]); check("closer to the clean picture", a > o + 2.5, (round(o, 1), round(a, 1)))
    if CASE[1] == "flicker":
        m = lambda fr: np.array([f.mean() for f in fr]); d = lambda v: np.std(np.diff(v)); a, o = d(m(new)), d(m(old)); check("brightness steadier", a < o * 0.4, (round(o, 2), round(a, 2)))
    if CASE[1] == "low":
        a, o = np.mean([f.mean() for f in new]), np.mean([f.mean() for f in old]); check("brighter without clipping", a > o + 30 and np.mean([(f > 250).mean() for f in new]) < 0.08, (round(o), round(a)))
    if CASE[1] == "boost":
        check("60 fps, twice the frames", abs(fps - 60) < 1 and abs(len(new) - 2 * len(old)) <= 4, (fps, len(new), len(old)))
    check("same length", abs(len(new) / fps - len(old) / 30) < 0.15 if CASE[1] != "boost" else True)
    check("no page errors", not errs, "; ".join(errs[:3]))
    b.close()
print("FAILED: " + ", ".join(fails) if fails else "ALL PASSED"); sys.exit(1 if fails else 0)
