// Genesis main Home responsive and behaviour audit.
// Runs the real authenticated Home with an explicit local guest session; it does not seed projects or recordings.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PW_LIB || 'playwright');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'artifacts', 'home-ui');
fs.mkdirSync(out, { recursive: true });
const MIME = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml',
  '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'
};
const server = http.createServer((req,res)=>{
  let pathname;
  try { pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname); }
  catch (_) { res.writeHead(400); return res.end('Bad URL'); }
  if(pathname==='/') pathname='/home.html';
  const file=path.resolve(root,'.'+pathname);
  if((file!==root&&!file.startsWith(root+path.sep))||!fs.existsSync(file)||fs.statSync(file).isDirectory()){
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200,{
    'Content-Type':MIME[path.extname(file).toLowerCase()]||'application/octet-stream',
    'Cross-Origin-Opener-Policy':'same-origin',
    'Cross-Origin-Embedder-Policy':'credentialless',
    'Cache-Control':'no-store'
  });
  fs.createReadStream(file).pipe(res);
});
const VIEWS=[
  {name:'phone-narrow',width:320,height:720,mobile:true,mode:'dark'},
  {name:'phone',width:390,height:844,mobile:true,mode:'dark'},
  {name:'phone-wide',width:414,height:896,mobile:true,mode:'dark'},
  {name:'tablet',width:768,height:1024,mobile:false,mode:'dark'},
  {name:'tablet-large',width:820,height:1180,mobile:false,mode:'dark'},
  {name:'laptop',width:1024,height:768,mobile:false,mode:'dark'},
  {name:'desktop',width:1440,height:900,mobile:false,mode:'dark'},
  {name:'desktop-light',width:1440,height:900,mobile:false,mode:'light'}
];
const failures=[];
function check(ok,label,detail){
  if(!ok) failures.push({label,detail:detail===undefined?null:detail});
  console.log((ok?'PASS ':'FAIL ')+label+(detail===undefined?'':' '+JSON.stringify(detail)));
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({
    ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']
  });
  const report={generatedAt:new Date().toISOString(),views:{},failures};
  try{
    for(const view of VIEWS){
      const context=await browser.newContext({
        viewport:{width:view.width,height:view.height},
        serviceWorkers:'block',
        hasTouch:view.mobile,
        isMobile:view.mobile,
        reducedMotion:'reduce'
      });
      const page=await context.newPage();
      const pageErrors=[];
      page.on('pageerror',e=>pageErrors.push(e.message));
      try{
        await page.addInitScript((mode)=>{
          localStorage.setItem('vs_guest','1');
          localStorage.setItem('g_onboarded','1');
          localStorage.setItem('genesis.appearance.v1',JSON.stringify({mode,accent:'amber',style:'atelier',density:'creator'}));
        },view.mode);
        await page.goto(base+'/home.html',{waitUntil:'domcontentloaded',timeout:60000});
        await page.waitForFunction(()=>{
          const home=document.querySelector('#home')||document.querySelector('.hx');
          return !!(window.VS&&home&&document.querySelector('#hxPicks .hx-pick')&&document.querySelector('#ctaStudio'));
        },null,{timeout:45000});
        await page.waitForFunction(()=>!!document.querySelector('#nav-root .u-tabbar, #nav-root .u-rail'),null,{timeout:15000});
        await page.screenshot({path:path.join(out,view.name+'-home.png'),fullPage:false});
        const before=await page.evaluate(()=>{
          const rect=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height),display:getComputedStyle(e).display};};
          const links=[...document.querySelectorAll('#nav-root a')].map(a=>({label:a.textContent.trim(),href:a.getAttribute('href')}));
          return {
            width:innerWidth,
            horizontalOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
            main:rect('#mainContent'),
            hero:rect('.hx-hero2'),
            roomPreview:rect('.hx-card'),
            launch:rect('.hx-launch'),
            actionCards:document.querySelectorAll('.hx-new > a').length,
            projectPanel:rect('#creatorProjectsMount'),
            takesPanel:rect('.hx-takes-panel'),
            utility:rect('.hx-utility-section'),
            roomGallery:rect('.hx-rooms-section'),
            imageHref:document.querySelector('.hx-big--image')?.getAttribute('href'),
            editorHref:document.querySelector('.hx-big--editor')?.getAttribute('href'),
            libraryHref:document.querySelector('.hx-big--library')?.getAttribute('href'),
            navLinks:links,
            navMode:(()=>{const tab=document.querySelector('#nav-root .u-tabbar'),rail=document.querySelector('#nav-root .u-rail');return tab&&getComputedStyle(tab).display!=='none'?'mobile':rail&&getComputedStyle(rail).display!=='none'?'desktop':'missing';})(),
            craftStylesheet:[...document.querySelectorAll('link[rel=stylesheet]')].some(l=>l.getAttribute('href')?.endsWith('home-craft.css')),
            theme:document.documentElement.dataset.theme,
            roomButtons:document.querySelectorAll('#hxPicks .hx-pick').length,
            toolkitLinks:[...document.querySelectorAll('.hx-tools a')].map(a=>a.getAttribute('href')),
            roomCards:document.querySelectorAll('#envGallery .hx-room').length
          };
        });
        check(before.horizontalOverflow<=1,view.name+': no horizontal page overflow',before.horizontalOverflow);
        check(before.hero&&before.hero.width>0&&before.hero.height>0,view.name+': main creator hero is visible',before.hero);
        if(view.mobile) check(before.hero&&before.hero.height<=700,view.name+': Home hero stays compact enough for phone use',before.hero&&before.hero.height);
        if(view.width>=1200) check(before.hero&&before.hero.height<=650,view.name+': desktop hero keeps the next actions near the first screen',before.hero&&before.hero.height);
        check(before.roomPreview&&before.roomPreview.width>0,view.name+': live room selector is visible',before.roomPreview);
        check(before.actionCards===3,view.name+': three first-class creator destinations are present',before.actionCards);
        check(before.imageHref==='image.html',view.name+': Image Studio has its own home destination',before.imageHref);
        check(before.editorHref==='editor-pro.html'&&before.libraryHref==='library.html',view.name+': Editor and Library routes are preserved',{editor:before.editorHref,library:before.libraryHref});
        check(before.projectPanel&&before.takesPanel&&before.utility&&before.roomGallery,view.name+': project, takes, toolkit and room sections exist');
        check(before.roomButtons>=4,view.name+': real room chooser options are present',before.roomButtons);
        check(before.craftStylesheet,view.name+': full Home design system is linked',before.craftStylesheet);
        check(before.theme===view.mode,view.name+': requested appearance theme is respected',{expected:view.mode,actual:before.theme});
        check(before.navMode===(view.width<900?'mobile':'desktop'),view.name+': shared app navigation matches viewport',before.navMode);
        if(view.mobile){
          const touch=await page.locator('.hx-pick').first().evaluate(e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height};});
          check(touch.width>=48&&touch.height>=44,view.name+': room selector has usable touch target',touch);
        }
        await page.locator('#hxPicks .hx-pick[data-room="talkshow"]').click();
        const selected=await page.evaluate(()=>({
          pressed:document.querySelector('#hxPicks .hx-pick[data-room="talkshow"]')?.getAttribute('aria-pressed'),
          activeRoom:document.querySelector('#hxScenes .hx-scene.on')?.dataset.room,
          roomName:document.querySelector('#hxRoom')?.textContent,
          recordHref:document.querySelector('#ctaStudio')?.getAttribute('href')
        }));
        check(selected.pressed==='true'&&selected.activeRoom==='talkshow',view.name+': selecting a room updates the preview',selected);
        check(selected.roomName==='Talk show room'&&selected.recordHref?.includes('scene-premium-talkshow'),view.name+': selected room drives the Studio action',selected);
        await page.screenshot({path:path.join(out,view.name+'-talkshow.png'),fullPage:false});
        check(pageErrors.length===0,view.name+': no uncaught JavaScript errors',pageErrors.slice(0,8));
        report.views[view.name]={viewport:[view.width,view.height],metrics:before,selectedRoom:selected,pageErrors};
      }catch(error){
        failures.push({label:view.name+': Home browser journey completed',detail:error.message});
        console.error('FAIL '+view.name+' '+error.stack);
        report.views[view.name]={pageErrors,journeyError:error.message};
      }finally{await context.close();}
    }
  }finally{
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  console.log(failures.length?failures.length+' Home UI audit check(s) failed':'All Genesis main Home UI audit checks passed');
  process.exitCode=failures.length?1:0;
}
main().catch(error=>{console.error(error);server.close();process.exitCode=2;});
