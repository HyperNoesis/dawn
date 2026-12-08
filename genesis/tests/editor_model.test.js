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
