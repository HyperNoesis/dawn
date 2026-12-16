/* Step 2.17 F548: local, guided script structure for the Studio teleprompter. */
(function(root){
  'use strict';
  const TONES=['conversational','informative','energetic','educational'];
  const clean=(v,n)=>String(v==null?'':v).replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
  const wordCount=(s)=>(String(s||'').trim().match(/\S+/g)||[]).length;
  function buildScript(options){
    const o=options||{},topic=clean(o.topic,120);
    if(!topic)throw new Error('Add a topic before building a script');
    const audience=clean(o.audience,80)||'your audience';
    const tone=TONES.includes(o.tone)?o.tone:'conversational';
    const minutes=Math.max(1,Math.min(10,Math.round(Number(o.minutes)||2)));
    const cta=clean(o.cta,140);
    const points=String(o.points||'').split(/\r?\n/).map(x=>clean(x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,' '),140)).filter(Boolean).slice(0,8);
    const hooks={
      conversational:'Have you ever stopped to think about '+topic+'?',
      informative:'Here is what you need to know about '+topic+'.',
      energetic:'Let us get straight to the big question: why does '+topic+' matter?',
      educational:'By the end of this short guide, you will understand the key ideas behind '+topic+'.'
    };
    const out=[
      'Opening',
      hooks[tone],
      'Today, I am breaking this down for '+audience+'. Stay with me, because the useful part is what you can take away and apply.',
      '',
      'Context',
      'First, let us define what we mean by '+topic+'. Set the scene in one or two sentences, then explain why this subject matters to the people watching.',
      'Add a specific fact, source or real example here: [insert verified example].',
      '',
      'Main points'
    ];
    if(points.length){
      points.forEach((p,i)=>{
        const ord=['First','Next','Then','Also','Another key point','After that','Finally','One last point'][i];
        out.push(ord+': '+p+'.','Explain this in your own words. Give one concrete example, then connect that example back to the main topic.','');
      });
    }else{
      out.push('What is the main thing people misunderstand about this topic?','What evidence or example helps explain it?','What practical lesson should the audience remember?','');
    }
    out.push('Bridge','So, when we put these ideas together, the important pattern is this: explain how the points connect and what they mean for the viewer.','',
      'Closing','Let us bring it back to the main idea: '+topic+'. Give the audience one clear takeaway they can remember after the video ends.');
    if(cta)out.push('', 'Call to action', cta);
    out.push('', 'Pacing note', 'This is a '+minutes+'-minute structure. Expand each point with verified details and natural pauses to match your speaking pace.');
    return out.join('\n');
  }
  const API={buildScript,wordCount,TONES};
  root.EdScriptWriter=API;
  if(typeof module!=='undefined')module.exports=API;

  const U=root.EdUI,doc=root.document;
  if(!doc||!U||!U.PANELS||typeof U.h!=='function')return;
  const h=U.h;
  function input(act,label,value,placeholder,max){
    return h('label',{class:'s45-field'},label,h('input',{class:'txt',type:'text',value:value||'',maxlength:max||120,placeholder:placeholder||'', 'data-act':act, 'aria-label':label}));
  }
  U.PANELS.script={title:'Script builder',keep:true,build(body){
    const topic=h('input',{class:'txt',type:'text',maxlength:120,placeholder:'e.g. Why urban gardens matter','aria-label':'Script topic','data-act':'script-topic'});
    const audience=h('input',{class:'txt',type:'text',maxlength:80,value:'your audience',placeholder:'Who is this for?','aria-label':'Audience','data-act':'script-audience'});
    const tone=h('select',{class:'txt','data-act':'script-tone','aria-label':'Script tone'},
      h('option',{value:'conversational'},'Conversational'),h('option',{value:'informative'},'Informative'),
      h('option',{value:'energetic'},'Energetic'),h('option',{value:'educational'},'Educational'));
    const minutes=h('select',{class:'txt','data-act':'script-minutes','aria-label':'Target length'},
      [1,2,3,5,7,10].map(n=>h('option',{value:String(n),selected:n===2},n+' minutes')));
    const points=h('textarea',{class:'txt area',rows:5,placeholder:'One key point per line\nAdd only details you can verify.','aria-label':'Talking points','data-act':'script-points'});
    const cta=h('input',{class:'txt',type:'text',maxlength:140,placeholder:'e.g. Follow for the next story','aria-label':'Call to action','data-act':'script-cta'});
    const output=h('textarea',{class:'txt area',rows:12,placeholder:'Your draft will appear here. You can edit it before sending it to the teleprompter.','aria-label':'Editable script draft','data-act':'script-output'});
    const note=h('p',{class:'mut small','data-act':'script-status','aria-live':'polite'},'Offline script framework. It organises your topic and notes; it does not generate verified facts or call an AI service.');
    const build=h('button',{class:'btn key','data-act':'script-build',onclick:()=>{
      try{output.value=buildScript({topic:topic.value,audience:audience.value,tone:tone.value,minutes:minutes.value,points:points.value,cta:cta.value});
        send.disabled=false;
        note.textContent=wordCount(output.value)+' words · edit the draft and add verified examples before recording.';
      }catch(err){note.textContent=err.message||'Add a topic first.';U.toast(note.textContent);}
    }},'Build script draft');
    const send=h('button',{class:'btn','data-act':'script-send-prompter',disabled:true,onclick:()=>{
      const text=output.value.trim();if(!text){U.toast('Build or write a draft first');return;}
      try{let state={};try{state=JSON.parse(root.localStorage.getItem('vs_prompter')||'{}')||{};}catch(_){}
        state.text=text;state.show=true;root.localStorage.setItem('vs_prompter',JSON.stringify(state));
        root.location.href='studio.html?panel=prompter';
      }catch(err){U.toast('Could not save the script on this device');}
    }},'Send to teleprompter');
    output.addEventListener('input',()=>{send.disabled=!output.value.trim();});
    body.append(
      h('div',{class:'s45-script-builder'},
        h('b',null,'Script builder'),
        h('p',{class:'mut small'},'Create a structured first draft from your topic and talking points, then edit it before recording.'),
        input('script-topic','Topic','', 'What is the video about?',120),
        input('script-audience','Audience','your audience','Who should this speak to?',80),
        h('label',{class:'s45-field'},'Tone',tone),
        h('label',{class:'s45-field'},'Target length',minutes),
        h('label',{class:'s45-field'},'Talking points · one per line',points),
        input('script-cta','Call to action','', 'What should viewers do next?',140),
        build,
        h('label',{class:'s45-field'},'Editable script draft',output),
        note,send,
        h('p',{class:'mut small'},'The teleprompter is a private on-screen aid; the existing Studio panel says it is not recorded or streamed.')));
    if(!doc.getElementById('s45-script-style')){
      const style=doc.createElement('style');style.id='s45-script-style';
      style.textContent='.s45-script-builder{display:flex;flex-direction:column;gap:9px;padding:10px 0}.s45-field{display:flex;flex-direction:column;gap:5px;font-size:.78rem;color:var(--mut,#aaa)}.s45-script-builder .txt{box-sizing:border-box;width:100%;min-height:42px}.s45-script-builder textarea{min-height:100px}.s45-script-builder .btn{min-height:44px}';
      doc.head.append(style);
    }
  }};
})(typeof window!=='undefined'?window:globalThis);
