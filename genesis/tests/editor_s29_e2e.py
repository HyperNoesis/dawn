"""Steps 2.9 and 2.10 in the page: every new text and caption control, checked by pixels, then a real export. Serve genesis/ on :8765."""
import sys, glob
from playwright.sync_api import sync_playwright
errs=[]
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m)
    if not c: errs.append(m)
FONT=sys.argv[1] if len(sys.argv)>1 else (glob.glob('/usr/share/fonts/**/*.ttf',recursive=True) or [None])[0]
COUNT="""async([t,kind])=>{const e=EdUI.S.eng;e.pause();e.t=t;await e.renderAt(t);const cv=e.cv,d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let n=0;
for(let i=0;i<d.length;i+=4){const r=d[i],g=d[i+1],b=d[i+2];if(kind==='yellow'?(r>200&&g>170&&b<90):kind==='red'?(r>150&&g<90&&b<130):kind==='cyan'?(r<90&&g>190&&b>200):kind==='white'?(r>230&&g>230&&b>230):(r+g+b>60))n++;}return n}"""
with sync_playwright() as p:
    br=p.chromium.launch(args=["--no-sandbox"]); pg=br.new_context(service_workers="block", viewport={"width":390,"height":844}).new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(content_type="text/javascript", body="window.VS=window.VS||{};window.VS.config={};"))
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE "+m.text) if m.type=="error" and "404" not in m.text else None)
    pg.goto("http://localhost:8765/editor-pro.html"); pg.evaluate("localStorage.setItem('g_onboarded','1')"); pg.reload(); 
    try: pg.wait_for_selector(".pcard.new")
    except Exception: print(errs); raise
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])")
    ev=pg.evaluate
    px=lambda t,k: ev(COUNT,[t,k])
    clip="EdUI.S.p.tracks.flatMap(t=>t.clips).find(c=>c.id===EdUI.S.sel)"
    def reopen(sub):
        ev("(s)=>{if(EdUI.S.tool!=='text')EdUI.openTool('text');EdUI.S.sub=s;EdUI.renderSheet()}",sub); pg.wait_for_timeout(150)
    def reset(text="HELLO BIG WORLD", size=44):
        ev("([s,z])=>{const M=EdModel,p=EdUI.S.p;p.tracks.forEach(t=>t.clips=[]);const c=M.textClip(0,s,{size:z,bold:true,color:'#ffffff'});c.dur=6;c.aIn='none';c.aOut='none';c.tf.y=0;M.addClip(p,c);EdUI.S.sel=c.id;EdUI.S.eng.t=1}",[text,size]); reopen('style')
    reset(); base_w=px(1,'white'); base=px(1,'lit'); ok(base_w>200,"plain text draws (%d)"%base_w)
    pg.click("[data-act=grad]"); pg.wait_for_timeout(150); ok(px(1,'red')>30,"gradient reaches the second colour")
    reset(); pg.click("[data-act=add-outline]"); pg.wait_for_timeout(150); pg.click("[data-act=add-outline]"); pg.wait_for_timeout(150); ok(px(1,'red')>100,"second extra outline drawn outside the first")
    reset("CURVED TEXT LINE",34)
    top="""async()=>{const e=EdUI.S.eng;await e.renderAt(1);const cv=e.cv,d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;const col=(x0,x1)=>{for(let y=0;y<cv.height;y++)for(let x=x0;x<x1;x++){const i=(y*cv.width+x)*4;if(d[i]>230&&d[i+1]>230&&d[i+2]>230)return y}return -1};const w=cv.width;return [col(0,w*.25|0),col(w*.45|0,w*.55|0)]}"""
    flat=ev(top); ev("()=>{"+clip+".text.curve=60}"); arc=ev(top); ok(arc[0]-arc[1] > flat[0]-flat[1]+10,"curve lifts the middle above the ends %s -> %s"%(flat,arc))
    for kind in ['speech','thought','shout','banner']:
        reset("HI",40); pg.click("[data-box=s29] .chip:text-is('%s')"%kind.capitalize()); pg.wait_for_timeout(150)
        ok(px(1,'lit')>3000 and ev(clip+".text.color")=='#111111',kind+" bubble drawn with dark text")
    reset(); pg.click("[data-unit='1']"); pg.click("[data-act=span-mark]"); pg.wait_for_timeout(150)
    sp=ev(clip+".text.spans"); ok(sp and sp[0]['a']==5 and sp[0]['b']==8 and sp[0]['mark'],"second word gets the highlight box %s"%sp)
    ev("()=>{const c="+clip+";c.text.spans=[{a:5,b:8,color:'#00E5FF'}]}"); ok(px(1,'cyan')>30,"one word takes its own colour")
    pg.click("[data-box=spans] .chip:text-is('Letters')"); pg.wait_for_timeout(150); ok(pg.locator("[data-unit]").count()==13,"letter mode lists 13 letters")
    reset(); pg.click("[data-act=kara]"); pg.wait_for_timeout(150)
    a,b,c=px(0.05,'yellow'),px(2.5,'yellow'),px(5.9,'yellow'); ok(a<b<c and c>100,"karaoke sweep grows %d < %d < %d"%(a,b,c))
    # eyedropper
    reset("DROP",60); pg.click("[data-box=s29] >> xpath=.. >> [data-act=eyedrop]"); pg.wait_for_timeout(100)
    bx=pg.locator("#cv").bounding_box(); pg.mouse.click(bx['x']+4,bx['y']+4); pg.wait_for_timeout(200)
    col=ev(clip+".text.color"); ok(col!='#ffffff' and col.startswith('#'),"eyedropper takes the colour tapped on the video: "+col)
    # font favourite + own font
    reset(); reopen('style'); name=pg.locator("[data-favfont]").first.get_attribute('data-favfont'); pg.locator("[data-favfont]").first.click(); pg.click("[data-cat=fav]"); ok(pg.locator("[data-font]").count()==1 and pg.locator("[data-font='%s']"%name).count()==1,"favourite font listed: "+name)
    pg.click("[data-cat=mine]")
    with pg.expect_file_chooser() as fc: pg.click("[data-act=import-font]")
    fc.value.set_files(FONT); pg.wait_for_timeout(800)
    f=ev(clip+".text.font"); ok(f.startswith('"UF font_'),"own font applied: "+f); ok(ev("Object.values(EdUI.S.p.assets).filter(a=>a.kind==='font').length")==1,"font saved with the project")
    ok(px(1,'white')>200,"own font draws")
    # live graphics
    ev("()=>{EdUI.S.p.tracks.forEach(t=>t.clips=[]);EdUI.S.sel=null;EdUI.S.eng.t=0}")
    reopen('text'); pg.click("[data-gfxadd=countdown]"); pg.wait_for_timeout(200)
    shot=lambda t: ev("async(t)=>{const e=EdUI.S.eng;e.pause();e.t=t;await e.renderAt(t);return e.cv.toDataURL()}",t)
    ok(shot(0.2)!=shot(1.2),"countdown changes each second")
    ev("()=>{EdUI.S.p.tracks.forEach(t=>t.clips=[]);EdUI.S.sel=null;EdUI.S.eng.t=0}"); reopen('text'); pg.click("[data-gfxadd=scoreboard]"); pg.wait_for_timeout(200)
    s0=shot(1); pg.fill("[data-gfx=as]","3"); pg.locator("[data-gfx=as]").dispatch_event('change'); pg.wait_for_timeout(200); ok(shot(1)!=s0,"score edit shows")
    ev("()=>{EdUI.S.p.tracks.forEach(t=>t.clips=[]);EdUI.S.sel=null;EdUI.S.eng.t=0}"); reopen('text'); pg.click("[data-gfxadd=ticker]"); pg.wait_for_timeout(200)
    ok(shot(2)!=shot(3) and px(3,'red')>2000,"ticker bar scrolls")
    # captions: keywords, translation (speech model stubbed), second-language file
    ev("""()=>{const M=EdModel,p=EdUI.S.p;p.tracks.forEach(t=>t.clips=[]);EdUI.S.sel=null;
      [['we made 500 dollars',0,2],['the elephant ran',2,4]].forEach(([s,a,b])=>{const c=M.textClip(a,s,{});EdCaptions.applyStyle(c,EdCaptions.styleOf('karaoke'));c.dur=b-a;c.cap='srt';M.addClip(p,c)});EdUI.openTool('captions')}""")
    pg.wait_for_selector("[data-act=cap-keywords]"); pg.click("[data-act=cap-keywords]"); pg.wait_for_timeout(200); ok(px(1.9,'yellow')>50,"keywords highlighted")
    with pg.expect_file_chooser() as fc: pg.click("[data-act=cap-second-srt]")
    fc.value.set_files([{"name":"fr.srt","mimeType":"text/plain","buffer":b"1\n00:00:00,000 --> 00:00:02,000\nnous avons gagne\n\n2\n00:00:02,000 --> 00:00:04,000\nl elephant a couru\n"}]); pg.wait_for_timeout(300)
    s2=ev("EdCaptionOps.list(EdUI.S.p).map(q=>q.c.text.str2)"); ok(s2==['nous avons gagne','l elephant a couru'],"second language paired by time %s"%s2)
    ok(px(1,'yellow')>0 and ev("async()=>{const e=EdUI.S.eng;await e.renderAt(1);return e.boxes[EdCaptionOps.list(EdUI.S.p)[0].c.id].h}")>0,"two-line caption draws")
    # export the whole thing
    n=ev("async()=>{const r=await EdExport.exportMp4(EdUI.S.eng,{long:640,fps:24,persist:false});const b=r&&(r.blob||r);return b&&b.size||-1}")
    ok(n>5000,"MP4 export with the new text (%s bytes)"%n)
    pg.screenshot(path='/tmp/s29.png')
    br.close()
print("ERRORS:",errs if errs else "none"); sys.exit(1 if errs else 0)
