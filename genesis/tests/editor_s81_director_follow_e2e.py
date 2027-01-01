"""The Director follows a moving subject: a wide tripod shot, cut to 9:16, keeps someone walking across it in view.
Needs: python3 -m http.server 8765 in genesis/, ffmpeg, Playwright Chromium."""
import os, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

media = tempfile.mkdtemp(prefix="fol-")
video = os.path.join(media, "walk.webm")
# a still striped room, 16:9, and a tall white "person" walking from the left edge to the right
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=0x555555:size=640x360:rate=15:duration=8",
    "-f", "lavfi", "-i", "color=c=white:size=50x180:rate=15:duration=8", "-filter_complex",
    "[0]drawgrid=w=80:h=360:t=20:c=0x777777[a];[a][1]overlay=x=20+t*69:y=120", "-c:v", "libvpx", "-b:v", "2M", video], check=True)

# where the white shape is in what gets drawn: its share of the picture, and its mean x (0..1)
SEE = """async(t)=>{const S=EdUI.S;await S.eng.renderAt(t);const cv=S.eng.cv,o=document.createElement('canvas');o.width=90;o.height=160;
  const g=o.getContext('2d');g.drawImage(cv,0,0,90,160);const d=g.getImageData(0,0,90,160).data;let n=0,x=0;
  for(let i=0;i<d.length;i+=4)if(d[i]>220&&d[i+1]>220&&d[i+2]>220){n++;x+=(i/4)%90}return {share:n/14400,x:n?x/n/90:null}}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    c = b.new_context(service_workers="block", viewport={"width": 390, "height": 844})
    c.add_init_script("localStorage.setItem('vs_guest','1');localStorage.setItem('g_onboarded','1');localStorage.setItem('ged_tour_v1','1')")
    c.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("http://localhost", "blob:", "data:")) else r.abort())
    pg = c.new_page(); errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.evaluate("()=>EdCaptions.setTranscriber(async()=>({words:[]}))")
    pg.locator("#autoPick").set_input_files([video]); pg.wait_for_selector(".dr-go", timeout=30000)
    pg.click(".dr-shapes [data-v='9:16']"); pg.click(".dr-lengths [data-v='15']")
    pg.click(".dr-go"); pg.wait_for_function("()=>EdUI.S.p.director", timeout=120000)
    clips = pg.evaluate("""()=>EdModel.mainTrack(EdUI.S.p).clips.map(c=>({start:c.start,dur:c.dur,keys:(c.kf.x||[]).filter(k=>k.at!=null).length,
        at:(c.kf.x||[]).map(k=>+k.at.toFixed(2))}))""")
    followed = [k for k in clips if k["keys"]]
    check("long enough shots follow the walker", len(followed) >= 1, clips)
    check("the keyframes move rightwards with them", all(k["at"][-1] > k["at"][0] for k in followed), clips)
    seen = []
    for k in followed:
        for f in (0.15, 0.5, 0.85): seen.append(pg.evaluate(SEE, k["start"] + k["dur"] * f))
    check("the walker stays in frame", all(s["share"] > 0.04 for s in seen), seen)
    check("and near the middle", all(s["x"] is not None and 0.2 < s["x"] < 0.8 for s in seen), seen)
    pg.evaluate(SEE, followed[0]["start"] + followed[0]["dur"] / 2); pg.screenshot(path=os.path.join(os.environ.get("SHOTS", media), "follow.png"))
    pg.click("#btnUndo")
    check("one Undo takes it all back", pg.evaluate("()=>EdModel.mainTrack(EdUI.S.p).clips.every(c=>!(c.kf.x||[]).length)"))
    check("no page errors", not errors, errors)
    b.close()
print("ALL PASS" if not fails else "FAILED: %s" % fails)
sys.exit(1 if fails else 0)
