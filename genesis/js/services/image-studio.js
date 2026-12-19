(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const $ = (id) => document.getElementById(id);
  const STYLES = [
    {id:'photo',name:'Photographic',add:'realistic photograph, natural light, authentic materials, crisp detail'},
    {id:'cinematic',name:'Cinematic',add:'cinematic composition, dramatic practical lighting, subtle film texture, deep atmosphere'},
    {id:'editorial',name:'Editorial',add:'premium editorial art direction, elegant composition, refined colour palette'},
    {id:'illustration',name:'Illustration',add:'high-quality digital illustration, intentional shapes, confident colour and clean edges'},
    {id:'3d',name:'3D render',add:'premium 3D render, physically based materials, soft studio lighting'},
    {id:'minimal',name:'Minimal',add:'minimal composition, purposeful negative space, restrained forms and colour'}
  ];
  const IDEAS = [
    'A premium podcast studio, warm walnut and soft cinematic lighting',
    'A modern Lagos creative workspace at golden hour',
    'A refined editorial cover about imagination and technology',
    'A calm minimalist product photography scene'
  ];
  const RATIOS = {
    '16:9':[1024,576,1536,864], '9:16':[576,1024,864,1536],
    '1:1':[1024,1024,1536,1536], '4:5':[816,1024,1216,1520]
  };
  let refs = [], current = null, busy = false, controller = null, activeStyle = 'photo', health = null;

  function chip(host,label,active,fn) {
    const b=document.createElement('button'); b.type='button'; b.className='is-chip'+(active?' is-active':'');
    b.setAttribute('aria-pressed',String(!!active)); b.textContent=label; b.addEventListener('click',fn); host.append(b);
  }
  function status(text) { $('isStatus').textContent=text; }
  function reason(reason) {
    const map={
      none:'The image service URL is not configured in this build.',
      missing:'The image service URL is not configured in this build.',
      offline:'You are offline. Connect to the internet and try again.',
      down:'The Genesis image service is unavailable or waking up. Refresh and retry.',
      missing_account_id:'The image server is missing CF_ACCOUNT_ID. Add your Cloudflare account ID to the genesis-signaling Render service.',
      missing_api_token:'The image server is missing CF_API_TOKEN. Add its Cloudflare Workers AI token to the genesis-signaling Render service.',
      off:'The image model is not enabled on the server yet.',
      budget:'Today’s free image allowance has been used. It resets daily.',
      sign_in:'Sign in to create images.',
      not_ready:'The Genesis image service is not configured yet.'
    };
    return map[reason]||'The Genesis image service is not ready yet.';
  }
  function fitRef(bitmap) {
    const side=500,scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
    const w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
    const c=document.createElement('canvas'); c.width=w;c.height=h;
    const x=c.getContext('2d'); if(!x)throw new Error('Could not prepare that image on this device.');
    x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(bitmap,0,0,w,h);
    return {dataUrl:c.toDataURL('image/jpeg',0.9),width:w,height:h};
  }
  function renderRefs() {
    const host=$('isRefs');host.replaceChildren();
    if(!refs.length){const e=document.createElement('div');e.className='is-ref-empty';e.textContent='No references yet. Add one image to edit it, or two to four to combine them.';host.append(e);return;}
    refs.forEach((r,i)=>{
      const card=document.createElement('div');card.className='is-ref';
      const img=document.createElement('img');img.src=r.dataUrl;img.alt='Reference '+(i+1);
      const name=document.createElement('span');name.textContent=r.name;
      const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove reference '+(i+1));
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
        if(bitmap.width*bitmap.height>24000000)throw new Error('That image is too large to process safely.');
        const fit=fitRef(bitmap);refs.push({dataUrl:fit.dataUrl,width:fit.width,height:fit.height,name:file.name||'Reference'});
      }catch(e){status(e.message||'Could not read that image.');}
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
    busy=on;$('isMake').disabled=on;$('isMake').textContent=on?'Creating…':'✦ Create image';
    $('isWait').classList.toggle('is-on',on);$('isEmpty').hidden=on||!!current;
  }
  function showResult(result){
    if(current&&current.url)URL.revokeObjectURL(current.url);
    current={blob:result.blob,url:URL.createObjectURL(result.blob),width:result.width,height:result.height,seed:result.seed};
    $('isResult').src=current.url;$('isResult').hidden=false;$('isEmpty').hidden=true;$('isActions').hidden=false;
    status(result.width+' × '+result.height+' · Ready');
    const left=typeof result.remainingToday==='number'?' · '+result.remainingToday+' left today':'';
    $('isBudget').textContent='FLUX.2 Klein · '+result.width+' × '+result.height+left;
  }
  async function generate(){
    if(busy)return;
    const prompt=$('isPrompt').value.trim();
    if(prompt.length<3){status('Write a short description first.');$('isPrompt').focus();return;}
    const A=root.GenesisAI;
    if(!A||!A.image){status('Genesis image engine is unavailable in this app build.');return;}
    status('Checking Genesis image service…');
    try{
      health=await A.imageCheck({fresh:true});
      if(!health||!health.ready){status(reason(health&&health.reason));return;}
      const allowed=await V.confirmImageConsent('Genesis sends your prompt and the reference pictures you choose to its image service, which runs FLUX.2 Klein through Cloudflare Workers AI. Your camera stream and full video project are not uploaded.');
      if(!allowed)return;
      const d=dimensions();controller=new AbortController();setBusy(true);
      const result=await A.image({prompt:promptWithStyle(prompt),width:d.width,height:d.height,refs:refs.map(r=>r.dataUrl),signal:controller.signal,timeoutMs:150000});
      showResult(result);
    }catch(e){
      status(e&&e.code==='cancelled'?'Generation cancelled.':(e&&e.message)||'Genesis could not create the image. Try again.');
    }finally{controller=null;setBusy(false);}
  }
  async function useInStudio(){
    if(!current)return;
    try{
      const img=new Image(),url=current.url;
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('Could not open that generated image.'));img.src=url;});
      const name=($('isPrompt').value.trim()||'AI environment').slice(0,40);
      const id=await V.StaticEnvironmentProvider.persistCustomImage(name,img);
      root.location.href='studio.html?env='+encodeURIComponent(id)+'&action=start';
    }catch(e){status(e.message||'Could not save this image as a Studio environment.');}
  }
  function download(){
    if(!current)return;
    const a=document.createElement('a');a.href=current.url;a.download='genesis-image-'+(current.seed||Date.now())+'.png';
    document.body.append(a);a.click();a.remove();
  }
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
    $('isAddRefs').addEventListener('click',()=>$('isFiles').click());
    $('isFiles').addEventListener('change',e=>{addFiles(e.target.files);e.target.value='';});
    $('isMake').addEventListener('click',generate);
    $('isDownload').addEventListener('click',download);
    $('isUseEnvironment').addEventListener('click',useInStudio);
    renderChoices();renderRefs();count();
    health=await root.GenesisAI.imageCheck({fresh:true});
    if(health&&health.ready){status('Ready · FLUX.2 Klein');$('isBudget').textContent='Image service ready. Your daily allowance is protected on the server.';}
    else{status(reason(health&&health.reason));$('isBudget').textContent='Image generation is not ready yet.';}
  }
  document.addEventListener('DOMContentLoaded',()=>init().catch(()=>status('Genesis Create could not start. Refresh this page.')));
})(window);
