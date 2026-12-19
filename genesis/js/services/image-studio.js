(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const $ = (id) => document.getElementById(id);
  const STYLES = [
    {id:'photo',name:'Photo',add:'realistic photograph, natural light, authentic materials, crisp detail'},
    {id:'cinematic',name:'Cinematic',add:'cinematic composition, dramatic practical lighting, subtle film texture, deep atmosphere'},
    {id:'editorial',name:'Editorial',add:'premium editorial art direction, elegant composition, refined colour palette'},
    {id:'illustration',name:'Illustration',add:'high-quality digital illustration, intentional shapes, confident colour and clean edges'},
    {id:'3d',name:'3D',add:'premium 3D render, physically based materials, soft studio lighting'},
    {id:'minimal',name:'Minimal',add:'minimal composition, purposeful negative space, restrained forms and colour'}
  ];
  const IDEAS = [
    'A podcast studio with warm walnut and soft light',
    'A creative workspace in Lagos at golden hour',
    'A bold cover about imagination and technology',
    'A calm, minimal product scene'
  ];
  const RATIOS = {
    '16:9':[1024,576,1536,864], '9:16':[576,1024,864,1536],
    '1:1':[1024,1024,1536,1536], '4:5':[816,1024,1216,1520]
  };
  const FREE_CONSENT_KEY = 'genesis.image.free.consent.v1';
  let refs = [], current = null, busy = false, controller = null, activeStyle = 'photo', health = null;

  function chip(host,label,active,fn) {
    const b=document.createElement('button'); b.type='button'; b.className='is-chip'+(active?' is-active':'');
    b.setAttribute('aria-pressed',String(!!active)); b.textContent=label; b.addEventListener('click',fn); host.append(b);
  }
  function status(text) { $('isStatus').textContent=text; }
  /* Plain words for people. Setup details for the owner go to the console only. */
  function friendly(code) {
    const map={
      offline:'You are offline. Connect and try again.',
      budget:'Today\u2019s free pictures are used up. They come back tomorrow.',
      daily_limit:'You have used today\u2019s pictures. They come back tomorrow.',
      busy:'Busy right now. Try again in a few seconds.',
      sign_in:'Sign in to create pictures.',
      policy:'That description can\u2019t be made. Try different words.',
      rejected:'That didn\u2019t work. Try different words.'
    };
    return map[code]||'Couldn\u2019t make that one. Try again.';
  }
  function fitRef(bitmap) {
    const side=500,scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
    const w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
    const c=document.createElement('canvas'); c.width=w;c.height=h;
    const x=c.getContext('2d'); if(!x)throw new Error('Could not prepare that picture.');
    x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(bitmap,0,0,w,h);
    return {dataUrl:c.toDataURL('image/jpeg',0.9),width:w,height:h};
  }
  function renderRefs() {
    const host=$('isRefs');host.replaceChildren();
    if(!refs.length){const e=document.createElement('div');e.className='is-ref-empty';e.textContent='Optional. Add one picture to change it, or up to four to blend them.';host.append(e);return;}
    refs.forEach((r,i)=>{
      const card=document.createElement('div');card.className='is-ref';
      const img=document.createElement('img');img.src=r.dataUrl;img.alt='Picture '+(i+1);
      const name=document.createElement('span');name.textContent=r.name;
      const remove=document.createElement('button');remove.type='button';remove.textContent='\u00d7';remove.setAttribute('aria-label','Remove picture '+(i+1));
      remove.addEventListener('click',()=>{refs.splice(i,1);renderRefs();});
      card.append(img,name,remove);host.append(card);
    });
  }
  function renderChoices() {
    const styles=$('isStyles');styles.replaceChildren();
    STYLES.forEach(s=>chip(styles,s.name,s.id===activeStyle,()=>{
      activeStyle=s.id;
      styles.querySelectorAll('button').forEach(b=>{
        const on=b.textContent===s.name;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',String(on));
      });
    }));
    const ideas=$('isIdeas');ideas.replaceChildren();
    IDEAS.forEach(q=>chip(ideas,q,false,()=>{$('isPrompt').value=q;count();}));
  }
  function count(){ $('isCount').textContent=$('isPrompt').value.length+' / 1000'; }
  async function addFiles(files) {
    for(const file of Array.from(files||[])){
      if(refs.length>=4)break;
      if(!/^image\/(png|jpeg|webp)$/i.test(file.type)||!file.size||file.size>20*1024*1024){status('Choose a PNG, JPEG or WebP under 20 MB.');continue;}
      let bitmap;
      try{
        bitmap=await createImageBitmap(file);
        if(bitmap.width*bitmap.height>24000000)throw new Error('That picture is too large.');
        const fit=fitRef(bitmap);refs.push({dataUrl:fit.dataUrl,width:fit.width,height:fit.height,name:file.name||'Picture'});
      }catch(e){status(e.message||'Could not read that picture.');}
      finally{if(bitmap&&bitmap.close)bitmap.close();}
    }
    renderRefs();
  }
  function dimensions(){
    const r=RATIOS[$('isRatio').value]||RATIOS['16:9'],large=$('isSize').value==='large';
    if(refs.length===1){
      const max=large?1536:1024,scale=max/Math.max(refs[0].width,refs[0].height);
      const snap=n=>Math.min(1920,Math.max(256,Math.round(Math.round(n/16)*16)));
      return {width:snap(refs[0].width*scale),height:snap(refs[0].height*scale)};
    }
    return {width:large?r[2]:r[0],height:large?r[3]:r[1]};
  }
  function promptWithStyle(prompt){
    const style=STYLES.find(s=>s.id===activeStyle);
    return style&&style.add?prompt+'. Visual direction: '+style.add+'.':prompt;
  }
  function setBusy(on){
    busy=on;$('isMake').disabled=on;$('isMake').textContent=on?'Creating\u2026':'\u2726 Create';
    $('isWait').classList.toggle('is-on',on);$('isEmpty').hidden=on||!!current;
  }
  function showResult(result,note){
    if(current&&current.url)URL.revokeObjectURL(current.url);
    current={blob:result.blob,url:URL.createObjectURL(result.blob),width:result.width,height:result.height,seed:result.seed};
    $('isResult').src=current.url;$('isResult').hidden=false;$('isEmpty').hidden=true;$('isActions').hidden=false;
    status('Ready');
    $('isBudget').textContent=note||'';
  }

  /* ---- Free path: works with no sign-in and no setup. Words only. ---- */
  async function freeImage(prompt,d,signal){
    const seed=Math.floor(Math.random()*2147483646)+1;
    const url='https://image.pollinations.ai/prompt/'+encodeURIComponent(prompt)+'?model=flux&nologo=true&width='+d.width+'&height='+d.height+'&seed='+seed;
    let r;
    try{r=await fetch(url,{signal,cache:'no-store'});}
    catch(e){if(signal.aborted){const x=new Error('cancelled');x.code='cancelled';throw x;}const x=new Error('offline');x.code='offline';throw x;}
    if(r.status===429){const x=new Error('busy');x.code='busy';throw x;}
    const type=r.headers.get('content-type')||'';
    if(!r.ok||!/^image\//i.test(type)){const x=new Error('failed');x.code='failed';throw x;}
    const blob=await r.blob();
    if(!blob.size){const x=new Error('failed');x.code='failed';throw x;}
    return {blob,width:d.width,height:d.height,seed};
  }
  function freeConsent(){
    try{if(localStorage.getItem(FREE_CONSENT_KEY)==='1')return Promise.resolve(true);}catch(_){/* private mode */}
    return V.confirmImageConsent('Your description is sent to a free image service to make the picture. Your camera and videos are never sent.',{key:FREE_CONSENT_KEY,title:'Create this image?'});
  }

  async function generate(){
    if(busy)return;
    const prompt=$('isPrompt').value.trim();
    if(prompt.length<3){status('Describe the picture first.');$('isPrompt').focus();return;}
    const A=root.GenesisAI;
    const d=dimensions(),full=promptWithStyle(prompt);
    status('Starting\u2026');
    try{
      health=A&&A.imageCheck?await A.imageCheck({fresh:true}):{ready:false,reason:'none'};
      let useServer=!!(health&&health.ready);
      if(useServer){
        const allowed=await V.confirmImageConsent('Your description'+(refs.length?' and pictures':'')+' will be sent to Genesis to make the picture. Your camera and videos are never sent.');
        if(!allowed){status('Ready');return;}
        controller=new AbortController();setBusy(true);
        try{
          const result=await A.image({prompt:full,width:d.width,height:d.height,refs:refs.map(r=>r.dataUrl),signal:controller.signal,timeoutMs:150000});
          showResult(result,typeof result.remainingToday==='number'?result.remainingToday+' left today':'');
          return;
        }catch(e){
          /* Signed out or the service has a problem: fall through to the free path when no pictures were added. */
          if(e&&e.code==='cancelled')throw e;
          if(refs.length||!(e&&(e.code==='sign_in'||e.code==='upstream'||e.code==='upstream_auth'||e.code==='not_ready'||e.code==='failed'||e.code==='offline')))throw e;
          try{console.warn('Genesis image service unavailable, using free mode:',e.code);}catch(_){}
        }
      }else{
        try{console.info('Genesis image service not ready:',health&&health.reason);}catch(_){}
      }
      if(refs.length){status('Changing pictures isn\u2019t available right now. Describe it in words instead.');return;}
      if(!(await freeConsent())){status('Ready');return;}
      if(!controller)controller=new AbortController();
      setBusy(true);
      const result=await freeImage(full,d,controller.signal);
      showResult(result,'Free mode \u00b7 one picture at a time');
    }catch(e){
      status(e&&e.code==='cancelled'?'Cancelled.':friendly(e&&e.code));
    }finally{controller=null;setBusy(false);}
  }
  async function useInStudio(){
    if(!current)return;
    try{
      const img=new Image(),url=current.url;
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('Could not open that picture.'));img.src=url;});
      const name=($('isPrompt').value.trim()||'AI background').slice(0,40);
      const id=await V.StaticEnvironmentProvider.persistCustomImage(name,img);
      root.location.href='studio.html?env='+encodeURIComponent(id)+'&action=start';
    }catch(e){status(e.message||'Could not use this in Studio.');}
  }
  function download(){
    if(!current)return;
    const a=document.createElement('a');a.href=current.url;a.download='genesis-image-'+(current.seed||Date.now())+'.png';
    document.body.append(a);a.click();a.remove();
  }
  function cancel(){ if(controller)controller.abort(); }
  async function init(){
    const user=await V.renderNav('image');if(!user)return;
    const query = new URLSearchParams(root.location.search || '');
    const incomingPrompt = query.get('prompt');
    const incomingRatio = query.get('ratio');
    const incomingStyle = query.get('style');
    if (incomingPrompt) $('isPrompt').value = incomingPrompt.slice(0, 1000);
    if (incomingRatio && RATIOS[incomingRatio]) $('isRatio').value = incomingRatio;
    if (incomingStyle && STYLES.some(s => s.id === incomingStyle)) activeStyle = incomingStyle;
    $('isPrompt').addEventListener('input',count);
    $('isPrompt').addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();generate();}});
    $('isAddRefs').addEventListener('click',()=>$('isFiles').click());
    $('isFiles').addEventListener('change',e=>{addFiles(e.target.files);e.target.value='';});
    $('isMake').addEventListener('click',generate);
    $('isCancel').addEventListener('click',cancel);
    $('isDownload').addEventListener('click',download);
    $('isUseEnvironment').addEventListener('click',useInStudio);
    renderChoices();renderRefs();count();
    status('Ready');$('isBudget').textContent='';
  }
  document.addEventListener('DOMContentLoaded',()=>init().catch(()=>status('Could not start. Refresh the page.')));
})(window);
