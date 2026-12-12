// Smoke-test engine draw paths with a recording fake 2D context (catches ReferenceErrors / bad calls).
let calls=0;
function fakeCtx(){ const st={}; return new Proxy(st,{get(t,k){ if(k in t) return t[k]; if(k==='measureText') return s=>({width:String(s).length*10}); if(k==='createRadialGradient'||k==='createLinearGradient') return ()=>({addColorStop(){}}); if(k==='createPattern') return ()=>({}); if(k==='createImageData') return (w,h)=>({data:new Uint8ClampedArray(w*h*4)}); return (...a)=>{calls++;}; }, set(t,k,v){t[k]=v;return true;}}); }
global.document={createElement:(tag)=>{ if(tag==='canvas'){return {width:0,height:0,getContext:()=>fakeCtx(),toDataURL:()=>''};} return {play:()=>Promise.resolve(),pause(){},load(){},removeAttribute(){},paused:true,currentTime:0,readyState:4,seeking:false,videoWidth:640,videoHeight:360}; }};
global.window=global;global.requestAnimationFrame=f=>0;global.cancelAnimationFrame=()=>{};
const M=require(require('path').join(__dirname,'..','js','ed','model.js'));global.EdModel=M;
const edp=(f)=>require(require('path').join(__dirname,'..','js','ed',f));global.EdSlideDown=edp('s117-transition.js');global.EdGraphics=edp('s118-graphics.js');try{edp('text.js');}catch(e){}
require(require('path').join(__dirname,'..','js','ed','engine.js'));
const E=new EdEngine({getContext:()=>fakeCtx(),width:0,height:0});
const p=M.newProject('t','9:16');p.assets.v={id:'v',kind:'video',dur:10};p.assets.i={id:'i',kind:'image',dur:0};
E.addAsset('v',{url:'blob:v',kind:'video',dur:10});E.addAsset('i',{url:'blob:i',kind:'image',img:{complete:true,naturalWidth:100,naturalHeight:100}});
M.addClip(p,M.baseClip({type:'video',assetId:'v',dur:5}));
const c2=M.baseClip({type:'image',assetId:'i',dur:5,filter:{id:'retro',k:100},adj:{gr:30,vi:20,te:20,fa:10}});M.addClip(p,c2);
let tcount=0;
for(const tr of M.TRANSITIONS){ M.mainTrack(p).clips[1].tr={type:tr.id,dur:1}; E.setProject(p); E._draw(M.plan(p,5),5); E._draw(M.plan(p,4.8),4.8); tcount++; }
for(const f of M.FX){ const c=M.fxClip(0,f.id);c.dur=10; M.addClip(p,c); }
for(const an of M.ANIM_IN) for(const lo of M.ANIM_LOOP){ const t=M.textClip(0,'Hello zig zag\nworld',M.TEXT_PRESETS[3].t);t.aIn=an[0];t.aLoop=lo[0];t.aOut='fade';t.dur=4;M.addClip(p,t);}
M.addClip(p,M.stickerClip(0,'🔥'));
const ov=M.baseClip({type:'image',assetId:'i',start:1,dur:3,blend:'screen'});M.addClip(p,ov,{overlay:true});
E.setProject(p);
for(let t=0;t<9;t+=0.37) E._draw(M.plan(p,t),t);
E.p.bg.type='color';E._draw(M.plan(p,1),1);
console.log('transitions',tcount,'fx',M.FX.length,'draw calls',calls,'boxes',Object.keys(E.boxes).length);
console.log('engine smoke OK');
