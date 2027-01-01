// F477. Same maths as slideU, mirrored. e = eased progress 0..1.
(function(g){
function slideDown(x,A,B,e,h){x.drawImage(A,0,e*h);x.drawImage(B,0,-(1-e)*h);}
const api={slideDown};g.EdSlideDown=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:this);

// Director step 7, free: an AI still fills a missing shot (the Director moves it). "Use this frame" restyles or tidies a still.
// Kept in this file for now; move it to its own s-file when convenient.
if(typeof document!=='undefined')window.addEventListener('load',()=>{
const U=window.EdUI,L=window.EdAIImageLogic,P=U&&U.PANELS&&U.PANELS.director;if(!P||!L)return;
const S=U.S,h=U.h,build=P.build;
P.build=function(body){
  build.call(this,body);
  const words=h('input',{type:'text',class:'dr-say',maxlength:400,placeholder:'Missing shot…','aria-label':'Describe the missing shot'});
  const use=h('input',{type:'checkbox'});
  const go=h('button',{type:'button',class:'btn','data-act':'dr-make'},'Make shot');
  go.addEventListener('click',async()=>{
    const A=window.GenesisAI,cv=document.getElementById('cv'),t=words.value;
    if(!S.p||!A||!A.image){U.toast('AI pictures are not available.');return;}
    if(!L.promptOk(t)){U.toast('Describe the shot first.');return;}
    if(!confirm(use.checked?'Send your words and a small copy of this frame to the AI?':'Send your words to the AI?'))return;
    go.disabled=true;go.textContent='Making…';
    try{
      let refs=[];
      if(use.checked){
        const f=L.fitRef(cv.width,cv.height),c=document.createElement('canvas');c.width=f.w;c.height=f.h;
        c.getContext('2d').drawImage(cv,0,0,f.w,f.h);refs=[c.toDataURL('image/jpeg',0.9)];
      }
      const z=L.sizeLike(cv&&cv.width,cv&&cv.height);
      const r=await A.image({prompt:L.buildPrompt(t,'none',refs.length),width:z.w,height:z.h,refs});
      const old=new Set(Object.keys(S.p.assets));
      await U.importBlobs([{blob:r.blob,name:'AI shot '+r.seed+'.png'}],{at:(S.eng&&S.eng.t)||0});
      const d=S.p.director;
      if(d)d.sources=(d.sources||[]).concat(Object.keys(S.p.assets).filter(k=>!old.has(k)));
      U.toast('AI shot added. Tap Direct to move it.');U.renderSheet();
    }catch(e){U.toast((e&&e.message)||'Could not make the shot.');go.disabled=false;go.textContent='Make shot';}
  });
  body.append(h('div',{class:'dr-gen'},words,h('label',null,use,' Use this frame'),go));
};
});

// Director step 7: animate the frame on screen with Agnes (supabase/functions/agnes-video, owner only).
if(typeof document!=='undefined')window.addEventListener('load',()=>{
const U=window.EdUI,P=U&&U.PANELS&&U.PANELS.director;if(!P)return;
const S=U.S,h=U.h,build=P.build;
P.build=function(body){
  build.call(this,body);
  let words=body.querySelector('.dr-say[aria-label="Describe the missing shot"]');
  if(!words){words=h('input',{type:'text',class:'dr-say',maxlength:400,placeholder:'How should it move?','aria-label':'Describe the movement'});body.append(words);}
  const go=h('button',{type:'button',class:'btn','data-act':'dr-animate'},'Animate this frame');
  go.addEventListener('click',async()=>{
    const cfg=window.VS&&window.VS.config,cv=document.getElementById('cv'),t=words.value.trim();
    if(!S.p||!cv||!cv.width||!cfg||!window.supabase){U.toast('Online video is not available.');return;}
    if(!t){U.toast('Say how it should move.');return;}
    if(!confirm('Send this frame and your words to Agnes AI, an outside service?'))return;
    go.disabled=true;go.textContent='Sending…';
    try{
      const sb=window.__gsSb||(window.__gsSb=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey));
      const call=async b=>{
        const {data}=await sb.auth.getSession();if(!data.session)throw new Error('Sign in first.');
        const r=await fetch(cfg.supabaseUrl+'/functions/v1/agnes-video',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(b)});
        if((r.headers.get('content-type')||'').startsWith('video/'))return {blob:await r.blob()};
        const j=await r.json();if(!r.ok)throw new Error(j.error||j.message||'Video failed.');return j;
      };
      const k=Math.min(1,1280/Math.max(cv.width,cv.height)),c=document.createElement('canvas');
      c.width=Math.round(cv.width*k);c.height=Math.round(cv.height*k);c.getContext('2d').drawImage(cv,0,0,c.width,c.height);
      const at=(S.eng&&S.eng.t)||0;
      const shape=c.width/c.height,off=r=>{const [x,y]=r.split(':');return Math.abs(Math.log(shape*y/x));};
      const ratio=['21:9','16:9','4:3','1:1','3:4','9:16'].reduce((a,r)=>off(r)<off(a)?r:a);
      const {id}=await call({action:'start',prompt:t,ratio,image:c.toDataURL('image/jpeg',0.9)});
      for(let i=1;i<=90;i++){
        go.textContent='Animating… '+i*10+'s';await new Promise(ok=>setTimeout(ok,10000));
        const out=await call({action:'poll',id});
        if(out.blob){await U.importBlobs([{blob:out.blob,name:'Agnes clip.mp4'}],{at});U.toast('Agnes clip added.');U.renderSheet();return;}
      }
      throw new Error('Still waiting after 15 minutes.');
    }catch(e){U.toast((e&&e.message)||'Video failed.');}
    finally{go.disabled=false;go.textContent='Animate this frame';}
  });
  body.append(go);
};
});
