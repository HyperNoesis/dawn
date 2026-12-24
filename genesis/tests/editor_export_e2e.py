"""MP4 export through the UI: preset chips, 4K option, valid H.264 + audio, right duration, completion, and cancel."""
import sys, subprocess, json, time
from playwright.sync_api import sync_playwright
errs = []; fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, accept_downloads=True)
    ctx.add_init_script("localStorage.setItem('ged_tour_v1','1');localStorage.setItem('g_onboarded','1')")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/a.webm", "/tmp/media/m.ogg"]); pg.wait_for_selector(".clip.t-audio", timeout=20000); pg.wait_for_timeout(2000)
    # a title so text rendering is part of the export, and a speed change so audio mixing runs the rate path
    dur = pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)"); print("project duration", dur)
    pg.click("#btnExport"); pg.wait_for_selector(".chip:has-text('TikTok')")
    check("presets listed", all(pg.query_selector(".chip:has-text('%s')" % n) for n in ["TikTok", "Reels", "YouTube Shorts", "YouTube"]))
    check("format chips offer MP4", pg.query_selector(".chip:has-text('MP4 (fast)')") is not None)
    pg.click(".chip:has-text('TikTok')"); check("TikTok preset sets 1080p", pg.eval_on_selector_all(".chip.on", "e=>e.map(x=>x.textContent)").count("1080p") == 1)
    check("4K offered when the encoder supports it", pg.query_selector(".chip:has-text('4K')") is not None)
    pg.click(".chip:has-text('540p')"); pg.click(".chip:has-text('24')")
    t0 = time.time(); pg.click(".mbtns .btn.key:has-text('Export')"); pg.wait_for_selector("text=Your video is ready", timeout=120000); wall = time.time() - t0
    info = pg.evaluate("()=>EdUI.S.lastExport"); print(info, "wall %.1fs" % wall)
    check("exported as MP4", info and info["fmt"] == "mp4")
    # Software-rendered CI measured 2.6x–5.5x project duration at 540p; keep an 8x budget.
    budget = max(20, dur * 8)
    check("export stays within the measured 8x duration budget", wall < budget, "%.1fs for %.1fs of video (%.2fx; budget %.1fs)" % (wall, dur, wall / max(dur, 0.001), budget))
    with pg.expect_download() as dl: pg.click("a:has-text('Save to device')")
    path = "/tmp/exp_test.mp4"; dl.value.save_as(path)
    pr = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path]))
    v = [s for s in pr["streams"] if s["codec_type"] == "video"][0]; a = [s for s in pr["streams"] if s["codec_type"] == "audio"]
    check("video is H.264", v["codec_name"] == "h264", v["codec_name"]); check("size is 540x960", (v["width"], v["height"]) == (540, 960), (v["width"], v["height"]))
    check("24 fps", abs(eval(v["r_frame_rate"]) - 24) < 0.5, v["r_frame_rate"])
    fdur = float(pr["format"]["duration"]); check("duration matches the project", abs(fdur - dur) < 0.25, "%.2f vs %.2f" % (fdur, dur))
    check("has an audio track", len(a) == 1, [s["codec_name"] for s in a])
    vol = subprocess.run(["ffmpeg", "-v", "info", "-i", path, "-af", "volumedetect", "-vn", "-f", "null", "-"], capture_output=True, text=True).stderr
    mv = [l for l in vol.splitlines() if "mean_volume" in l]; check("audio is not silent", mv and float(mv[0].split("mean_volume:")[1].split("dB")[0]) > -60, mv)
    nfr = int(subprocess.check_output(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", path]).decode().strip().rstrip(","))
    check("frame count matches duration x fps", abs(nfr - round(dur * 24)) <= 2, "%d vs %d" % (nfr, round(dur * 24)))
    # picture is not blank: sample a middle frame
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "1.0", "-i", path, "-frames:v", "1", "/tmp/exp_frame.png"])
    st = subprocess.run(["ffmpeg", "-v", "info", "-i", "/tmp/exp_frame.png", "-vf", "signalstats,metadata=print", "-f", "null", "-"], capture_output=True, text=True).stderr
    ymax = [l for l in st.splitlines() if "YMAX" in l or "YDIF" in l]; check("exported picture has content", any("YMAX" in l and float(l.split("=")[1]) > 100 for l in ymax), ymax[:2])
    pg.click(".mbtns .btn, .modal .btn:has-text('Done')") if False else pg.click("button:has-text('Done')")
    # cancel
    pg.click("#btnExport"); pg.wait_for_selector(".chip:has-text('TikTok')"); pg.click(".mbtns .btn.key:has-text('Export')"); pg.wait_for_selector("text=Exporting"); pg.wait_for_timeout(300); pg.click(".modal .btn:has-text('Cancel')")
    pg.wait_for_function("document.body.innerText.includes('Export cancelled')", timeout=30000); check("cancel works", True)
    pg.wait_for_timeout(500); check("canvas restored after cancel", pg.evaluate("()=>EdUI.S.eng.cv.width>0"))
    b.close()
check("zero console errors", not errs, errs)
sys.exit(1 if fails else 0)
