"""Step 2.11: the audio chain rendered offline in the browser and measured, then the panel. Serve genesis/ on :8765."""
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
RENDER="""async([clip,hz])=>{const SR=48000,oc=new OfflineAudioContext(2,SR*2,SR),e=EdUI.S.eng;await e._gateInit(oc);const o=oc.createOscillator();o.frequency.value=hz;const src=oc.createGain();src.gain.value=0.2;o.connect(src);
const g=oc.createGain(),ch=e._eqChain(oc,src,g);e._eqApply(ch,Object.assign({eq:null},clip));g.connect(oc.destination);o.start(0);o.stop(1);const b=await oc.startRendering(),L=b.getChannelData(0),R=b.getChannelData(1);
const rms=(d,a,z)=>{let s=0;for(let i=a*SR|0;i<(z*SR|0);i++)s+=d[i]*d[i];return Math.sqrt(s/((z-a)*SR))};let zc=0;for(let i=SR*.3|0;i<SR*.8;i++)if(L[i-1]<0&&L[i]>=0)zc++;return {l:rms(L,.3,.8),r:rms(R,.3,.8),tail:rms(L,1.1,1.5),hz:zc*2}}"""
with sync_playwright() as p:
    br=p.chromium.launch(args=["--no-sandbox"]); pg=br.new_context(service_workers="block", viewport={"width":390,"height":844}).new_page(); pg.set_default_timeout(40000)
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload()
    pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    r=lambda c,hz=440: pg.evaluate(RENDER,[c,hz])
    flat=r({}); ok(flat['l']>0.1 and abs(flat['hz']-440)<6 and flat['tail']<0.005,"flat chain passes the tone %s"%flat)
    q=r({'eq10':[0,0,0,0,0,-12,0,0,0,0]},1000); ok(q['l']<r({},1000)['l']*0.45,"10-band EQ cuts 1 kHz")
    up=r({'pitch':12}); ok(abs(up['hz']-880)<60,"pitch +12 doubles the frequency %d"%up['hz'])
    ok(r({'voice':'deep'})['hz']<400,"a pitched voice preset lowers the tone")
    d0,d1=r({},8000)['l'],r({'deess':1},8000)['l']; ok(d1<d0*0.7,"de-esser lowers 8 kHz %.3f -> %.3f"%(d0,d1))
    ok(abs(r({'deess':1})['l']-flat['l'])<flat['l']*0.1,"de-esser leaves 440 Hz")
    rv=r({'reverb':1})['tail']; ok(rv>flat['tail']*3,"reverb leaves a tail %.4f vs %.4f"%(rv,flat['tail']))
    pn=r({'pan':1}); ok(pn['r']>0.1 and pn['l']<0.01,"pan goes right %s"%pn)
    ok(pg.evaluate("EdModel.VOICES.length")>=31,"30+ voices")
    ok(abs(pg.evaluate("EdUI.S.eng._gain({start:0,dur:4,fadeIn:2,fadeOut:0,fadeCurve:'slow',vol:1,v:1,kf:{},tf:{},type:'audio',id:'z'},1)")-0.25)<0.05,"slow fade is 25% at half way")
    br.close()
print(errs); raise SystemExit(1 if errs else 0)
