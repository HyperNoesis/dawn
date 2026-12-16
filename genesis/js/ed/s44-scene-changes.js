/* Step 2.17 F543: scene-cut candidates from sequential sampled frame histograms. */
(function (root) {
  'use strict';
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  function histogramChange(a,b) {
    const x=a&&a.hist,y=b&&b.hist;
    if(!Array.isArray(x)||!Array.isArray(y)||!x.length||x.length!==y.length)return 0;
    const sx=x.reduce((n,v)=>n+Math.max(0,Number(v)||0),0),sy=y.reduce((n,v)=>n+Math.max(0,Number(v)||0),0);
    if(!(sx>0)||!(sy>0))return 0;
    let total=0;for(let i=0;i<x.length;i++)total+=Math.abs(Math.max(0,Number(x[i])||0)/sx-Math.max(0,Number(y[i])||0)/sy);
    const hist=Math.min(1,total/2),lum=Math.abs((Number(a.mean)||0)-(Number(b.mean)||0))/255;
    return clamp(hist*0.9+lum*0.1,0,1);
  }
  function detectChanges(samples,options) {
    const rows=(Array.isArray(samples)?samples:[]).filter(s=>s&&Number.isFinite(+s.t)&&Array.isArray(s.hist)).slice().sort((a,b)=>a.t-b.t);
    if(rows.length<2)return [];
    const o=options||{},rawThreshold=Number(o.threshold),rawGap=Number(o.minGap),threshold=clamp(Number.isFinite(rawThreshold)?rawThreshold:0.28,0.02,0.95),gap=Number.isFinite(rawGap)?Math.max(0,rawGap):0.55;
    const scores=rows.map((s,i)=>i?histogramChange(rows[i-1],s):0),candidates=[];
    for(let i=1;i<rows.length;i++){
      const score=scores[i],prev=scores[i-1]||0,next=scores[i+1]||0;
      if(score>=threshold&&score>=prev&&score>next)candidates.push({t:+rows[i].t,score});
    }
    const kept=[];
    candidates.forEach(candidate=>{
      const last=kept[kept.length-1];
      if(!last||candidate.t-last.t>=gap)kept.push(candidate);
      else if(candidate.score>last.score)kept[kept.length-1]=candidate;
    });
    return kept;
  }
  root.EdSceneChanges={histogramChange,detectChanges};
  if(typeof module!=='undefined')module.exports=root.EdSceneChanges;
})(typeof window!=='undefined'?window:globalThis);
