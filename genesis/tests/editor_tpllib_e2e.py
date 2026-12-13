"""Text template library in the real editor: every template is applied and drawn at 9:16 and 16:9; text layers must stay on
screen and not overlap each other. Serve genesis/ on :8765."""
import sys
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, i=""):
    print(("PASS " if ok else "FAIL ") + n, i)
    if not ok: fails.append(n)
GEOM = """async(ratio)=>{const M=EdModel,S=EdUI.S,bad=[];S.eng.pause();await Promise.all(EdTplLib.all().flatMap(EdTplLib.fontsOf).map(EdText.load));
 S.p.ratio=ratio;S.eng.refresh();
 for(const tp of EdTplLib.all()){S.p.tracks=[S.p.tracks[0]];const cs=EdTplLib.clips(M,tp,0,ratio);cs.forEach(c=>M.addClip(S.p,c,{at:c.start}));
  const W0=S.eng.w/360;S.eng.boxes={};S.eng._draw(M.plan(S.p,2.2),2.2);const W=S.eng.w,H=S.eng.h;
  /* without a background the hit box is mostly padding, so shrink it to the letters */
  const b=cs.filter(c=>c.text).map(c=>{const q=S.eng.boxes[c.id];return q&&(c.text.bg?q:{cx:q.cx,cy:q.cy,w:q.w,h:q.h-c.text.size*W0*.5})});
  if(b.some(q=>!q)){bad.push(tp.id+' missing');continue}
  if(b.some(q=>q.cx-q.w/2<-W*.02||q.cx+q.w/2>W*1.02||q.cy-q.h/2<0||q.cy+q.h/2>H))bad.push(tp.id+' offscreen');
  for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++){const ox=Math.min(b[i].cx+b[i].w/2,b[j].cx+b[j].w/2)-Math.max(b[i].cx-b[i].w/2,b[j].cx-b[j].w/2),oy=Math.min(b[i].cy+b[i].h/2,b[j].cy+b[j].h/2)-Math.max(b[i].cy-b[i].h/2,b[j].cy-b[j].h/2);
   if(ox>2&&oy>Math.min(b[i].h,b[j].h)*.12&&tp.layout!=='quote'){bad.push(tp.id+' overlap');i=99;break}}}
 S.p.tracks=[S.p.tracks[0]];S.p.ratio='9:16';S.eng.refresh();return bad}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_context(service_workers="block", viewport={"width": 390, "height": 844}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new"); pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')")
    pg.wait_for_selector("#studio:not([hidden])")
    pg.evaluate("()=>EdUI.openTool('text')"); pg.wait_for_selector("[data-lib='templates'] .tile.tpl")
    pg.fill("[aria-label='Search templates']", "birthday"); pg.wait_for_timeout(600)
    check("search finds birthday templates", 0 < len(pg.query_selector_all("[data-lib='templates'] .tile.tpl")))
    pg.fill("[aria-label='Search templates']", ""); pg.wait_for_timeout(900)
    pg.query_selector("[data-lib='templates']").scroll_into_view_if_needed(); pg.screenshot(path="/tmp/media/tpl_panel.png")
    pg.click("[data-lib='templates'] .tile.tpl"); pg.wait_for_timeout(2200)
    n = pg.evaluate("()=>EdUI.S.p.tracks.flatMap(t=>t.clips).filter(c=>c.group).length")
    check("one tap adds grouped layers", n >= 2, n)
    pg.screenshot(path="/tmp/media/tpl_applied.png")
    pg.evaluate("()=>EdUI.closeTool()")
    for ratio in ("9:16", "16:9"):
        bad = pg.evaluate(GEOM, ratio)
        check("every template fits " + ratio, not bad, (len(bad), bad[:25]))
    check("no page errors", not errs, errs[:3])
    b.close()
print(len(fails), "failed"); sys.exit(1 if fails else 0)
