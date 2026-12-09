const M=require(require('path').join(__dirname,'..','js','ed','model.js'));const assert=require('assert');
const p=M.newProject('t','9:16');
p.assets.a={id:'a',kind:'video',dur:10};p.assets.b={id:'b',kind:'video',dur:6};
const c1=M.baseClip({type:'video',assetId:'a',dur:10});const c2=M.baseClip({type:'video',assetId:'b',dur:6});
M.addClip(p,c1);M.addClip(p,c2);
assert.equal(c2.start,10);assert.equal(M.duration(p),16);
// split
const id=M.splitAt(p,c1.id,4);assert.ok(id);const main=M.mainTrack(p);
assert.deepEqual(main.clips.map(c=>[c.start,c.dur]),[[0,4],[4,6],[10,6]]);
assert.equal(main.clips[1].in,4);
// transition plan
main.clips[2].tr={type:'zigzag',dur:1};
let pl=M.plan(p,10.2);assert.equal(pl[0].type,'zigzag');assert.ok(Math.abs(pl[0].p-0.7)<1e-9);
pl=M.plan(p,5);assert.ok(pl[0].c);
// speed
M.setSpeed(p,main.clips[2],2);assert.equal(main.clips[2].dur,3);assert.equal(M.duration(p),13);
// keyframes
const k=M.baseClip({dur:2});M.applyKfPreset(k,'zoomIn');assert.equal(M.propAt(k,'s',0),1);assert.ok(Math.abs(M.propAt(k,'s',2)-1.3)<1e-9);
M.setProp(k,'s',2,1);assert.equal(M.propAt(k,'s',1),2);M.toggleKf(k,.5);assert.ok(M.hasKfAt(k,.5));
// overlay lanes
const t1=M.textClip(1,'hi'),t2=M.textClip(2,'yo');M.addClip(p,t1);M.addClip(p,t2);
assert.equal(p.tracks.filter(t=>t.kind==='text').length,2);
const lanes=M.displayLanes(p);assert.equal(lanes[lanes.length-1].kind,'main');
// move overlay to main
const ov=M.baseClip({type:'video',assetId:'a',start:2,dur:3});M.addClip(p,ov,{overlay:true});
assert.ok(p.tracks.some(t=>t.kind==='overlay'));
M.moveClip(p,ov.id,main.id,0);assert.equal(M.mainTrack(p).clips[0].id,ov.id);
// history
const h=new M.History();const s0=M.snap(p);h.push(s0);M.removeClip(p,ov.id);const s1=M.snap(p);const back=h.undo(s1);M.restore(p,back);assert.ok(M.findClip(p,ov.id));
// adj
const e=M.baseClip({filter:{id:'warm',k:50},adj:{br:10}});const a=M.effAdj(e);assert.equal(a.te,22.5);assert.equal(a.br,12);
console.log(M.cssFilter(a));
// beats
const pk=Array.from({length:200},(_,i)=>i%10===0?1:0.1);console.log(M.detectBeats(pk).length);
console.log('model OK');

/* ---- v2: source time, reverse, speed curves, trims ---- */
{
  const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,(m||'')+' got '+a+' want '+b);
  const P=M.newProject('t','16:9');P.assets.a={id:'a',kind:'video',dur:20};
  // plain clip: unchanged behaviour
  let c=M.baseClip({type:'video',assetId:'a',start:0,dur:4,in:2,speed:2});
  near(M.srcAt(c,0),2);near(M.srcAt(c,1),4);near(M.srcAt(c,4),10);near(M.rateAt(c,1),2);near(M.ltAt(c,6),2);
  // reverse: plays source [in, in+span] backwards
  c.rev=true;near(M.srcAt(c,0),10);near(M.srcAt(c,4),2);near(M.srcAt(c,2),6);near(M.ltAt(c,6),2);
  // curve: total source span preserved, monotone, speed varies
  c=M.baseClip({type:'video',assetId:'a',start:0,dur:4,in:1,speed:1.5});M.setCurve(c,'hero');
  near(M.srcAt(c,0),1);near(M.srcAt(c,4),1+6);
  let prev=-1;for(let i=0;i<=40;i++){const v=M.srcAt(c,i/10);assert.ok(v>=prev-1e-9);prev=v;}
  assert.ok(M.rateAt(c,0)>M.rateAt(c,2));
  near(M.ltAt(c,M.srcAt(c,1.7)),1.7);
  let avg=0;for(let i=0;i<4000;i++)avg+=M.rateAt(c,(i+.5)/1000)/1000;near(avg/4,1.5,'mean rate');
  c.rev=true;near(M.srcAt(c,0),7);near(M.srcAt(c,4),1);near(M.ltAt(c,M.srcAt(c,2.2)),2.2);
}
{ // split keeps frames continuous (plain, reverse, curve)
  const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,(m||'')+' got '+a+' want '+b);
  [{},{rev:true},{sc:M.SPEED_CURVES.montage.map(q=>q.slice())},{rev:true,sc:M.SPEED_CURVES.bullet.map(q=>q.slice())}].forEach((o,k)=>{
    const P=M.newProject('s','16:9');P.assets.a={id:'a',kind:'video',dur:30};
    const c=M.baseClip(Object.assign({type:'video',assetId:'a',start:0,dur:6,in:3,speed:1.25},o));M.addClip(P,c);
    const ref=M.clone(c),id2=M.splitAt(P,c.id,2.5);assert.ok(id2,'split '+k);
    const A=M.findClip(P,c.id).c,B=M.findClip(P,id2).c;
    near(A.dur,2.5);near(B.dur,3.5);near(B.start,2.5);
    [0,.7,1.9,2.4].forEach(t=>near(M.srcAt(A,t),M.srcAt(ref,t),'A'+k));
    [0,.7,1.9,3.4].forEach(t=>near(M.srcAt(B,t),M.srcAt(ref,t+2.5),'B'+k));
    near(A.speed*A.dur+B.speed*B.dur,ref.speed*ref.dur,'span'+k);
  });
}
{ // trims
  const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,(m||'')+' got '+a+' want '+b);
  const P=M.newProject('t','16:9');P.assets.a={id:'a',kind:'video',dur:20};
  const c=M.baseClip({type:'video',assetId:'a',start:5,dur:4,in:6,speed:1});
  let n=M.trimL(P,c,1);near(n.start,6);near(n.dur,3);near(M.srcAt(n,0),7);
  n=M.trimL(P,c,-2);near(n.start,3);near(n.dur,6);near(n.in,4);
  n=M.trimL(P,c,-50);near(n.in,1,'limited by timeline start (5s)');near(n.start,0);
  const far=M.baseClip({type:'video',assetId:'a',start:30,dur:4,in:6,speed:1});n=M.trimL(P,far,-50);near(n.in,0,'cant go before source start');
  n=M.trimR(P,c,2);near(n.dur,2);near(n.in,6);
  n=M.trimR(P,c,100);near(n.dur,14,'capped by source');
  const r=M.baseClip({type:'video',assetId:'a',start:5,dur:4,in:6,speed:1,rev:true});
  // reverse: right-trim must keep the first shown frame (source 10) the same
  n=M.trimR(P,r,2);near(M.srcAt(n,0),10);near(n.dur,2);
  n=M.trimR(P,r,6);near(M.srcAt(n,0),10);near(n.dur,6);near(n.in,4);
  n=M.trimR(P,r,100);near(n.in,0);near(n.dur,10);
  n=M.trimL(P,r,1);near(M.srcAt(n,0),9);near(n.dur,3);
  n=M.trimL(P,r,-2);near(M.srcAt(n,2),10,'old first frame stays aligned');near(n.in,6);
  const k=M.baseClip({type:'video',assetId:'a',start:0,dur:4,in:0,speed:1});M.setCurve(k,'montage');
  n=M.trimR(P,k,9);near(n.dur,4,'curve clip cannot extend');
  n=M.trimR(P,k,2);near(n.dur,2);assert.ok(n.sc[0][0]===0&&n.sc[n.sc.length-1][0]===1);
}
{ // hidden track, paste, crop helpers
  const P=M.newProject('h','16:9');P.assets.a={id:'a',kind:'video',dur:10};
  const c=M.baseClip({type:'video',assetId:'a',start:0,dur:3});M.addClip(P,c);
  const o=M.baseClip({type:'video',assetId:'a',start:1,dur:2});M.addClip(P,o,{overlay:true});
  assert.equal(M.plan(P,1.5).length,2);
  const ot=M.findClip(P,o.id).tr;ot.hidden=true;assert.equal(M.plan(P,1.5).length,1);
  M.mainTrack(P).hidden=true;assert.equal(M.plan(P,1.5).length,0);
  M.mainTrack(P).hidden=false;ot.hidden=false;
  const id=M.pasteClip(P,c,'main',1.5);assert.equal(M.mainTrack(P).clips.length,2);assert.ok(M.findClip(P,id));
  const idO=M.pasteClip(P,o,'overlay',0);assert.ok(M.findClip(P,idO).tr.kind==='overlay');
  assert.deepEqual(M.cropOf({}),{l:0,t:0,r:0,b:0});assert.equal(M.maskOf({}).shape,'none');
  const k=M.cropToRatio(1920,1080,1,1);assert.ok(Math.abs(k.l-0.21875)<1e-9&&k.t===0);
  const k2=M.cropToRatio(1080,1920,16,9);assert.ok(k2.l===0&&Math.abs(k2.t-0.341796875)<1e-6);
  assert.deepEqual(M.cropToRatio(1600,900,16,9),{l:0,t:0,r:0,b:0});
}
{ const it=M.parseSRT('1\n00:00:01,000 --> 00:00:02,500\nHello <i>there</i>\n\n2\n00:01:00,250 --> 00:01:01,000\nBye\n');
  assert.equal(it.length,2); assert.equal(it[0].text,'Hello there'); assert.equal(it[1].start,60.25);
  const p=M.newProject('x','9:16'); const c=M.textClip(1,'Hi'); c.dur=2; M.addClip(p,c,{at:1}); assert.ok(M.toSRT(p).includes('00:00:01,000 --> 00:00:03,000')); assert.equal(M.parseSRT(M.toSRT(p)).length,1); }
console.log('model v2 OK');

{ // keyframe easing
  const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,(m||'')+' got '+a+' want '+b);
  M.EASINGS.forEach(([n])=>{near(M.easeFn(n,0),0,n);near(M.easeFn(n,1),1,n);});
  near(M.easeFn('linear',.3),.3);assert.ok(M.easeFn('in',.5)<.5);assert.ok(M.easeFn('out',.5)>.5);assert.ok(M.easeFn('back',.8)>1,'overshoot');near(M.easeFn('hold',.99),0);
  assert.ok(M.easeFn('unknown',.5)===M.ease(.5),'default = old smoothstep');
  const c=M.baseClip({type:'image',assetId:'x',start:0,dur:4});
  M.upsertKf(c,'x',0,0);M.upsertKf(c,'x',2,1);
  near(M.propAt(c,'x',1),0.5,'smooth midpoint');
  M.setEase(c,0,'linear');near(M.propAt(c,'x',.5),.25);assert.equal(M.easeAt(c,0),'linear');assert.equal(M.easeAt(c,2),'smooth');
  M.setEase(c,0,'hold');near(M.propAt(c,'x',1.9),0);near(M.propAt(c,'x',2),1);
  M.setEase(c,0,'smooth');assert.ok(!('e' in c.kf.x[0]),'smooth removes the field');
  M.upsertKf(c,'y',1,5);assert.deepEqual(M.kfTimes(c),[0,1,2]);
  M.setEase(c,0,'in',true);assert.ok(c.kf.x.every(k=>k.e==='in'));
  // splitting keeps easing
  const P=M.newProject('e','16:9');M.addClip(P,c);M.setEase(c,0,'out');const id2=M.splitAt(P,c.id,1);const B=M.findClip(P,id2).c;assert.ok(B.kf.x.every(k=>Math.abs(k.t)<4));
}
console.log('model easing OK');

{ // ducking
  const p=M.newProject('d','9:16'); const v=M.baseClip({type:'video',assetId:'a',start:2,dur:2,in:0}); M.addClip(p,v);
  const m=M.baseClip({type:'audio',assetId:'b',start:0,dur:10,in:0}); m.duck=0.7; M.addClip(p,m,{overlay:true});
  assert.equal(M.duckGain(p,m,5),1,'full level with nothing else playing');
  assert.ok(Math.abs(M.duckGain(p,m,1)-0.3)<1e-9,'30% while the voice plays');
  const mid=M.duckGain(p,m,2.1); assert.ok(mid<1&&mid>0.3,'ramps in before the voice: '+mid);
  assert.equal(M.duckGain(p,m,3),1,'recovers after'); m.duck=0; assert.equal(M.duckGain(p,m,1),1,'off when duck is 0');
  v.muted=true; m.duck=0.7; assert.equal(M.duckGain(p,m,1),1,'muted clips do not trigger');
}
console.log('ducking OK');
{ assert.deepEqual(M.eqOf({}),{lc:false,lo:0,mid:0,hi:0}); assert.equal(M.eqOf({eq:{lo:6}}).lo,6); assert.equal(M.EQ_BANDS.length,3); }
console.log('eq OK');
{ assert.ok(Math.abs(M.easeFn('bz:0,0,1,1',0.3)-0.3)<1e-4,'bezier 0,0,1,1 is linear'); assert.equal(M.easeFn('bz:0.42,0,0.58,1',0),0); assert.ok(Math.abs(M.easeFn('bz:0.42,0,0.58,1',1)-1)<1e-6);
  assert.ok(M.easeFn('bz:0.34,1.56,0.64,1',0.5)>1,'overshoot curve exceeds 1'); assert.equal(M.parseBz('smooth'),null); assert.equal(M.parseBz('bz:1,2'),null);
  assert.ok(Math.abs(M.easeFn('bz:0.42,0,0.58,1',0.5)-0.5)<1e-3,'symmetric ease-in-out hits 0.5 at 0.5'); }
console.log('bezier OK');
(function () {
  const M = require('../js/ed/model.js'); const A = require('assert');
  /* 20 peaks/s: loud 0-2s, quiet 2-4s, loud 4-6s */
  const pk = new Float32Array(120).map((_, i) => (i < 40 || i >= 80 ? 0.8 : 0.01));
  const sil = M.findSilences(pk); A.strictEqual(sil.length, 1); A.ok(sil[0].a > 2 && sil[0].b < 4 && sil[0].b - sil[0].a > 1.5, 'silence range');
  const hp = new Float32Array(200).map((_, i) => (i >= 100 && i < 140 ? 1 : 0.1)); const hl = M.findHighlights(hp, 2, 2); A.strictEqual(hl.length, 2); A.ok(hl.some((h) => h.a >= 4.9 && h.a <= 5.1), 'loudest window found');
  const p = M.newProject('t', '9:16'); const c = M.baseClip({ type: 'video', assetId: 'x', start: 0, dur: 6, in: 0 }); M.addClip(p, c);
  const n = M.cutRanges(p, c.id, sil); A.strictEqual(n, 1); const d = M.duration(p); A.ok(d > 3.8 && d < 4.4, 'main track closes the gap, got ' + d);
  const o = M.reframeOffset(0.8, 0.5, 16 / 9, 9 / 16); A.ok(o.x < 0 && Math.abs(o.y) < 1e-9, 'reframe shifts left to show right-side subject'); A.strictEqual(M.reframeOffset(0.5, 0.5, 16 / 9, 9 / 16).x, 0);
  console.log('smart edits OK');
})();
(function () {
  const M = require('../js/ed/model.js'); const A = require('assert');
  A.deepStrictEqual(M.pickCuts([0.5, 1, 2.2, 2.5, 4, 9.95], 0, 10, 1), [1, 2.2, 4]);
  const p = M.newProject('t', '9:16'); M.addClip(p, M.baseClip({ type: 'video', assetId: 'x', start: 0, dur: 8, in: 0 }));
  A.strictEqual(M.cutAt(p, [2, 4, 6]), 3); A.strictEqual(M.mainTrack(p).clips.length, 4); A.ok(Math.abs(M.duration(p) - 8) < 1e-6, 'length unchanged');
  console.log('cut to beat OK');
})();
