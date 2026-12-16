"""Step 2.14 in the page, checked by pixels: easing, direction, overlay-track transitions, sound, favourites; old transitions unchanged.
Serve genesis/ on :8765. The old engine (before 2.14) is passed in with OLD_ENGINE=/path/to/engine.js to prove default transitions are unchanged."""
import os
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
with sync_playwright() as p:
    br=p.chromium.launch(args=["--no-sandbox"]); ctx=br.new_context(service_workers="block", viewport={"width":390,"height":844}, has_touch=True); pg=ctx.new_page(); pg.set_default_timeout(90000)
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    old=os.environ.get("OLD_ENGINE")
    if old: pg.route("**/old-engine.js", lambda r: r.fulfill(content_type="text/javascript", body=open(old).read()))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload()
    pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    ev=pg.evaluate
    # three solid pictures: green main clip, red and blue overlay clips
    ev("""async()=>{const mk=async(c)=>{const cv=document.createElement('canvas');cv.width=360;cv.height=640;const x=cv.getContext('2d');x.fillStyle=c;x.fillRect(0,0,360,640);return await new Promise(r=>cv.toBlob(r,'image/png'));};
      await EdUI.importBlobs([{blob:await mk('#00cc00'),name:'green.png'},{blob:await mk('#d02020'),name:'red.png'}]);
      await EdUI.importBlobs([{blob:await mk('#2020d0'),name:'blue.png'}],{overlay:true});await EdUI.importBlobs([{blob:await mk('#d0d020'),name:'yellow.png'}],{overlay:true});}""")
    pg.wait_for_timeout(1200)
    ev("""()=>{const M=EdModel,p=EdUI.S.p,all=p.tracks.flatMap(t=>t.clips),by=(n)=>all.find(c=>p.assets[c.assetId]&&p.assets[c.assetId].name===n);
      window.__c={g:by('green.png'),r:by('red.png'),b:by('blue.png'),y:by('yellow.png')};
      const o=window.__c;o.b.start=4;o.b.dur=2;o.y.start=6;o.y.dur=2; /* blue and yellow touch at 6 on an overlay track; main: green 0-3, red 3-6 */
      const tb=M.findClip(p,o.b.id).tr,ty=M.findClip(p,o.y.id).tr; if(tb!==ty){ty.clips=ty.clips.filter(c=>c!==o.y);tb.clips.push(o.y);} EdUI.S.eng.refresh&&EdUI.S.eng.refresh();}""")
    ok(ev("()=>{const o=window.__c;return !!(o.g&&o.r&&o.b&&o.y)}"),"four clips set up")
    # ---------- A. default transitions draw exactly as before ----------
    if old:
        pg.add_script_tag(url="/old-engine.js") if False else None
        res=ev("""async()=>{const txt=await (await fetch('/old-engine.js')).text();const F=Object.create(window);new Function('window','globalThis','self',txt.replace(/\\}\\)\\(typeof window[^;]*;\\s*$/,'})(window);'))(F,F,window);
          const Old=F.EdEngine,New=EdUI.S.eng.constructor,types=EdModel.TRANSITIONS.map(t=>t.id),bad=[];
          const mk=(E)=>{const cv=document.createElement('canvas');cv.width=96;cv.height=160;const e=new E(cv);e.w=96;e.h=160;e._dt=1;return e;};
          const lay=(w,h,k)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,k?'#2a6':'#c33');g.addColorStop(1,k?'#36f':'#fd3');x.fillStyle=g;x.fillRect(0,0,w,h);x.fillStyle=k?'#fff':'#000';x.fillRect(w*0.2,h*0.3,w*0.3,h*0.2);return {cv,x};};
          const eo=mk(Old),en=mk(New);let n=0;
          for(const t of types)for(const p of [0.15,0.5,0.85]){const A=lay(96,160,0),B=lay(96,160,1);for(const e of [eo,en]){e.x.setTransform(1,0,0,1,0,0);e.x.globalAlpha=1;e.x.filter='none';e.x.fillStyle='#000';e.x.fillRect(0,0,96,160);}
            eo._trans(t,p,A,B);en._trans(t,p,A,B);const a=eo.x.getImageData(0,0,96,160).data,b=en.x.getImageData(0,0,96,160).data;let d=0;for(let i=0;i<a.length;i++)d=Math.max(d,Math.abs(a[i]-b[i]));n++;if(d>0)bad.push(t+'@'+p+' diff '+d);}
          return {n,bad};}""")
        ok(res["n"]==45 and not res["bad"],"all 15 built-in transitions x3 times draw pixel-identical to before 2.14 "+str(res["bad"][:3]))
    # ---------- B. direction and easing, drawn by the real engine ----------
    R=ev("""()=>{const e=EdUI.S.eng,w=e.w,h=e.h;const L=(c)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');x.fillStyle=c;x.fillRect(0,0,w,h);return {cv,x};};
      const A=L('#ff0000'),B=L('#0000ff');const at=(type,p,tr,ov,pts)=>{e._dt=1;e.x.setTransform(1,0,0,1,0,0);e.x.globalAlpha=1;e.x.filter='none';e.x.fillStyle='#000';e.x.fillRect(0,0,w,h);e._trans(type,p,A,B,tr,ov);
        return pts.map(([fx,fy])=>Array.from(e.x.getImageData(Math.floor(w*fx),Math.floor(h*fy),1,1).data).slice(0,3));};
      const isB=(c)=>c[2]>200&&c[0]<60,isA=(c)=>c[0]>200&&c[2]<60,out={};const lin={ease:'linear'};
      const w4=(d)=>at('wipe',0.5,{type:'wipe',ease:'linear',dir:d},false,[[.25,.3],[.75,.3],[.3,.25],[.3,.75]]);
      out.wr=w4('r').map(isB);out.wl=w4('l').map(isB);out.wd=w4('d').map(isB);out.wu=w4('u').map(isB);
      const s=at('slideL',0.5,{type:'slideL',ease:'linear',dir:'r'},false,[[.25,.5],[.75,.5]]);out.slide=[isB(s[0]),isA(s[1])];
      const s2=at('slideL',0.5,{type:'slideL',ease:'linear'},false,[[.25,.5],[.75,.5]]);out.slideDefault=[isA(s2[0]),isB(s2[1])];
      const ci=at('circle',0.2,{type:'circle',ease:'linear',dir:'in'},false,[[.5,.5],[.02,.02]]),co=at('circle',0.2,{type:'circle',ease:'linear',dir:'out'},false,[[.5,.5],[.02,.02]]);out.circleIn=[isA(ci[0]),isB(ci[1])];out.circleOut=[isB(co[0]),isA(co[1])];
      const zz=at('zigzag',0.5,{type:'zigzag',ease:'linear',dir:'u'},false,[[.5,.9],[.5,.1]]);out.zig=[isB(zz[0]),isA(zz[1])];
      const dflt=at('fade',0.5,null,false,[[.5,.5]])[0],slow=at('fade',0.5,{type:'fade',ease:'in'},false,[[.5,.5]])[0],hold=at('fade',0.5,{type:'fade',ease:'hold'},false,[[.5,.5]])[0],lin_=at('fade',0.5,{type:'fade',ease:'linear'},false,[[.5,.5]])[0];
      out.dflt=dflt;out.slow=slow;out.hold=hold;out.lin=lin_;
      const bk=[];for(let p=0.05;p<1;p+=0.1){bk.push(at('fade',p,{type:'fade',ease:'back'},false,[[.5,.5]])[0]);}out.backOk=bk.every(c=>c.every(v=>v>=0&&v<=255))&&bk[8][2]>150;
      const ovl=at('fade',0.5,{type:'fade',ease:'linear'},true,[[.5,.5]])[0];out.ovl=ovl;return out;}""")
    ok(R["wr"]==[True,False,True,True] and R["wl"]==[False,True,False,False] and R["wd"]==[True,True,True,False] and R["wu"]==[False,False,False,True],"wipe reveals from the chosen side (r, l, d, u) "+str([R['wr'],R['wl'],R['wd'],R['wu']]))
    ok(R["slide"]==[True,True],"slide with direction right: new picture enters from the left")
    ok(R["slideDefault"]==[True,True],"slide left with no direction set still enters from the right")
    ok(R["circleIn"]==[True,True] and R["circleOut"]==[True,True],"circle opens or closes by direction")
    ok(R["zig"]==[True,True],"zigzag wipe moving up fills from the bottom")
    ok(abs(R["dflt"][0]-128)<8 and abs(R["lin"][0]-128)<8,"no easing = smooth curve = half way at the middle "+str(R["dflt"]))
    ok(R["slow"][0]>200 and R["slow"][2]<60,"ease-in is still mostly the old picture at the middle "+str(R["slow"]))
    ok(R["hold"][0]>240 and R["hold"][2]<15,"hold shows the old picture until the end "+str(R["hold"]))
    ok(R["backOk"],"overshoot easing never leaves 0..255 and ends on the new picture")
    ok(abs(R["ovl"][0]-128)<10 and abs(R["ovl"][2]-128)<10,"overlay dissolve cross-fades both pictures "+str(R["ovl"]))
    # ---------- C. overlay transition through the real plan, draw and timeline ----------
    pg.evaluate("()=>{EdUI.S.eng.pause()}")
    def purple(t): return ev("""async(t)=>{const e=EdUI.S.eng;e.pause();e.t=t;await e.renderAt(t);const d=e.cv.getContext('2d').getImageData(0,0,e.cv.width,e.cv.height).data;let n=0,b=0,y=0;for(let i=0;i<d.length;i+=4){if(d[i]>60&&d[i+2]>60&&d[i+1]<140&&d[i]<220&&d[i+2]<220)n++;if(d[i+2]>150&&d[i]<80&&d[i+1]<80)b++;if(d[i]>180&&d[i+1]>180&&d[i+2]<80)y++;}return {mix:n,blue:b,yellow:y};}""",t)
    ev("()=>{const o=window.__c;o.y.tr={type:'fade',dur:1,ease:'linear'};EdUI.changed&&EdUI.changed();}")
    ok(ev("()=>!!EdModel.trPrev(EdUI.S.p,window.__c.y)"),"overlay clip touching the one before it can take a transition")
    a=purple(5.0); b=purple(6.0); c=purple(7.0)
    ok(a["blue"]>500 and a["mix"]==0 and a["yellow"]==0,"before the window: blue only "+str(a))
    ok(b["mix"]>500,"at the cut: blue and yellow are mixed "+str(b))
    ok(c["yellow"]>500 and c["mix"]==0,"after the window: yellow only "+str(c))
    ev("()=>{window.__c.y.tr=null}"); b2=purple(6.0); ok(b2["mix"]==0,"transition removed: no mixing at the cut")
    ev("()=>{window.__c.y.tr={type:'fade',dur:1,ease:'linear'};EdUI.S.sel=window.__c.y.id;EdUI.renderTimeline();}"); pg.wait_for_timeout(300)
    ok(ev("()=>!!document.querySelector('.clip[data-id=\"'+window.__c.y.id+'\"] .trb')"),"timeline shows the transition button on the overlay clip")
    ev("()=>{window.__c.y.start=6.5;EdUI.renderTimeline();}"); pg.wait_for_timeout(200)
    ok(ev("()=>!EdModel.trPrev(EdUI.S.p,window.__c.y)")and not ev("()=>!!document.querySelector('.clip[data-id=\"'+window.__c.y.id+'\"] .trb')"),"a gap between overlay clips: no transition offered")
    ev("()=>{window.__c.y.start=6;window.__c.y.tr=null;EdUI.renderTimeline();}")
    # ---------- D. the panel: easing, direction, favourites, sound ----------
    ev("()=>{const o=window.__c;EdUI.S.sel=o.r.id;EdUI.S.eng.pause();EdUI.S.eng.t=3.5;o.r.tr={type:'wipe',dur:1};if(EdUI.S.tool!=='transition')EdUI.openTool('transition');else EdUI.renderSheet();}"); pg.wait_for_timeout(500)
    ok(pg.locator("[data-ctl=ease] .chip").count()==9,"easing row: Default + 8 curves")
    ok(pg.locator("[data-ctl=dir] .chip").count()==4,"direction row for wipe has 4 choices")
    pg.locator("[data-ctl=dir] .chip:has-text('Left')").first.evaluate("e=>e.click()"); pg.wait_for_timeout(300)
    ok(ev("()=>window.__c.r.tr.dir")=="l","picking a direction is stored on the transition")
    pg.locator("[data-ctl=ease] .chip:has-text('Bounce')").first.evaluate("e=>e.click()"); pg.wait_for_timeout(300)
    ok(ev("()=>window.__c.r.tr.ease")=="bounce","picking an easing is stored")
    pg.locator("[data-ctl=ease] .chip:has-text('Default')").first.evaluate("e=>e.click()"); pg.wait_for_timeout(300)
    ok(ev("()=>'ease' in window.__c.r.tr")==False,"Default removes the easing again")
    pg.evaluate("()=>{EdUI.S.eng.pause()}"); pg.locator(".tile.trt[data-tr=circle]").first.evaluate("e=>e.click()"); pg.wait_for_timeout(300)
    ok(ev("()=>[window.__c.r.tr.type,window.__c.r.tr.dir||null]")==["circle",None],"a new type keeps easing, drops the old direction")
    ev("()=>{EdUI.S.eng.pause()}")
    ok(pg.locator("[data-ctl=dir] .chip").count()==2,"circle has two directions")
    pg.locator("[data-tr=circle]").first.locator("xpath=following-sibling::button[contains(@class,'fav')]").first.evaluate("e=>e.click()"); pg.wait_for_timeout(400)
    ok(ev("()=>JSON.parse(localStorage.getItem('genesis.fav.tr')||'[]')")==["circle"],"star on a built-in transition is saved with the library favourites")
    ok(pg.locator("[data-lib=tr-favs] [data-tr=circle]").count()==1,"favourites strip shows it")
    ev("()=>{localStorage.setItem('genesis.fav.tr',JSON.stringify(['circle','gl.Accordion']));EdUI.renderSheet();}"); pg.wait_for_timeout(500)
    ok(pg.locator("[data-lib=tr-favs] .tile").count()==2,"library favourite also shows in the strip")
    pg.locator("[data-lib=tr-favs] [data-tr='gl.Accordion']").first.evaluate("e=>e.click()"); pg.wait_for_timeout(300)
    ok(ev("()=>window.__c.r.tr.type")=="gl.Accordion","tapping a favourite applies it")
    ev("()=>{EdUI.S.eng.pause();localStorage.removeItem('genesis.fav.tr');window.__c.r.tr={type:'fade',dur:1};EdUI.renderSheet();}"); pg.wait_for_timeout(500)
    # sound
    pg.wait_for_selector("[data-lib=tr-sounds] [data-act=snd-use]")
    n0=ev("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='audio').length")
    pg.locator("[data-lib=tr-sounds] [data-act=snd-use]").first.evaluate("e=>e.click()"); pg.wait_for_function("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).some(c=>c.trFor===window.__c.r.id)"); pg.wait_for_timeout(500)
    r=ev("()=>{const o=window.__c.r,l=EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.trFor===o.id);return {n:l.length,snd:!!o.tr.snd,type:l[0]&&l[0].type,start:l[0]&&l[0].start,cut:o.start,tool:EdUI.S.tool,sel:EdUI.S.sel===o.id}}")
    ok(r["n"]==1 and r["snd"] and r["type"]=="audio","choosing a sound adds one linked audio clip and records it on the transition "+str(r))
    ok(abs(r["start"]-r["cut"])<=1.0 and r["start"]<=r["cut"],"the sound starts at or just before the cut")
    ok(r["tool"]=="transition" and r["sel"],"panel and selection stay on the transition")
    pg.locator("[data-lib=tr-sounds] [data-act=snd-use]").nth(1).evaluate("e=>e.click()"); pg.wait_for_timeout(1500)
    ok(ev("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.trFor===window.__c.r.id).length")==1,"choosing another sound swaps it, not stacks it")
    pg.locator("[data-act=snd-remove]").first.evaluate("e=>e.click()"); pg.wait_for_timeout(400)
    ok(ev("()=>[EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.trFor===window.__c.r.id).length,!!window.__c.r.tr.snd]")==[0,False],"Remove sound deletes the clip and the note")
    pg.locator("[data-lib=tr-sounds] [data-act=snd-use]").first.evaluate("e=>e.click()"); pg.wait_for_function("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).some(c=>c.trFor===window.__c.r.id)"); pg.wait_for_timeout(400)
    pg.locator(".tile.trt[data-tr='']").first.evaluate("e=>e.click()"); pg.wait_for_timeout(400)
    ok(ev("()=>[!!window.__c.r.tr,EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.trFor===window.__c.r.id).length]")==[False,0],"removing the transition removes its sound")
    pg.evaluate("document.getElementById('btnUndo').click()"); pg.wait_for_timeout(500)
    ok(ev("()=>{const o=EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.id===window.__c.r.id);return !!(o&&o.tr)}"),"undo brings the transition back")
    br.close()
print("FAILED" if errs else "all passed"); raise SystemExit(1 if errs else 0)
