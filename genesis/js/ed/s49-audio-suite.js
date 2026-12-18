/* Phase 3.11 Audio Suite: beat-aware montage, music fitting, room-tail reduction and local stem separation. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const peakEnvelope = (buffer, rate) => {
    rate = rate || 20;
    const ch = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    const hop = Math.max(1, Math.floor(buffer.sampleRate / rate)), out = [];
    for (let at = 0; at < buffer.length; at += hop) {
      let peak = 0;
      for (let i = at; i < Math.min(buffer.length, at + hop); i++)
        for (let c = 0; c < ch.length; c++) peak = Math.max(peak, Math.abs(ch[c][i]));
      out.push(peak);
    }
    return out;
  };
  function beatCuts(beats, clipCount, targetSeconds) {
    targetSeconds = targetSeconds || 2.5;
    const b = Array.from(new Set((beats || []).filter(Number.isFinite).filter(x => x >= 0))).sort((a, z) => a - z);
    if (b.length < 2 || clipCount < 1) return [];
    const out = [b[0]], used = new Set([0]); let cursor = 0;
    for (let i = 0; i < clipCount - 1; i++) {
      const target = out[out.length - 1] + targetSeconds;
      let best = -1, score = Infinity;
      for (let j = cursor + 1; j < b.length; j++) {
        const d = b[j] - out[out.length - 1];
        if (d < 0.6) continue;
        const s = Math.abs(d - targetSeconds) + (used.has(j) ? 1000 : 0);
        if (s < score) { score = s; best = j; }
        if (b[j] > target + 2) break;
      }
      if (best < 0) break;
      out.push(b[best]); used.add(best); cursor = best;
    }
    return out;
  }
  function fitPlan(sourceDuration, targetDuration) {
    const src = Math.max(0, Number(sourceDuration) || 0), dst = Math.max(0, Number(targetDuration) || 0);
    if (!src || !dst) return [];
    const out = []; let at = 0;
    while (at < dst - 0.001 && out.length < 500) {
      const dur = Math.min(src, dst - at);
      out.push({ start: at, in: 0, dur, fadeIn: at === 0 ? Math.min(0.25, dur / 4) : 0.03,
        fadeOut: at + dur >= dst - 0.001 ? Math.min(1.2, dur / 3) : 0.03 });
      at += dur;
    }
    return out;
  }
  function roomTailGain(envelope, amount) {
    const n = envelope.length, out = new Float32Array(n), a = clamp(Number(amount) || 0, 0, 1);
    if (!n) return out;
    let peak = 0, falling = 0;
    for (let i = 0; i < n; i++) {
      const v = envelope[i] || 0;
      if (v > peak * 0.92) { peak = v; falling = 0; }
      else if (peak > 0.015) falling++;
      const tail = falling > 2 ? clamp((v / Math.max(peak, 1e-5) - 0.015) / 0.24, 0, 1) : 1;
      out[i] = clamp(1 - a * (1 - tail), 0.08, 1);
      peak = Math.max(v, peak * 0.996);
    }
    return out;
  }
  function wavBlob(buffer, gains) {
    const channels = buffer.numberOfChannels, frames = buffer.length, sr = buffer.sampleRate;
    const bytes = 44 + frames * channels * 2, view = new DataView(new ArrayBuffer(bytes));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); view.setUint32(4, bytes - 8, true); str(8, 'WAVEfmt '); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, channels, true); view.setUint32(24, sr, true);
    view.setUint32(28, sr * channels * 2, true); view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, bytes - 44, true);
    const data = Array.from({length:channels},(_,c)=>buffer.getChannelData(c));
    const hop = Math.max(1, Math.floor(sr / 20));
    for(let i=0;i<frames;i++){
      const g = gains ? gains[Math.min(gains.length-1,Math.floor(i/hop))] : 1;
      for(let c=0;c<channels;c++){
        const v=clamp(data[c][i]*g,-1,1);
        view.setInt16(44+(i*channels+c)*2,v<0?v*32768:v*32767,true);
      }
    }
    return new Blob([view.buffer],{type:'audio/wav'});
  }
  async function decodeBlob(blob) {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) throw new Error('Web Audio is not available on this device.');
    const ctx = new AC();
    try { return await ctx.decodeAudioData(await blob.arrayBuffer()); }
    finally { try { await ctx.close(); } catch (_) {} }
  }
  function currentAudioClip(U, M) {
    const found = U.S.sel && M.findClip(U.S.p, U.S.sel);
    if (found && found.c.type === 'audio') return found.c;
    for (const tr of U.S.p.tracks) for (const c of tr.clips) if (c.type === 'audio') return c;
    return null;
  }
  function visualDuration(p, M) {
    let d = 0;
    p.tracks.forEach(tr => tr.clips.forEach(c => {
      if (['video','image','compound','gap'].includes(c.type)) d = Math.max(d,c.start+c.dur);
    }));
    return d;
  }
  async function run() {
    const U=root.EdUI, M=U&&U.M, S=U&&U.S;
    if(!U||!S||!S.p||!S.eng) throw new Error('Open a project first.');
    const clip=currentAudioClip(U,M); if(!clip) throw new Error('Add or select a music clip first.');
    const blob=S.blobs[clip.assetId] || (await U.Store.getMedia(clip.assetId))?.blob;
    if(!blob) throw new Error('The original audio file is not available on this device.');
    return {U,M,S,clip,blob};
  }
  async function autoMontage() {
    const {U,M,S,clip,blob}=await run();
    const done=U.busy('Listening for musical beats…');
    try {
      const buffer=await decodeBlob(blob), peaks=peakEnvelope(buffer,20);
      let beats=M.detectBeats(peaks,20);
      if(beats.length<3){
        const bpm=120, step=60/bpm, end=Math.min(buffer.duration,visualDuration(S.p,M));
        beats=[]; for(let t=0;t<end;t+=step) beats.push(t);
      }
      const main=M.mainTrack(S.p), clips=main.clips.filter(c=>['video','image'].includes(c.type)).slice().sort((a,b)=>a.start-b.start);
      if(clips.length<2) throw new Error('Add at least two video or image clips to create a montage.');
      const cuts=beatCuts(beats,clips.length+1,2.5);
      if(cuts.length<2) throw new Error('Not enough clear beats were detected. Try a more rhythmic track.');
      U.edit(()=>{
        clips.forEach((c,i)=>{
          const a=cuts[Math.min(i,cuts.length-1)], b=cuts[Math.min(i+1,cuts.length-1)];
          if(i>=cuts.length-1) return;
          const d=Math.max(0.6,b-a), asset=S.p.assets[c.assetId];
          c.start=a;
          if(asset&&asset.dur>0){c.in=clamp(c.in||0,0,Math.max(0,asset.dur-d));c.dur=Math.min(d,Math.max(0.6,asset.dur-c.in));}
          else c.dur=d;
        });
        M.tidy(S.p);
      });
      U.toast('Montage aligned to '+(cuts.length-1)+' musical beat intervals.');
    } finally { done(); }
  }
  async function fitMusic() {
    const {U,M,S,clip}=await run(), target=visualDuration(S.p,M);
    if(!target) throw new Error('Add video or image clips before fitting music.');
    const asset=S.p.assets[clip.assetId], source=Number(asset&&asset.dur)||Number(clip.dur)||0;
    if(!source) throw new Error('The music duration is unavailable.');
    const plan=fitPlan(source,target), done=U.busy('Fitting music to your edit…');
    try {
      U.edit(()=>{
        const originalStart=clip.start;
        clip.start=0; clip.in=0; clip.dur=plan[0].dur; clip.fadeIn=plan[0].fadeIn; clip.fadeOut=plan[0].fadeOut;
        for(let i=1;i<plan.length;i++){
          const c=M.baseClip({type:'audio',assetId:clip.assetId,start:plan[i].start,dur:plan[i].dur,in:0,
            vol:clip.vol==null?1:clip.vol,fadeIn:plan[i].fadeIn,fadeOut:plan[i].fadeOut,eq:M.clone(clip.eq||{}),
            ccmixter:clip.ccmixter||undefined});
          M.addClip(S.p,c);
        }
        S.sel=clip.id;
      });
      U.toast('Music now spans '+M.fmt(target)+' of video.');
    } finally { done(); }
  }
  async function reduceRoomTail() {
    const {U,M,S,clip,blob}=await run();
    const amount=Number(root.prompt ? root.prompt('Room-tail reduction strength (0–100)', '45') : 45);
    if(!Number.isFinite(amount)) return;
    const done=U.busy('Reducing reverberant tails…');
    try {
      const buffer=await decodeBlob(blob), env=peakEnvelope(buffer,20), gains=roomTailGain(env,clamp(amount,0,100)/100);
      const out=wavBlob(buffer,gains), count=await U.importBlobs([{blob:out,name:'Room-tail reduced.wav'}],{audio:true,at:clip.start});
      if(!count) throw new Error('The processed audio could not be added.');
      const next=M.findClip(S.p,S.sel), old=S.p.assets[clip.assetId], asset=next&&S.p.assets[next.c.assetId];
      if(old&&old.ccmixter&&asset) asset.ccmixter=M.clone(old.ccmixter);
      U.queueSave(); U.toast('Processed copy added. Original remains unchanged.');
    } finally { done(); }
  }
  async function separate(kind) {
    const {U,M,S,clip,blob}=await run();
    if(kind==='vocals') throw new Error('Vocal-isolation model use is disabled until its commercial-use terms are independently confirmed.');
    const model='UVR_MDXNET_KARA_2';
    const done=U.busy('Loading the on-device separation model…');
    let objectUrl=null, urls=[];
    try {
      const lib=await import('https://esm.sh/web-audio-separation@0.3.0?bundle');
      const separator=lib.createSeparator(model,{mdx:{executionProviders:['webgpu','wasm'],batchSize:1}});
      await separator.loadModel();
      objectUrl=URL.createObjectURL(blob);
      urls=await separator.separate(objectUrl);
      if(!Array.isArray(urls)||!urls.length) throw new Error('The model did not return a separated stem.');
      /* MDXSeparator writes secondary first and primary second. For KARA_2 the primary is the instrumental stem. */
      const primaryStemUrl=urls.length>1?urls[1]:urls[0];
      const response=await fetch(primaryStemUrl); if(!response.ok) throw new Error('Could not read the separated audio.');
      const out=await response.blob();
      const name=kind==='vocals'?'Isolated vocals.wav':'Instrumental (vocals removed).wav';
      const count=await U.importBlobs([{blob:out,name}],{audio:true,at:clip.start});
      if(!count) throw new Error('The separated stem could not be added to the timeline.');
      const next=M.findClip(S.p,S.sel), old=S.p.assets[clip.assetId], asset=next&&S.p.assets[next.c.assetId];
      if(old&&old.ccmixter&&asset) asset.ccmixter=M.clone(old.ccmixter);
      U.queueSave(); U.toast(kind==='vocals'?'Vocal stem added to the timeline.':'Instrumental stem added to the timeline.');
    } finally {
      if(objectUrl) URL.revokeObjectURL(objectUrl);
      urls.forEach(url=>{try{URL.revokeObjectURL(url)}catch(_){}});
      done();
    }
  }
  function buildPanel(body) {
    const U=root.EdUI,h=U.h,section=h('section',{class:'audio-suite'});
    const heading=h('div',{class:'audio-suite-head'},h('b',null,'Audio intelligence'),h('span',{class:'mut small'},'Beat-aware editing and local audio processing'));
    const button=(label,act,desc)=>h('button',{class:'btn audio-suite-action','data-audio-action':act,onclick:async()=>{
      try{await act();}catch(e){U.toast(e&&e.message?e.message:'Audio operation failed.');}
    }},h('span',null,label),h('small',{class:'mut'},desc));
    section.append(heading,
      button('Auto montage to music',autoMontage,'Align video cuts to detected beats.'),
      button('Fit music to video',fitMusic,'Loop or trim the selected track with clean fades.'),
      button('Reduce room echo',reduceRoomTail,'Experimental tail suppression; keeps the original unchanged.'),
      h('button',{class:'btn audio-suite-action',disabled:true,title:'Model-weight commercial-use terms are not sufficiently verified.'},h('span',null,'Vocal isolation'),h('small',{class:'mut'},'Unavailable pending model-weight licence verification.')),
      button('Remove vocals / karaoke',()=>separate('instrumental'),'Downloads the MIT karaoke model on first use (~53 MB). Keeps backing vocals; runs locally.'),
      h('p',{class:'mut small'},'Vocal removal uses web-audio-separation (MIT) with the UVR karaoke model whose published licence is MIT. The separate vocal-isolation model remains disabled pending a clear commercial-use determination. Model files are downloaded on demand and cached by the browser. Room-tail reduction is a lightweight DSP treatment, not studio-grade dereverberation.')
    );
    body.append(section);
  }
  const U=root.EdUI;
  if(U&&U.PANELS&&U.PANELS.audio){
    const base=U.PANELS.audio.build;
    U.PANELS.audio.build=function(body){const r=base.apply(this,arguments);buildPanel(body);return r;};
  }
  root.EdAudioSuite={peakEnvelope,beatCuts,fitPlan,roomTailGain,autoMontage,fitMusic,reduceRoomTail,separate};
  if(typeof module!=='undefined') module.exports=root.EdAudioSuite;
})(typeof window!=='undefined'?window:globalThis);
