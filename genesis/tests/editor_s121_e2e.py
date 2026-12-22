"""Step 1.21 in the real editor, headless Chromium at phone size. Serve genesis/ on :8765 and run tests/prepare-w0-media.sh first.
B01 flight mode, B02 your content, B03 no surprise paywall, B04 no watermark or end card, B10 fillers and retakes, B12 palette and remap,
B16 safe areas, B21 preview equals export, B30 no download without consent, B32 saver. (B06 and B11 have their own suites.)"""
import sys, os
from playwright.sync_api import sync_playwright

SHOT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/shots"; os.makedirs(SHOT, exist_ok=True)
errs, fails, outside = [], [], []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)

# PSNR of two same-size canvases / images, and the export-path render of one frame
HELPERS = """
window.T = {
  grab(src, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(src, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; },
  psnr(a, b) { let e = 0, n = 0; for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) { const d = a[i+k] - b[i+k]; e += d*d; n++; } return e === 0 ? 99 : 10 * Math.log10(255*255 / (e/n)); },
  async exportBlob(opt) { return EdExport.exportMp4(EdUI.S.eng, Object.assign({ long: 1280, fps: 30, bitrate: 12e6, persist: false }, opt || {})); },
  async open(blob) { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(blob); await new Promise((r, j) => { v.onloadeddata = r; v.onerror = j; }); return v; },
  async seek(v, t) { await new Promise((r) => { v.onseeked = r; v.currentTime = t; }); await new Promise((r) => setTimeout(r, 120)); }
};
"""

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True, accept_downloads=True)
    ctx.add_init_script("try{localStorage.setItem('ged_tour_v1','1')}catch(e){}")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and not any(s in m.text for s in ("404", "ERR_INTERNET", "Failed to load resource")) else None)
    ctx.on("request", lambda r: outside.append(r.url) if r.url.startswith("http") and "localhost:8765" not in r.url else None)
    models = []
    ctx.on("request", lambda r: models.append(r.url) if "/models/" in r.url or "huggingface" in r.url or "transformers" in r.url else None)

    # ---- B01: first visit fills the offline cache, then everything happens in flight mode
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.wait_for_function("()=>navigator.serviceWorker.controller||navigator.serviceWorker.ready.then(r=>!!r.active)", timeout=120000)
    pg.wait_for_function("async()=>{const r=await navigator.serviceWorker.getRegistration();return !!(r&&r.active&&r.active.state==='activated')}", timeout=180000)
    pg.reload(); pg.wait_for_selector(".pcard.new")
    ctx.set_offline(True)
    pg.reload(); pg.wait_for_selector(".pcard.new", timeout=30000)
    check("B01 the editor opens in flight mode", True)
    pg.evaluate(HELPERS)
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/b.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000); pg.wait_for_timeout(1200)
    pg.evaluate("()=>{EdUI.edit(()=>{const M=EdUI.M,c=M.textClip(0.2,'Flight mode');c.dur=2;M.addClip(EdUI.S.p,c);});EdUI.selectClip(null);EdUI.closeTool()}")
    size = pg.evaluate("async()=>{const blob=await T.exportBlob();window.OUT=blob;return blob.size}")
    check("B01 import, edit and MP4 export work offline", size > 10000, size)

    # ---- B04: nothing added to the picture or the length
    r = pg.evaluate("""async()=>{const S=EdUI.S,v=await T.open(OUT),dur=EdUI.M.duration(S.p);
      await S.eng.renderAt(2.5); const a=T.grab(S.eng.cv,360,640); await T.seek(v,2.5); const c=T.grab(v,360,640);
      const corner=(d)=>{const sub=[];for(const [x0,y0] of [[0,0],[280,0],[0,560],[280,560]])for(let y=y0;y<y0+80;y++)for(let x=x0;x<x0+80;x++){const i=(y*360+x)*4;sub.push(d[i],d[i+1],d[i+2],255)}return sub};
      return {dur, out:v.duration, corners:T.psnr(corner(a),corner(c)), wm:!!S.p.watermark}}""")
    check("B04 no end card: export is as long as the timeline", abs(r["out"] - r["dur"]) < 0.1, r)
    check("B04 no watermark: the four corners match the edit", r["corners"] > 30 and not r["wm"], round(r["corners"], 1))
    ctx.set_offline(False)
    check("B30 first edit and export downloaded no model", not models, models[:3])
    check("B01 editing sent nothing to another server", not [u for u in outside if "supabase" not in u], outside[:3])

    # ---- B21: a frame drawn for preview equals the frame drawn for export, with every "random" effect on
    # Hold the preview at full size: the saver may lower it on its own, and a half-size preview is not comparable with the export.
    pg.evaluate("()=>{localStorage.setItem('genesis.saver','\\\"off\\\"');Ed121UI.applySaver()}"); pg.wait_for_timeout(500)
    check("B21 preview is at full size", pg.evaluate("()=>EdUI.S.eng.long") == 1280, pg.evaluate("()=>EdUI.S.eng.long"))
    pg.evaluate("""()=>{EdUI.edit(()=>{const M=EdUI.M,S=EdUI.S,v=S.p.tracks.find(t=>t.kind==='main').clips[0];v.adj=Object.assign({},v.adj,{gr:60});v.aLoop='shake';
      ['shake','glitch','vhs','rgb'].forEach((fx,i)=>{const f=M.baseClip({type:'fx',start:0,dur:3});f.fx=fx;f.fxi=70;M.addClip(S.p,f);});
      const t=S.p.tracks.flatMap(x=>x.clips).find(c=>c.type==='text');t.aIn='glitch';t.aDur=1.5;});}""")
    r = pg.evaluate("""async()=>{const S=EdUI.S,out=[];for(const t of [0.3,0.9,1.7,2.4]){await S.eng.renderAt(t);const a=T.grab(S.eng.cv,720,1280);await S.eng.renderAt((t+0.8)%2.9);await S.eng.renderAt(t);out.push(T.psnr(a,T.grab(S.eng.cv,720,1280)));}return out}""")
    check("B21 the same moment draws the same pixels twice", min(r) >= 40, [round(x, 1) for x in r])
    r = pg.evaluate("""async()=>{const S=EdUI.S,pre=[];const ts=[9/30,27/30,51/30,72/30];for(const t of ts){await S.eng.renderAt(t);pre.push(T.grab(S.eng.cv,360,640));}
      const v=await T.open(await T.exportBlob({bitrate:25e6})),out=[];for(let i=0;i<ts.length;i++){await T.seek(v,ts[i]+0.001);out.push(T.psnr(pre[i],T.grab(v,360,640)));}
      await S.eng.renderAt(0); return out}""")
    print("decoded MP4 against preview, dB:", [round(x, 1) for x in r])
    check("B21 decoded export is close to the preview (encoder loss included)", min(r) >= 28, round(min(r), 1))
    # golden frames: what export hands to the encoder, before compression, against the preview at the same moment
    r = pg.evaluate("""async()=>{const S=EdUI.S,Real=window.VideoFrame,got={};const want=[9,27,51,72];
      window.VideoFrame=function(src,o){const i=Math.round(o.timestamp*30/1e6);if(want.includes(i)&&src.getContext)got[i]=T.grab(src,360,640);return new Real(src,o)};
      try{await T.exportBlob()}finally{window.VideoFrame=Real}
      const out=[];for(const i of want){await S.eng.renderAt(i/30);out.push(got[i]?T.psnr(T.grab(S.eng.cv,360,640),got[i]):0)}await S.eng.renderAt(0);return out}""")
    check("B21 frames given to the encoder match the preview (40 dB or better)", min(r) >= 40, [round(x, 1) for x in r])
    r = pg.evaluate("""async()=>{const S=EdUI.S,e=S.eng,was=e.long,out=[];for(const t of [0.9,2.4]){e.setSize(1280);await e.renderAt(t);const a=T.grab(e.cv,180,320);e.setSize(1920);await e.renderAt(t);out.push(T.psnr(a,T.grab(e.cv,180,320)));}e.setSize(was);await e.renderAt(0);return out}""")
    check("B21 a 1080p render looks like the 720p preview (sizes scale)", min(r) >= 22, [round(x, 1) for x in r])
    pg.evaluate("()=>{(Ed121UI.commands().find(c=>/^undo/i.test(c.label)).run())}")

    # ---- B12: palette, remap, every button reachable
    pg.evaluate("()=>{EdUI.selectClip(null);EdUI.closeTool()}")
    pg.keyboard.press("Control+k"); pg.wait_for_selector(".pal-list"); pg.fill(".mcard input", "marker"); pg.screenshot(path=SHOT + "/121_palette.png")
    n0 = pg.evaluate("()=>(EdUI.S.p.markers||[]).length"); pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
    check("B12 typing a command and Enter runs it", pg.evaluate("()=>(EdUI.S.p.markers||[]).length") == n0 + 1)
    missing = pg.evaluate("""()=>{const out=[];const test=()=>{const names=Ed121UI.commands().map(c=>c.label.toLowerCase());document.querySelectorAll('#tools .tool span:not(.ic)').forEach(s=>{const l=s.textContent.toLowerCase();if(!l||l==='back'||l==='more')return;if(!names.some(n=>n===l||n==='open '+l||n.startsWith(l+' ')))out.push(l)})};
      test();const S=EdUI.S;for(const tr of S.p.tracks)for(const c of tr.clips.slice(0,1)){EdUI.selectClip(c.id);test();}EdUI.selectClip(null);return Array.from(new Set(out))}""")
    check("B12 every toolbar button is also a command", not missing, missing)
    pg.evaluate("()=>Ed121UI.openKeys()"); pg.wait_for_selector("[data-key='marker']"); pg.click("[data-key='marker']"); pg.keyboard.press("q")
    pg.screenshot(path=SHOT + "/121_shortcuts.png"); pg.click(".mcard .btn.key:has-text('Done')")
    pg.evaluate("()=>EdUI.seekTo(1.5)"); n0 = pg.evaluate("()=>(EdUI.S.p.markers||[]).length"); pg.keyboard.press("m"); a1 = pg.evaluate("()=>(EdUI.S.p.markers||[]).length"); pg.keyboard.press("q"); a2 = pg.evaluate("()=>(EdUI.S.p.markers||[]).length")
    check("B12 the new key works and the old one is free", a1 == n0 and a2 == n0 + 1, (n0, a1, a2))
    pg.evaluate("()=>localStorage.removeItem('genesis.keys')")

    # ---- B16: safe areas
    pg.evaluate("()=>{EdUI.edit(()=>{const t=EdUI.S.p.tracks.flatMap(x=>x.clips).find(c=>c.type==='text');t.aIn='none';t.tf.y=0.4;});EdUI.seekTo(0.8)}"); pg.wait_for_timeout(400)
    pg.evaluate("()=>Ed121UI.openSafe()"); pg.click("[data-safe='tiktok']"); pg.wait_for_selector("[data-act='safe-go']")
    pg.screenshot(path=SHOT + "/121_safe_list.png"); pg.click(".mcard .btn.key:has-text('Done')"); pg.wait_for_timeout(1300)
    check("B16 warning when text is covered", pg.is_visible(".safe-warn"), pg.inner_text(".safe-warn"))
    pg.screenshot(path=SHOT + "/121_safe_guides.png")
    r = pg.evaluate("""async()=>{const e=EdUI.S.eng;await e.renderAt(0.8);const a=T.grab(e.cv,180,320);localStorage.setItem('genesis.safe','""');await e.renderAt(0.8);return T.psnr(a,T.grab(e.cv,180,320))}""")
    check("B16 guides are never part of the picture", r >= 60, r)

    # ---- B32: saver lowers the preview only
    pg.evaluate("()=>{localStorage.setItem('genesis.saver','\"on\"');Ed121UI.applySaver()}"); pg.wait_for_timeout(500)
    r = pg.evaluate("""async()=>{const e=EdUI.S.eng,pre=e.long,cap=e.maxFps;const v=await T.open(await T.exportBlob());let full=0;await Ed121UI.atFullSize(async()=>{full=EdUI.S.eng.cv.height});return {pre,cap,w:v.videoWidth,h:v.videoHeight,full,after:e.long}}""")
    check("B32 preview is small and capped, export and saved frames stay full size", r["pre"] == 640 and r["cap"] == 24 and r["h"] == 1280 and r["w"] == 720 and r["full"] == 1280 and r["after"] == 640, r)
    pg.evaluate("()=>{localStorage.setItem('genesis.saver','\"off\"');Ed121UI.applySaver()}")

    # ---- B10: fillers and retakes are picked, then cut
    pg.evaluate("""()=>{const S=EdUI.S,c=S.p.tracks.find(t=>t.kind==='main').clips[0];const s=['um','welcome','to','the','welcome','to','the','show'];
      S.p.assets[c.assetId].words=s.map((text,i)=>({text,start:0.1+i*0.33,end:0.35+i*0.33}));EdUI.selectClip(c.id);EdUI.openTool('captions')}""")
    pg.click("[data-act='transcript']"); pg.click("[data-act='pick-fillers']"); pg.click("[data-act='pick-retakes']")
    n = pg.evaluate("()=>document.querySelectorAll('.words .word[aria-pressed=true]').length")
    check("B10 the filler and the first try are picked", n == 4, n)
    pg.screenshot(path=SHOT + "/121_words.png")
    d0 = pg.evaluate("()=>EdUI.M.duration(EdUI.S.p)"); pg.click("[data-act='cut-words']"); pg.wait_for_timeout(300)
    left = pg.evaluate("()=>EdUI.S.p.tracks.find(t=>t.kind==='main').clips.reduce((s,c)=>s+c.dur,0)")
    check("B10 the video is cut to match", left < 3 - 0.9, (d0, left))
    pg.evaluate("()=>{(Ed121UI.commands().find(c=>/^undo/i.test(c.label)).run());EdUI.closeTool()}")

    # ---- B30: asking before a download
    before = len(models)
    pg.evaluate("()=>{window.R=EdCaptions.captionClip({id:'x'},new Blob(),{model:'tiny'}).then(()=>'ran',e=>e.message)}")
    pg.wait_for_selector(".mcard h3:has-text('Download about')"); title = pg.inner_text(".mcard h3")
    pg.screenshot(path=SHOT + "/121_download_consent.png"); pg.click(".mcard .btn:has-text('Cancel')")
    res = pg.evaluate("()=>window.R")
    check("B30 size shown first, and Cancel fetches nothing", "MB" in title and "Nothing was fetched" in res and len(models) == before, (title, res))

    # ---- B03: a Pro item carries its badge, and export is never blocked
    pg.evaluate("()=>{EdUI.edit(()=>{const c=EdUI.S.p.tracks.find(t=>t.kind==='main').clips[0];c.pro=true;c.proName='Test look'})}"); pg.wait_for_timeout(300)
    check("B03 the badge is on the clip before export", pg.query_selector(".clip .pro-badge") is not None)
    pg.click("#btnExport"); pg.wait_for_selector(".exsheet")
    check("B03 export stays available", pg.is_enabled(".exsheet .mbtns .btn.key"))
    check("B04 the export sheet says no watermark", "No watermark and no end card" in pg.inner_text(".exsheet"))
    pg.click(".exsheet .mbtns .btn:has-text('Cancel')"); pg.evaluate("()=>(Ed121UI.commands().find(c=>/^undo/i.test(c.label)).run())")

    # ---- B02
    pg.click("#btnClose"); pg.wait_for_selector("#btnContent"); pg.click("#btnContent"); pg.wait_for_selector(".promises")
    check("B02 the one-page summary is in the app", "claim no ownership" in pg.inner_text(".promises"))
    pg.screenshot(path=SHOT + "/121_your_content.png")
    check("no sideways scroll at phone width", pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"))

    check("no page errors", not errs, errs[:4])
    b.close()
print("\n%d failed" % len(fails)); sys.exit(1 if fails else 0)
