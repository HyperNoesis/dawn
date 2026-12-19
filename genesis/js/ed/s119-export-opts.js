// F583 fps, F584 120 fps, F587 size, F594 range, F598 frame
(function(g){
const FPS=[24,25,30,50,60,120];
const estimateBytes=(vbps,abps,sec)=>Math.round((vbps+abps)*Math.max(0,sec)/8*1.02);
const formatSize=b=>b>=1e9?(b/1e9).toFixed(1)+' GB':Math.max(0.1,b/1e6).toFixed(1)+' MB';
function clampRange(a,b,dur){let s=Math.max(0,Math.min(a??0,dur)),e=Math.max(0,Math.min(b??dur,dur));if(e<s)[s,e]=[e,s];if(e-s<0.1){s=0;e=dur;}return {start:s,end:e,duration:e-s};}
// timeline time of each output frame; output timestamps start at 0
function frameTimes(r,fps){const n=Math.max(1,Math.round(r.duration*fps));return Array.from({length:n},(_,i)=>r.start+i/fps);}
function saveFrame(canvas,name='frame.png'){return new Promise((ok,no)=>canvas.toBlob(blob=>{if(!blob)return no(new Error('Could not save the frame.'));const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);ok(blob);},'image/png'));}
const api={FPS,estimateBytes,formatSize,clampRange,frameTimes,saveFrame};g.EdExportOpts=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:this);
