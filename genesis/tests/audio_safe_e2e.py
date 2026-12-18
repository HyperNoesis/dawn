"""Adding music to the Editor must not pop "Something went wrong". Needs /tmp/media/m.mp3 and a.webm. Serve genesis/ on :8765."""
import sys
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m,flush=True)
    if not c: errs.append(m)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"]); pg=b.new_page(viewport={"width":390,"height":844}); pe=[]
    pg.on("pageerror",lambda e:pe.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])",timeout=15000)
    r=pg.evaluate("""()=>{const c=new AudioContext(),g=c.createGain();try{g.gain.value=NaN;g.gain.value=Infinity;g.gain.setValueAtTime(NaN,0);g.gain.setTargetAtTime(Infinity,0,0.1);g.gain.value=0.5;return 'fine '+g.gain.value}catch(e){return 'threw '+e.message}}""")
    ok(r=="fine 0.5","non-finite audio values are ignored, not thrown: "+r)
    pg.locator("#autoPick").set_input_files(["/tmp/media/a.webm","/tmp/media/m.mp3"]); pg.wait_for_timeout(4000)
    pg.screenshot(path="/tmp/shots/audio-added.png")
    try: pg.keyboard.press("Space"); pg.wait_for_timeout(2500); pg.keyboard.press("Space")
    except Exception: pass
    toast=pg.locator(".err-toast, #errorBoundary, [data-error-boundary]")
    body=pg.inner_text("body")
    ok("Something went wrong" not in body,"no 'Something went wrong' box after adding music and playing")
    ok(not [e for e in pe if "non-finite" in e],"no non-finite AudioParam error "+str(pe[:2]))
    pg.screenshot(path="/tmp/shots/audio.png")
print("FAILED" if errs else "ALL PASS"); sys.exit(1 if errs else 0)
