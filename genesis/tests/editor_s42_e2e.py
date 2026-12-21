"""Step 2.21 in the page: quality check, scopes, macros, variants, transfer, version compare and branches, platform loudness. Serve genesis/ on :8765."""
import json, os, tempfile
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m, flush=True)
    if not c: errs.append(m)
tmp=tempfile.mkdtemp()
with sync_playwright() as p:
    br=p.chromium.launch(args=["--no-sandbox"]); ctx=br.new_context(service_workers="block", viewport={"width":390,"height":844}, has_touch=True, accept_downloads=True); pg=ctx.new_page(); pg.set_default_timeout(60000)
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.goto("http://localhost:8765/editor-pro.html", wait_until="domcontentloaded"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload(wait_until="domcontentloaded")
    pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    ev=pg.evaluate
    ev("""async()=>{const cv=document.createElement('canvas');cv.width=360;cv.height=640;const x=cv.getContext('2d');x.fillStyle='#00cc00';x.fillRect(0,0,360,640);x.fillStyle='#d02020';x.fillRect(0,0,180,320);
      const pic=await new Promise(r=>cv.toBlob(r,'image/png'));
      const n=48000*4,b=new ArrayBuffer(44+n*2),d=new DataView(b),s=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));
      s(0,'RIFF');d.setUint32(4,36+n*2,true);s(8,'WAVE');s(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,48000,true);d.setUint32(28,96000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,'data');d.setUint32(40,n*2,true);
      for(let i=0;i<n;i++)d.setInt16(44+i*2,Math.max(-32768,Math.min(32767,Math.sin(i*2*Math.PI*440/48000)*52000)),true); /* over-driven: clips */
      await EdUI.importBlobs([{blob:pic,name:'pic.png'}]);await EdUI.importBlobs([{blob:new Blob([b],{type:'audio/wav'}),name:'tone.wav'}]);}""")
    pg.wait_for_timeout(1500)
    ev("""()=>{const S=EdUI.S,M=EdModel;const t=M.textClip(1,'Edge text');t.dur=2;t.tf=Object.assign({},t.tf,{x:0.48});M.addClip(S.p,t);
      const au=S.p.tracks.flatMap(x=>x.clips).find(c=>c.type==='audio');const c2=M.baseClip({type:'audio',assetId:au.assetId,dur:au.dur});c2.start=au.start;M.addClip(S.p,c2); /* two loud tones at once add up past full scale */
      EdUI.changed();}""")
    ok(ev("EdModel.duration(EdUI.S.p)")>2, "project has a picture, a tone and text")
    # ---- B23 quality check
    ev("EdUI.S.eng.pause()")
    ev("EdUI.openHelp ? 0 : 0"); 
    print('raw mix peak (info)', ev("async()=>{const b=await EdExport.mixAudio(EdUI.S.eng,EdModel.duration(EdUI.S.p),null,null,true);let m=0;const d=b.getChannelData(0);for(let i=0;i<d.length;i++)m=Math.max(m,Math.abs(d[i]));return [m,b.length,b.sampleRate]}"), flush=True)
    res=ev("Ed42UI.runQuality()")
    kinds=sorted(set(i['kind'] for i in res)); print("kinds",kinds, flush=True)
    ok('clip' in kinds, "quality: clipping found in the over-driven tone")
    ok('upscale' in kinds, "quality: 360x640 picture shown 3x is flagged")
    ok('text' in kinds, "quality: text at the edge is flagged")
    ok(all('at' in i and isinstance(i['at'],(int,float)) for i in res), "quality: every issue has a time to jump to")
    ev("()=>{const S=EdUI.S;const a=Object.keys(S.eng.assets)[0];delete S.eng.assets[a].url;}")
    res2=ev("Ed42UI.runQuality()"); ok(any(i['kind']=='offline' for i in res2), "quality: media with no file is reported as offline")
    ev("Ed42UI.openQuality()"); pg.wait_for_selector("[data-ctl='quality-list'] .vrow", timeout=60000)
    rows=pg.locator("[data-ctl='quality-list'] .vrow").count(); ok(rows>=3, f"quality screen lists the issues ({rows})")
    target=ev("()=>{const i=document.querySelector(\"[data-ctl='quality-list'] [data-kind='text']\");return i?1:0}")
    if target:
        pg.click("[data-ctl='quality-list'] [data-kind='text']"); pg.wait_for_timeout(500); ok(abs(ev("EdUI.S.eng.t")-1)<0.3, "tapping an issue moves the playhead to it")
    else: pg.keyboard.press("Escape")
    ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # ---- B23 before export
    ev("EdUI.openExport()"); pg.wait_for_selector("[data-act='export-quality']"); pg.click("[data-act='export-quality']")
    pg.wait_for_selector("[data-ctl='quality-list'] .vrow", timeout=60000); ok(True, "quality: opens from the Export sheet")
    pg.click("[data-act='quality-back']"); pg.wait_for_selector("[data-act='export-quality']"); ok(True, "quality: goes back to Export")
    ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # ---- B25 scopes
    ev("EdUI.seekTo(0.5)"); pg.wait_for_timeout(300); ev("Ed42UI.openScopes()"); pg.wait_for_selector("[data-ctl='scope-canvas']"); pg.wait_for_timeout(500)
    def lit(): return ev("()=>{const c=document.querySelector(\"[data-ctl='scope-canvas']\");const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]>60)n++;return n}")
    for tab in ['wave','parade','vec','hist']:
        pg.click(f"[data-act='scope-{tab}']"); pg.wait_for_timeout(250); n=lit(); ok(n>200, f"scope {tab} draws the picture ({n} lit pixels)")
    ok('Luma' in ev("document.querySelector(\"[data-ctl='scope-stats']\").textContent"), "scopes show luma numbers")
    pg.click("[data-act='scope-close']"); ok(ev("!document.querySelector(\"[data-ctl='scopes']\")"), "scopes close")
    # ---- B18 macros
    ev("()=>{const S=EdUI.S;const c=EdModel.mainTrack(S.p).clips[0];S.sel=c.id;S.multi=[];EdUI.changed();}")
    ev("Ed42UI.startRecording()")
    ev("()=>{const S=EdUI.S,c=EdModel.findClip(S.p,S.sel).c;EdUI.edit(()=>{c.filter={id:'vivid',k:60};c.speed=1.5;});}")
    ev("()=>{const S=EdUI.S,c=EdModel.findClip(S.p,S.sel).c;EdUI.edit(()=>{c.tf.s=1.2;});}")
    ev("()=>{window.__mp=Ed42UI.stopRecording();}"); pg.wait_for_selector(".mcard input.txt"); pg.fill(".mcard input.txt","Punchy"); pg.keyboard.press("Enter")
    mac=ev("window.__mp"); ok(mac and len(mac['steps'])==1 and mac['name']=='Punchy', f"macro recorded as one step ({mac and len(mac['steps'])})")
    ok(len(ev("JSON.parse(localStorage.getItem('genesis.macros')||'[]')"))==1, "macro is kept on the device")
    ev("()=>{const S=EdUI.S;const m=EdModel.mainTrack(S.p);const t=EdModel.addClip(S.p,EdModel.baseClip({type:'image',assetId:Object.keys(S.p.assets)[0],dur:2}));S.sel=t.id;S.multi=[];window.__tid=t.id;}")
    ev("()=>{const m=JSON.parse(localStorage.getItem('genesis.macros'))[0];Ed42UI.applyMacro(m);}")
    r=ev("()=>{const c=EdModel.findClip(EdUI.S.p,window.__tid).c;return [c.filter.id,c.speed,c.tf.s]}"); ok(r==['vivid',1.5,1.2], f"macro applied to another clip {r}")
    # ---- B15 variants
    ev("Ed42UI.openVariants()"); pg.wait_for_selector("[data-ctl='variants']"); pg.click("[data-act='variant-add']:has-text('16:9')"); ok(ev("!!EdUI.S.p.variants['16:9']"), "a 16:9 variant is added")
    pg.click("[data-act='variant-layout']"); pg.wait_for_selector("[data-ctl='variant-preview']"); pg.wait_for_timeout(800)
    ok(ev("document.querySelector(\"[data-ctl='variant-preview']\").width")>100, "variant preview is drawn")
    ev("()=>{const i=document.querySelector(\"[data-ctl='variant-controls'] input[data-f='s']\");i.value=0.5;i.dispatchEvent(new Event('input',{bubbles:true}));}"); pg.wait_for_timeout(500)
    ok(ev("()=>{const o=EdUI.S.p.variants['16:9'].ov;return Object.values(o).some(x=>x.tf&&x.tf.s===0.5)}"), "moving a slider stores the layout for that shape only")
    ok(ev("()=>{const q=Ed42V.variantProject(EdUI.S.p,'16:9');return q.ratio==='16:9'&&EdUI.S.p.ratio==='9:16'}"), "the main edit keeps its own ratio")
    ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # ---- B05 transfer
    ev("Ed42UI.openTransfer()"); pg.wait_for_selector("[data-ctl='transfer']")
    with pg.expect_download() as d1: pg.click("[data-act='xfer-otio']")
    t=json.load(open(d1.value.path())); ok(t['OTIO_SCHEMA'].startswith('Timeline') and len(t['tracks']['children'])>=2, "OpenTimelineIO file downloads")
    with pg.expect_download() as d2: pg.click("[data-act='xfer-fcpxml']")
    x=open(d2.value.path()).read(); ok(x.startswith('<?xml') and '<fcpxml version="1.9">' in x, "Final Cut XML downloads")
    with pg.expect_download() as d3: pg.click("[data-act='xfer-open']")
    gp=os.path.join(tmp,"p.genesis.json"); d3.value.save_as(gp); pj=json.load(open(gp)); ok(pj['format']=='genesis-open-project' and len(pj['project']['tracks'])>=2, "open project file downloads")
    name0=ev("EdUI.S.p.name"); pid0=ev("EdUI.S.p.id")
    pg.set_input_files("[data-ctl='import-file']", gp); pg.wait_for_timeout(2500)
    ok(ev("EdUI.S.p && EdUI.S.p.id")!=pid0 and ev("EdUI.S.p.name")==name0, "the open project file opens as a new project")
    ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # ---- B24 platform loudness through the real export mix
    r=ev("""async()=>{const S=EdUI.S;S.p.lufs='-14';S.p.tp=-1;S.p.lp='youtube';const b=await EdExport.mixAudio(S.eng,EdModel.duration(S.p));
      const ch=[];for(let i=0;i<b.numberOfChannels;i++)ch.push(b.getChannelData(i));return {lufs:GenesisLoudness.measure(ch,b.sampleRate),tp:GenesisTruePeak.truePeakDb(ch),res:b.loudnessResult&&b.loudnessResult.reached}}""")
    ok(abs(r['lufs']+14)<=1 and r['tp']<=-0.9, f"export mix for YouTube: {r['lufs']:.2f} LUFS, {r['tp']:.2f} dBTP")
    # ---- B13 version compare and branches
    ev("EdExtras.openHistory && 0")
    v=ev("""async()=>{const a=await EdExtras.saveVersion('First cut',false);EdUI.edit(()=>{const c=EdModel.mainTrack(EdUI.S.p).clips[0];c.dur=Math.max(0.5,c.dur-1);EdModel.tidy(EdUI.S.p);c.filter={id:'vivid',k:50};});const b=await EdExtras.saveVersion('Tighter',false);return [!!a,!!b,!!(a&&a.thumb)]}""")
    ok(v[0] and v[1], "two versions saved"); ok(v[2], "a version keeps a small picture of the frame")
    ev("EdExtras.openHistory()"); pg.wait_for_selector(".vrow[data-vid]")
    pg.locator(".vrow[data-vid] [data-act='compare']").nth(0).click(); pg.locator(".vrow[data-vid] [data-act='compare']").nth(1).click()
    pg.wait_for_selector("[data-ctl='compare-diff']"); pg.wait_for_timeout(2500)
    ok(pg.locator("[data-ctl='compare-diff'] .vrow").count()>=1, "compare lists what changed"); ok(pg.locator(".cmpstrip canvas").count()==10, f"compare draws 5 frames per version ({pg.locator('.cmpstrip canvas').count()})")
    ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    ev("EdExtras.openHistory()"); pg.wait_for_selector(".vrow[data-vid]"); pg.locator(".vrow[data-vid] [data-act='branch']").last.click(); pg.wait_for_selector(".mcard input.txt"); pg.fill(".mcard input.txt","Alt cut"); pg.keyboard.press("Enter"); pg.wait_for_timeout(1200)
    ok(ev("EdUI.S.p.branch")=="Alt cut", "branching starts a named branch")
    ev("EdExtras.saveVersion('On the branch',false)"); pg.wait_for_timeout(500); ev("EdExtras.openHistory()"); pg.wait_for_selector("[data-ctl='branches'] [data-branch]")
    ok(pg.locator("[data-ctl='branches'] [data-branch]").count()==2, "history shows both branches")
    ev("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    br.close()
print("FAILED: "+"; ".join(errs) if errs else "ALL PASS"); raise SystemExit(1 if errs else 0)
